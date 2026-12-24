//! What a model costs (docs/AGENT-PLAN.md §42): the list price the client library knows, and over it the price the owner wrote
//! in Settings → AI. Every request is priced when it is answered, and that is what the monthly cap and Analytics add up, so a
//! model the list does not know yet is charged like the dearest of its kind, never at nothing.

use std::collections::BTreeMap;

use agent_model_rig::Pricing;
use rig_core::catalog::{self, Catalog};
use rig_core::providers::registry::ProviderId;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{extra_as_settings, load_extra_models, load_settings};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiProviderKind, AiSettings};
use crate::error::AppError;
use crate::infra::repo::PgSiteSettingsRepository;

/// Where the owner's prices are kept in `site_settings`.
const SETTINGS_KEY: &str = "ai_model_prices";

/// The most a million tokens may be said to cost, in dollars: far over any model's price, so a slip of the keyboard is caught.
const HIGHEST: f64 = 10_000.0;

/// Dollars per million tokens. A side left out has no price here.
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Price {
    pub input: Option<f64>,
    pub output: Option<f64>,
}

impl Price {
    fn is_empty(self) -> bool {
        self.input.is_none() && self.output.is_none()
    }

    /// This price, with `other` for a side it leaves out.
    fn or(self, other: Self) -> Self {
        Self {
            input: self.input.or(other.input),
            output: self.output.or(other.output),
        }
    }

    /// The higher of the two on each side.
    fn or_dearer(self, other: Option<catalog::Pricing>) -> Self {
        let dearer =
            |side: Option<f64>, other: f64| Some(side.map_or(other, |side| side.max(other)));
        match other {
            Some(other) => Self {
                input: dearer(self.input, other.input),
                output: dearer(self.output, other.output),
            },
            None => self,
        }
    }

    fn is_sensible(self) -> bool {
        [self.input, self.output]
            .into_iter()
            .flatten()
            .all(|dollars| (0.0..=HIGHEST).contains(&dollars))
    }
}

type Prices = BTreeMap<String, Price>;

/// A model as the stored prices name it: two providers may sell one name at two prices.
fn name_of(provider: AiProviderKind, model: &str) -> String {
    format!("{}/{model}", provider.key())
}

async fn load_own(pool: &PgPool) -> Result<Prices, AppError> {
    let stored = PgSiteSettingsRepository::new(pool.clone())
        .get(SETTINGS_KEY)
        .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

/// The provider's models in the client library's list. `None` for OpenRouter, which says with each answer what it charged,
/// and for a compatible server, where the same name may be sold at another price.
fn vendor(provider: AiProviderKind) -> Option<ProviderId> {
    ProviderId::catalog(match provider {
        AiProviderKind::Anthropic => "anthropic",
        AiProviderKind::Gemini => "gcp.gemini",
        AiProviderKind::OpenAi => "openai",
        AiProviderKind::OpenRouter | AiProviderKind::OpenAiCompatible => return None,
    })
}

/// The list price of a model, both sides empty when it is not in the list.
fn listed(provider: AiProviderKind, model: &str) -> Price {
    vendor(provider)
        .and_then(|vendor| Catalog::builtin().get(vendor, model))
        .and_then(|found| found.spec.pricing)
        .map_or_else(Price::default, |pricing| Price {
            input: Some(pricing.input),
            output: Some(pricing.output),
        })
}

/// What an unlisted model is taken to cost: the most that a current model of its kind does, or of its provider when it is
/// the first of a kind. A model is often used before the list knows it, and at nothing it would run past the monthly cap.
/// Empty for a provider without a list ([`vendor`]).
fn assumed(provider: AiProviderKind, model: &str) -> Price {
    let Some(vendor) = vendor(provider) else {
        return Price::default();
    };
    let current = || {
        Catalog::builtin()
            .iter()
            .filter(|spec| spec.provider == vendor && !spec.deprecated)
    };
    let kind = kind_of(model);
    let mut dearest = Price::default();
    for spec in current().filter(|spec| kind_of(&spec.id) == kind) {
        dearest = dearest.or_dearer(spec.pricing);
    }
    if dearest.is_empty() {
        for spec in current() {
            dearest = dearest.or_dearer(spec.pricing);
        }
    }
    dearest
}

/// A model's name without its version: `claude-opus-5-5` and `claude-opus-4-8` are one kind.
fn kind_of(model: &str) -> Vec<&str> {
    model
        .split(['-', '.', '_', '/', ':'])
        .filter(|part| !part.contains(|c: char| c.is_ascii_digit()))
        .filter(|part| !matches!(*part, "" | "latest" | "preview" | "exp"))
        .collect()
}

/// What the requests of `settings`' model are charged at, for a model whose list price does not stand: the owner wrote
/// another, or there is none. A failed read costs the owner's price, never the answer.
pub async fn charged(pool: &PgPool, settings: &AiSettings) -> Option<Pricing> {
    let own = load_own(pool)
        .await
        .inspect_err(|error| tracing::warn!(%error, "the owner's model prices could not be read"))
        .unwrap_or_default()
        .remove(&name_of(settings.provider, &settings.model))
        .unwrap_or_default();
    charged_at(settings.provider, &settings.model, own)
}

fn charged_at(provider: AiProviderKind, model: &str, own: Price) -> Option<Pricing> {
    let listed = listed(provider, model);
    if own.is_empty() && !listed.is_empty() {
        return None;
    }
    let Price {
        input: Some(input),
        output: Some(output),
    } = own.or(listed).or(assumed(provider, model))
    else {
        return None;
    };
    Some(Pricing {
        input_micros_per_million: micros(input),
        output_micros_per_million: micros(output),
    })
}

/// Dollars, checked to be neither negative nor beyond reason, as millionths of one.
fn micros(dollars: f64) -> u64 {
    (dollars * 1_000_000.0).round() as u64
}

/// A row of the price table.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Priced {
    pub provider: AiProviderKind,
    pub model: String,
    /// What the provider asks for it, where that is known.
    pub listed: Price,
    /// What it is taken to cost while its price is not known, where that can be guessed.
    pub assumed: Price,
    /// What the owner wrote instead.
    pub own: Price,
}

