//! Whether the models the owner chose are still offered by their providers. A provider retires a model with little notice, and
//! from then on every request to it fails; this asks once a day, so the owner is told before a reader notices.
//!
//! A verdict is only ever changed by an answer: while a provider cannot be asked, what was known about its models stays.

use std::future::Future;

use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::model_list::{self, Account};
use super::{extra_as_settings, load_extra_models, load_settings};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiProviderKind, AiSettings, ExtraModel};
use crate::error::AppError;
use crate::infra::jobs::{JobOutcome, counted};
use crate::infra::repo::PgSiteSettingsRepository;

/// Where the models found to be gone are kept in `site_settings`.
const GONE_KEY: &str = "ai_models_gone";

/// What the owner uses a model for.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Job {
    /// The owner's own work, and readers' questions when no other model is named for them.
    Main,
    Readers,
    /// The extra model of this route name.
    Extra(String),
}

/// A model that is set up here and no longer offered by its provider.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GoneModel {
    pub provider: AiProviderKind,
    pub model: String,
    pub job: Job,
}

/// Every model the settings name, with what it is for.
fn in_use(settings: &AiSettings, extras: &[ExtraModel]) -> Vec<(Job, AiSettings)> {
    let readers = settings.clone().fast_route();
    let mut models = vec![(Job::Main, settings.clone())];
    if !readers.same_model(settings) {
        models.push((Job::Readers, readers));
    }
    models.extend(
        extras
            .iter()
            .map(|extra| (Job::Extra(extra.route.clone()), extra_as_settings(extra))),
    );
    models
}

fn as_gone(job: Job, settings: &AiSettings) -> GoneModel {
    GoneModel {
        provider: settings.provider,
        model: settings.model.trim().to_owned(),
        job,
    }
}

/// What one round of asking came to.
struct Round {
    checked: usize,
    gone: Vec<GoneModel>,
    /// Why the models that could not be checked were not.
    problems: Vec<String>,
}

/// Asks `offered` about every model that can be asked with a key. A model it cannot answer for stays gone if `known` says
/// it is.
async fn ask_about<Asked: Future<Output = Result<bool, String>>>(
    models: Vec<(Job, AiSettings)>,
    known: &[GoneModel],
    offered: impl Fn(Account, String) -> Asked,
) -> Round {
    let mut round = Round {
        checked: 0,
        gone: Vec::new(),
        problems: Vec::new(),
    };
    for (job, settings) in models {
        let Some(account) = Account::of(&settings) else {
            continue;
        };
        let model = as_gone(job, &settings);
        let is_gone = match offered(account, model.model.clone()).await {
            Ok(offered) => {
                round.checked += 1;
                !offered
            }
            Err(problem) => {
                let problem = format!("{}: {problem}", model.model);
                if !round.problems.contains(&problem) {
                    round.problems.push(problem);
                }
                known.contains(&model)
            }
        };
        if is_gone {
            round.gone.push(model);
        }
    }
    round
}

/// Asks the providers about every model that is set up and keeps which are gone.
pub async fn run(pool: &PgPool) -> JobOutcome {
    let models = in_use(&load_settings(pool).await?, &load_extra_models(pool).await?);
    let round = ask_about(models, &stored(pool).await?, |account, model| async move {
        model_list::is_offered(&account, &model).await
    })
    .await;
    let value = serde_json::to_value(&round.gone)
        .map_err(|_| AppError::Validation("the retired models could not be stored".to_owned()))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(GONE_KEY, &value)
        .await?;
    if !round.problems.is_empty() {
        return Err(AppError::Validation(round.problems.join("; ")));
    }
    Ok(match (round.checked, round.gone.len()) {
        (0, _) => "no model is set up".to_owned(),
        (checked, 0) => format!("{} still offered", counted(checked, "model", "models")),
        (_, gone) => format!("{} no longer offered", counted(gone, "model", "models")),
    })
}

async fn stored(pool: &PgPool) -> Result<Vec<GoneModel>, AppError> {
    Ok(PgSiteSettingsRepository::new(pool.clone())
        .get(GONE_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

/// The models the last check found gone and the settings still name.
pub async fn gone(pool: &PgPool) -> Result<Vec<GoneModel>, AppError> {
    let found = stored(pool).await?;
    if found.is_empty() {
        return Ok(found);
    }
    let named: Vec<GoneModel> =
        in_use(&load_settings(pool).await?, &load_extra_models(pool).await?)
            .into_iter()
            .map(|(job, settings)| as_gone(job, &settings))
            .collect();
    Ok(found
        .into_iter()
        .filter(|model| named.contains(model))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::ProviderKeys;

    fn settings() -> AiSettings {
        AiSettings {
            fast_model: Some("light".to_owned()),
            fast_provider: Some(AiProviderKind::Gemini),
            api_keys: {
                let mut keys = ProviderKeys::one(AiProviderKind::Anthropic, Some("a".to_owned()));
                keys.set(AiProviderKind::Gemini, Some("g".to_owned()));
                keys
            },
            ..AiSettings::of(AiProviderKind::Anthropic, "strong")
        }
    }

    fn light_is_gone() -> GoneModel {
        GoneModel {
            provider: AiProviderKind::Gemini,
            model: "light".to_owned(),
            job: Job::Readers,
        }
    }

    #[test]
    fn one_model_for_both_jobs_is_asked_about_once() {
        let mut one = settings();
        assert_eq!(in_use(&one, &[]).len(), 2);
        one.fast_model = None;
        let models = in_use(&one, &[]);
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].0, Job::Main);
    }

    #[tokio::test]
    async fn a_model_its_provider_no_longer_offers_is_gone() {
        let round = ask_about(in_use(&settings(), &[]), &[], |_, model| async move {
            Ok(model != "light")
        })
        .await;
        assert_eq!(round.gone, [light_is_gone()]);
        assert_eq!(round.checked, 2);
    }

    #[tokio::test]
    async fn a_provider_that_cannot_be_asked_changes_no_verdict() {
        let down = |_: Account, _: String| async { Err("no answer".to_owned()) };
        let before = [light_is_gone()];
        let round = ask_about(in_use(&settings(), &[]), &before, down).await;
        assert_eq!(round.gone, before);
        assert_eq!(round.problems.len(), 2);

        let round = ask_about(in_use(&settings(), &[]), &[], down).await;
        assert!(round.gone.is_empty());
    }
}
