//! AI provider configuration (Cmd+K hub, editor assist — `docs/ROADMAP.md`).
//!
//! Stored via `site_settings` under the `ai_settings` key. The API key is the one
//! field that must never round-trip in full over `GET` — [`AiSettingsView`] carries
//! a masked display copy instead, so a client can't casually read the real key back
//! out of the settings response.

use serde::{Deserialize, Serialize};

use crate::error::AppError;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum AiProviderKind {
    #[serde(rename = "anthropic")]
    Anthropic,
    #[serde(rename = "openai")]
    OpenAi,
    /// Anything speaking the OpenAI chat-completions wire format at a custom
    /// `base_url` — a self-hosted model server, Groq, Together.ai, Ollama, etc.
    #[serde(rename = "openai-compatible")]
    OpenAiCompatible,
}

/// Stored shape — the real key lives here, plaintext, same trust boundary as the
/// rest of `site_settings`. Never serialized straight back out to a client.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSettings {
    pub provider: AiProviderKind,
    pub model: String,
    #[serde(default)]
    pub api_key: Option<String>,
    /// Only meaningful (and shown) for `OpenAiCompatible`.
    #[serde(default)]
    pub base_url: Option<String>,
}

impl AiSettings {
    /// Sane zero-config starting point for a fresh install — no key, so every
    /// AI-calling endpoint still fails closed until the owner sets one.
    pub fn default_unconfigured() -> Self {
        Self {
            provider: AiProviderKind::Anthropic,
            model: "claude-sonnet-5".to_owned(),
            api_key: None,
            base_url: None,
        }
    }

    pub fn validate(&self) -> Result<(), AppError> {
        if self.model.trim().is_empty() {
            return Err(AppError::Validation("model is required".into()));
        }
        if self.provider == AiProviderKind::OpenAiCompatible
            && self.base_url.as_deref().unwrap_or("").trim().is_empty()
        {
            return Err(AppError::Validation(
                "base_url is required for an openai-compatible provider".into(),
            ));
        }
        Ok(())
    }
}

/// What a client sees on `GET` — the key is masked, never the real value.
#[derive(Debug, Clone, Serialize)]
pub struct AiSettingsView {
    pub provider: AiProviderKind,
    pub model: String,
    /// `None` when no key is stored; otherwise a masked display copy (`"sk-...ab12"`).
    pub api_key_masked: Option<String>,
    pub base_url: Option<String>,
}

impl From<&AiSettings> for AiSettingsView {
    fn from(settings: &AiSettings) -> Self {
        Self {
            provider: settings.provider,
            model: settings.model.clone(),
            api_key_masked: settings.api_key.as_deref().map(mask_key),
            base_url: settings.base_url.clone(),
        }
    }
}

/// Keeps only the last 4 characters — enough for the owner to recognize *which*
/// key is stored without the response ever carrying anything usable.
fn mask_key(key: &str) -> String {
    let tail: String = key
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    format!("sk-...{tail}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn view_masks_the_api_key_to_its_last_four_characters() {
        let settings = AiSettings {
            provider: AiProviderKind::Anthropic,
            model: "claude-sonnet-5".to_owned(),
            api_key: Some("sk-ant-abcdefgh1234".to_owned()),
            base_url: None,
        };
        let view = AiSettingsView::from(&settings);
        assert_eq!(view.api_key_masked.as_deref(), Some("sk-...1234"));
    }

    #[test]
    fn view_has_no_masked_key_when_none_is_stored() {
        let view = AiSettingsView::from(&AiSettings::default_unconfigured());
        assert_eq!(view.api_key_masked, None);
    }

    #[test]
    fn rejects_an_empty_model() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = "  ".to_owned();
        assert!(settings.validate().is_err());
    }

    #[test]
    fn openai_compatible_requires_a_base_url() {
        let settings = AiSettings {
            provider: AiProviderKind::OpenAiCompatible,
            model: "local-model".to_owned(),
            api_key: None,
            base_url: None,
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn provider_kind_serializes_to_the_documented_wire_strings() {
        assert_eq!(
            serde_json::to_string(&AiProviderKind::Anthropic).unwrap(),
            "\"anthropic\""
        );
        assert_eq!(
            serde_json::to_string(&AiProviderKind::OpenAi).unwrap(),
            "\"openai\""
        );
        assert_eq!(
            serde_json::to_string(&AiProviderKind::OpenAiCompatible).unwrap(),
            "\"openai-compatible\""
        );
    }
}
