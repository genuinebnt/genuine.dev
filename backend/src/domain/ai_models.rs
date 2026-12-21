//! More models beside the main one (docs/AGENT-PLAN.md §67): other providers, other sizes, kept under route names an
//! agent's contract or the cross-check tool can use.
//!
//! Stored under the `ai_extra_models` key of `site_settings`. Keys never leave in full: [`ExtraModelView`] carries a masked
//! copy, as [`super::AiSettingsView`] does for the main key.

use serde::{Deserialize, Serialize};

use super::DomainError;
use super::ai_settings::{AiProviderKind, mask_key, validate_base_url};

/// The most extra models the owner may keep. A panel of more than a handful costs more than it informs.
pub const MAX_EXTRA_MODELS: usize = 6;

/// The route names the host already uses; an extra model cannot take one.
pub const RESERVED_ROUTES: [&str; 3] = ["balanced", "fast", "deep"];

/// How much thinking a model is for. A route named after a tier (`fast`, `balanced`, `deep`) falls back to the main model
/// when its own model is unavailable.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ModelTier {
    /// Small and cheap: classifying, short answers.
    Fast,
    /// The everyday model.
    Balanced,
    /// The largest one, for hard problems and for judging.
    Deep,
}

impl ModelTier {
    /// The route a tier fills when an extra model is given for it.
    pub fn route(self) -> &'static str {
        match self {
            ModelTier::Fast => "fast",
            ModelTier::Balanced => "balanced",
            ModelTier::Deep => "deep",
        }
    }
}

/// One extra model as stored.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ExtraModel {
    /// The name contracts and tools use for it: lowercase letters, digits and dashes.
    pub route: String,
    pub provider: AiProviderKind,
    /// The provider's name for the model. Empty means the provider's own default for the tier, which exists only where
    /// this host knows one (Anthropic).
    #[serde(default)]
    pub model: Option<String>,
    pub tier: ModelTier,
    #[serde(default)]
    pub api_key: Option<String>,
    /// Only meaningful for `OpenAiCompatible`.
    #[serde(default)]
    pub base_url: Option<String>,
}

impl ExtraModel {
    /// The model name to ask the provider for: the one typed, or the provider's default for the tier.
    pub fn model_name(&self) -> Option<String> {
        let typed = self
            .model
            .as_deref()
            .map(str::trim)
            .filter(|m| !m.is_empty());
        if let Some(name) = typed {
            return Some(name.to_owned());
        }
        default_model(self.provider, self.tier).map(str::to_owned)
    }

    fn validate(&self) -> Result<(), DomainError> {
        let route = self.route.as_str();
        let well_formed = !route.is_empty()
            && route.len() <= 32
            && route.starts_with(|c: char| c.is_ascii_lowercase())
            && route
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
        if !well_formed {
            return Err(DomainError::Validation(format!(
                "route `{route}`: use lowercase letters, digits and dashes, starting with a letter (at most 32)"
            )));
        }
        if RESERVED_ROUTES.contains(&route) {
            return Err(DomainError::Validation(format!(
                "route `{route}` is already used by the built-in models"
            )));
        }
        if self.model_name().is_none() {
            return Err(DomainError::Validation(format!(
                "route `{route}`: this provider has no default model, so a model name is needed"
            )));
        }
        if self.provider == AiProviderKind::OpenAiCompatible {
            let base_url = self.base_url.as_deref().unwrap_or("").trim();
            if base_url.is_empty() {
                return Err(DomainError::Validation(format!(
                    "route `{route}`: a base URL is needed for an openai-compatible provider"
                )));
            }
            validate_base_url(base_url)?;
        }
        Ok(())
    }
}

/// The model a provider offers for a tier when the owner names none. Only where this host knows the names; a stale guess
/// for another provider would fail at the first call instead of being asked for up front.
pub fn default_model(provider: AiProviderKind, tier: ModelTier) -> Option<&'static str> {
    match (provider, tier) {
        (AiProviderKind::Anthropic, ModelTier::Fast) => Some("claude-haiku-5-5"),
        (AiProviderKind::Anthropic, ModelTier::Balanced) => Some("claude-sonnet-5-5"),
        (AiProviderKind::Anthropic, ModelTier::Deep) => Some("claude-opus-5-5"),
        _ => None,
    }
}

/// Checks a whole list: each entry, a unique route each, and not too many.
pub fn validate_extra_models(models: &[ExtraModel]) -> Result<(), DomainError> {
    if models.len() > MAX_EXTRA_MODELS {
        return Err(DomainError::Validation(format!(
            "at most {MAX_EXTRA_MODELS} extra models"
        )));
    }
    for (at, model) in models.iter().enumerate() {
        model.validate()?;
        if models[..at]
            .iter()
            .any(|earlier| earlier.route == model.route)
        {
            return Err(DomainError::Validation(format!(
                "route `{}` is used twice",
                model.route
            )));
        }
    }
    Ok(())
}

/// What a client may read of an extra model.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct ExtraModelView {
    pub route: String,
    pub provider: AiProviderKind,
    pub model: Option<String>,
    /// The name that will be asked for, whether typed or the tier's default.
    pub model_in_use: Option<String>,
    pub tier: ModelTier,
    /// `None` when no key is stored.
    pub api_key_masked: Option<String>,
    pub base_url: Option<String>,
}

impl From<&ExtraModel> for ExtraModelView {
    fn from(model: &ExtraModel) -> Self {
        Self {
            route: model.route.clone(),
            provider: model.provider,
            model: model.model.clone(),
            model_in_use: model.model_name(),
            tier: model.tier,
            api_key_masked: model.api_key.as_deref().map(mask_key),
            base_url: model.base_url.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn claude(route: &str, tier: ModelTier) -> ExtraModel {
        ExtraModel {
            route: route.to_owned(),
            provider: AiProviderKind::Anthropic,
            model: None,
            tier,
            api_key: Some("sk-ant-test-key".to_owned()),
            base_url: None,
        }
    }

    #[test]
    fn an_anthropic_model_needs_no_name_because_its_tier_has_a_default() {
        let model = claude("opus", ModelTier::Deep);
        assert_eq!(model.model_name().as_deref(), Some("claude-opus-5-5"));
        assert!(validate_extra_models(&[model]).is_ok());
    }

    #[test]
    fn a_provider_with_no_known_default_asks_for_a_name() {
        let mut model = claude("gpt", ModelTier::Balanced);
        model.provider = AiProviderKind::OpenAi;
        assert!(validate_extra_models(std::slice::from_ref(&model)).is_err());
        model.model = Some("a-model".to_owned());
        assert!(validate_extra_models(&[model]).is_ok());
    }

    #[test]
    fn a_route_cannot_take_a_built_in_name_or_repeat() {
        assert!(validate_extra_models(&[claude("fast", ModelTier::Fast)]).is_err());
        let twice = [claude("a", ModelTier::Fast), claude("a", ModelTier::Deep)];
        assert!(validate_extra_models(&twice).is_err());
        assert!(validate_extra_models(&[claude("Bad Name", ModelTier::Fast)]).is_err());
    }

    #[test]
    fn the_view_never_carries_the_whole_key() {
        let view = ExtraModelView::from(&claude("opus", ModelTier::Deep));
        assert_eq!(view.api_key_masked.as_deref(), Some("sk-...-key"));
    }
}