/// The models in use, each once: the owner's, the readers' and the extra ones. Those of OpenRouter need no price here.
pub async fn table(pool: &PgPool) -> Result<Vec<Priced>, AppError> {
    let own = load_own(pool).await?;
    let settings = load_settings(pool).await?;
    let extras = load_extra_models(pool).await?;
    let mut rows: Vec<Priced> = Vec::new();
    for used in [settings.clone(), settings.fast_route()]
        .into_iter()
        .chain(extras.iter().map(extra_as_settings))
    {
        let AiSettings {
            provider, model, ..
        } = used;
        if model.is_empty()
            || provider == AiProviderKind::OpenRouter
            || rows
                .iter()
                .any(|row| row.provider == provider && row.model == model)
        {
            continue;
        }
        let listed = listed(provider, &model);
        rows.push(Priced {
            assumed: if listed.is_empty() {
                assumed(provider, &model)
            } else {
                Price::default()
            },
            listed,
            own: own
                .get(&name_of(provider, &model))
                .copied()
                .unwrap_or_default(),
            provider,
            model,
        });
    }
    Ok(rows)
}

/// Keeps the owner's price for a model; an empty one goes back to the list price.
pub async fn save(
    pool: &PgPool,
    provider: AiProviderKind,
    model: &str,
    price: Price,
) -> Result<(), AppError> {
    if model.trim().is_empty() {
        return Err(AppError::Validation("name a model".into()));
    }
    if !price.is_sensible() {
        return Err(AppError::Validation(format!(
            "a price is from 0 to {HIGHEST} dollars per million tokens"
        )));
    }
    let mut all = load_own(pool).await?;
    let name = name_of(provider, model);
    if price.is_empty() {
        all.remove(&name);
    } else {
        all.insert(name, price);
    }
    let value =
        serde_json::to_value(all).map_err(|error| AppError::Validation(error.to_string()))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(SETTINGS_KEY, &value)
        .await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn price(input: f64, output: f64) -> Price {
        Price {
            input: Some(input),
            output: Some(output),
        }
    }

    fn charge(input: u64, output: u64) -> Option<Pricing> {
        Some(Pricing {
            input_micros_per_million: input,
            output_micros_per_million: output,
        })
    }

    #[test]
    fn a_list_price_stands_until_the_owner_writes_another_and_a_side_left_out_keeps_it() {
        let (provider, model) = (AiProviderKind::Anthropic, "claude-haiku-4-5");
        let list = listed(provider, model);
        assert_eq!(charged_at(provider, model, Price::default()), None);

        let own = Price {
            input: None,
            output: Some(7.5),
        };

        assert_eq!(
            charged_at(provider, model, own),
            charge(micros(list.input.expect("listed")), 7_500_000)
        );
    }

    #[test]
    fn a_model_the_list_does_not_know_yet_is_charged_like_the_dearest_of_its_kind() {
        let taken = assumed(AiProviderKind::Anthropic, "claude-opus-99");
        for model in ["claude-opus-5", "claude-opus-5-5"] {
            let list = listed(AiProviderKind::Anthropic, model);
            assert!(
                list.output.is_some() && taken.output >= list.output,
                "{model}"
            );
        }
        assert!(
            taken.output > assumed(AiProviderKind::Anthropic, "claude-haiku-99").output,
            "a small model is not charged as a large one"
        );
        assert!(
            charged_at(
                AiProviderKind::Anthropic,
                "claude-opus-99",
                Price::default()
            )
            .is_some()
        );
    }

    #[test]
    fn the_first_of_a_new_kind_is_charged_like_the_dearest_of_its_provider() {
        let new = assumed(AiProviderKind::Gemini, "gemini-ultra-new-9");
        let usual = assumed(AiProviderKind::Gemini, "gemini-9-flash");

        assert!(new.output.is_some() && new.output >= usual.output);
    }

    #[test]
    fn a_compatible_servers_model_has_a_price_only_when_the_owner_gives_both_sides() {
        let provider = AiProviderKind::OpenAiCompatible;
        let half = Price {
            input: Some(1.0),
            output: None,
        };

        assert_eq!(charged_at(provider, "gpt-5", Price::default()), None);
        assert_eq!(charged_at(provider, "gpt-5", half), None);
        assert_eq!(
            charged_at(provider, "gpt-5", price(1.0, 4.0)),
            charge(1_000_000, 4_000_000)
        );
    }

    #[test]
    fn a_price_below_nothing_or_beyond_reason_is_refused() {
        assert!(price(0.0, 75.0).is_sensible());
        assert!(!price(-1.0, 2.0).is_sensible());
        assert!(!price(1.0, f64::NAN).is_sensible());
        assert!(!price(1.0, 1e9).is_sensible());
    }
}
