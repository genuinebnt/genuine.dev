//! Embedding provider configuration for RAG (`docs/ARCHITECTURE.md` ADR-026).
//!
//! A separate knob from `AiSettings`: Anthropic has no embeddings API, so
//! which provider generates chat completions and which generates vectors for
//! retrieval are independent choices. Stored via `site_settings` under the
//! `embedding_settings` key — same masked-key-on-read shape as `AiSettings`.

use serde::{Deserialize, Serialize};

use super::DomainError;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum EmbeddingProviderKind {
    #[serde(rename = "voyage")]
    Voyage,
    #[serde(rename = "openai")]
    OpenAi,
    /// Google's `gemini-embedding-*`, asked for 1,024 dimensions. Works on a free Gemini key.
    #[serde(rename = "gemini")]
    Gemini,
}

impl EmbeddingProviderKind {
    /// The stable name, as stored in the settings and in `ai_calls.provider`.
    pub fn key(self) -> &'static str {
        match self {
            EmbeddingProviderKind::Voyage => "voyage",
            EmbeddingProviderKind::OpenAi => "openai",
            EmbeddingProviderKind::Gemini => "gemini",
        }
    }
}

/// Stored shape — the real key lives here, plaintext, same trust boundary as
/// the rest of `site_settings`. Never serialized straight back out to a client.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmbeddingSettings {
    pub provider: EmbeddingProviderKind,
    pub model: String,
    #[serde(default)]
    pub api_key: Option<String>,
}

impl EmbeddingSettings {
    /// Sane zero-config starting point for a fresh install — no key, so
    /// retrieval stays a no-op until the owner sets one.
    pub fn default_unconfigured() -> Self {
        Self {
            provider: EmbeddingProviderKind::Voyage,
            model: "voyage-3.5".to_owned(),
            api_key: None,
        }
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.model.trim().is_empty() {
            return Err(DomainError::Validation("model is required".into()));
        }
        Ok(())
    }
}

/// What a client sees on `GET` — the key is masked, never the real value.
#[derive(Debug, Clone, Serialize)]
pub struct EmbeddingSettingsView {
    pub provider: EmbeddingProviderKind,
    pub model: String,
    /// `None` when no key is stored; otherwise a masked display copy (`"sk-...ab12"`).
    pub api_key_masked: Option<String>,
}

impl From<&EmbeddingSettings> for EmbeddingSettingsView {
    fn from(settings: &EmbeddingSettings) -> Self {
        Self {
            provider: settings.provider,
            model: settings.model.clone(),
            api_key_masked: settings.api_key.as_deref().map(mask_key),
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
        let settings = EmbeddingSettings {
            provider: EmbeddingProviderKind::Voyage,
            model: "voyage-3.5".to_owned(),
            api_key: Some("pa-abcdefgh1234".to_owned()),
        };
        let view = EmbeddingSettingsView::from(&settings);
        assert_eq!(view.api_key_masked.as_deref(), Some("sk-...1234"));
    }

    #[test]
    fn view_has_no_masked_key_when_none_is_stored() {
        let view = EmbeddingSettingsView::from(&EmbeddingSettings::default_unconfigured());
        assert_eq!(view.api_key_masked, None);
    }

    #[test]
    fn rejects_an_empty_model() {
        let mut settings = EmbeddingSettings::default_unconfigured();
        settings.model = "  ".to_owned();
        assert!(settings.validate().is_err());
    }

    #[test]
    fn provider_kind_serializes_to_the_documented_wire_strings() {
        assert_eq!(
            serde_json::to_string(&EmbeddingProviderKind::Voyage).unwrap(),
            "\"voyage\""
        );
        assert_eq!(
            serde_json::to_string(&EmbeddingProviderKind::OpenAi).unwrap(),
            "\"openai\""
        );
        assert_eq!(
            serde_json::to_string(&EmbeddingProviderKind::Gemini).unwrap(),
            "\"gemini\""
        );
    }
}
