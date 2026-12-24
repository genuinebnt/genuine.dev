//! AI provider configuration (Cmd+K hub, editor assist — `docs/ROADMAP.md`).
//!
//! Stored via `site_settings` under the `ai_settings` key. The API key is the one
//! field that must never round-trip in full over `GET` — [`AiSettingsView`] carries
//! a masked display copy instead, so a client can't casually read the real key back
//! out of the settings response.

use std::net::IpAddr;

use serde::{Deserialize, Serialize};
use url::Url;

use super::{DomainError, is_public_address};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum AiProviderKind {
    #[serde(rename = "anthropic")]
    Anthropic,
    #[serde(rename = "openai")]
    OpenAi,
    #[serde(rename = "gemini")]
    Gemini,
    /// Anything speaking the OpenAI chat-completions wire format at a custom
    /// `base_url` — a self-hosted model server, Groq, Together.ai, Ollama, etc.
    #[serde(rename = "openai-compatible")]
    OpenAiCompatible,
}

impl AiProviderKind {
    /// The stable name, as stored in the settings and in `ai_calls.provider`.
    pub fn key(self) -> &'static str {
        match self {
            AiProviderKind::Anthropic => "anthropic",
            AiProviderKind::OpenAi => "openai",
            AiProviderKind::Gemini => "gemini",
            AiProviderKind::OpenAiCompatible => "openai-compatible",
        }
    }
}

/// Who does the owner's small jobs: form edits, chat summaries, voice notes, glossary drafts and the assistant's double-check.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SmallJobs {
    /// The lighter model that also answers readers.
    #[default]
    Readers,
    /// The model of the owner's own work.
    Main,
}

/// How the readers' model and the owner's share the work when both are set.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct ModelSharing {
    /// Readers are answered by the owner's model while their own is unavailable, instead of being asked to try later.
    pub readers_may_use_main: bool,
    pub small_jobs: SmallJobs,
}

/// Stored shape — the real key lives here, plaintext, same trust boundary as the
/// rest of `site_settings`. Never serialized straight back out to a client.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSettings {
    pub provider: AiProviderKind,
    /// The model of the owner's own work. Saved empty when only the readers' model is named, which then does both.
    pub model: String,
    /// A smaller, cheaper model of the same provider for readers' questions and the owner's small jobs. Empty or
    /// missing means the main model does it all.
    #[serde(default)]
    pub fast_model: Option<String>,
    #[serde(default)]
    pub sharing: ModelSharing,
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
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: None,
            base_url: None,
        }
    }

    /// The fast model's name, or `None` when none is set (a blank field counts as none).
    pub fn fast_model_name(&self) -> Option<&str> {
        self.fast_model
            .as_deref()
            .map(str::trim)
            .filter(|name| !name.is_empty())
    }

    /// These settings with the readers' model doing the owner's work too when it is the only one named. The other way
    /// round needs nothing: every use of the readers' model already means the main one when there is none.
    pub fn with_one_model_for_both(mut self) -> Self {
        if self.model.trim().is_empty()
            && let Some(only) = self.fast_model_name().map(str::to_owned)
        {
            self.model = only;
        }
        self
    }

    /// These settings with the model that does the owner's small jobs.
    pub fn for_small_jobs(self) -> Self {
        match self.sharing.small_jobs {
            SmallJobs::Readers => self.fast_route(),
            SmallJobs::Main => self,
        }
    }

    /// These settings with the model swapped for the fast one, when there is one (same provider and key).
    pub fn fast_route(mut self) -> Self {
        if let Some(fast) = self.fast_model_name().map(str::to_owned) {
            self.model = fast;
        }
        self
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.model.trim().is_empty() && self.fast_model_name().is_none() {
            return Err(DomainError::Validation("name at least one model".into()));
        }
        if self.provider == AiProviderKind::OpenAiCompatible {
            let base_url = self.base_url.as_deref().unwrap_or("").trim();
            if base_url.is_empty() {
                return Err(DomainError::Validation(
                    "base_url is required for an openai-compatible provider".into(),
                ));
            }
            validate_base_url(base_url)?;
        }
        Ok(())
    }
}

/// An admin-set `base_url` is a server-initiated request target for every
/// `suggest`/chat/reindex call — without this, a stolen/forged admin session
/// could turn the AI endpoints into an SSRF proxy against internal services
/// (e.g. a cloud metadata endpoint), with the response partially reflected
/// back via `ApiError::AiProvider`. This is a literal-address check, not DNS
/// resolution — it stops the obvious direct-IP case, not rebinding attacks.
pub(crate) fn validate_base_url(raw: &str) -> Result<(), DomainError> {
    let url = Url::parse(raw)
        .map_err(|_| DomainError::Validation("base_url must be a valid URL".into()))?;

    if url.scheme() != "http" && url.scheme() != "https" {
        return Err(DomainError::Validation(
            "base_url must use http or https".into(),
        ));
    }

    let host = url
        .host_str()
        .ok_or_else(|| DomainError::Validation("base_url must include a host".into()))?;

    if host.eq_ignore_ascii_case("localhost") {
        return Err(DomainError::Validation(
            "base_url may not target localhost".into(),
        ));
    }

    // An IPv6 host comes in brackets, which `IpAddr` does not read.
    if let Ok(ip) = host.trim_matches(['[', ']']).parse::<IpAddr>()
        && !is_public_address(ip)
    {
        return Err(DomainError::Validation(
            "base_url may not target a loopback, link-local, or private address".into(),
        ));
    }

    Ok(())
}

/// What a client sees on `GET` — the key is masked, never the real value.
#[derive(Debug, Clone, Serialize)]
pub struct AiSettingsView {
    pub provider: AiProviderKind,
    pub model: String,
    pub fast_model: Option<String>,
    pub sharing: ModelSharing,
    /// `None` when no key is stored; otherwise a masked display copy (`"sk-...ab12"`).
    pub api_key_masked: Option<String>,
    pub base_url: Option<String>,
}

impl From<&AiSettings> for AiSettingsView {
    fn from(settings: &AiSettings) -> Self {
        Self {
            provider: settings.provider,
            model: settings.model.clone(),
            fast_model: settings.fast_model.clone(),
            sharing: settings.sharing,
            api_key_masked: settings.api_key.as_deref().map(mask_key),
            base_url: settings.base_url.clone(),
        }
    }
}

/// Keeps only the last 4 characters — enough for the owner to recognize *which*
/// key is stored without the response ever carrying anything usable.
pub(crate) fn mask_key(key: &str) -> String {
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
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: Some("sk-ant-abcdefgh1234".to_owned()),
            base_url: None,
        };
        let view = AiSettingsView::from(&settings);
        assert_eq!(view.api_key_masked.as_deref(), Some("sk-...1234"));
    }

    #[test]
    fn a_blank_fast_model_means_the_main_model_does_everything() {
        let mut settings = AiSettings::default_unconfigured();
        assert_eq!(settings.fast_model_name(), None);
        settings.fast_model = Some("  ".to_owned());
        assert_eq!(settings.fast_model_name(), None);
        settings.fast_model = Some(" claude-haiku-5 ".to_owned());
        assert_eq!(settings.fast_model_name(), Some("claude-haiku-5"));
        assert_eq!(settings.fast_route().model, "claude-haiku-5");
    }

    #[test]
    fn settings_saved_before_the_fast_model_existed_still_load() {
        let stored = serde_json::json!({ "provider": "anthropic", "model": "claude-sonnet-5" });
        let settings: AiSettings = serde_json::from_value(stored).expect("old settings load");
        assert_eq!(settings.fast_model, None);
        assert_eq!(settings.sharing, ModelSharing::default());
        assert!(!settings.sharing.readers_may_use_main);
    }

    #[test]
    fn small_jobs_go_to_the_model_the_owner_chose_for_them() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = "strong".to_owned();
        settings.fast_model = Some("light".to_owned());
        assert_eq!(settings.clone().for_small_jobs().model, "light");
        settings.sharing.small_jobs = SmallJobs::Main;
        assert_eq!(settings.for_small_jobs().model, "strong");
    }

    #[test]
    fn view_has_no_masked_key_when_none_is_stored() {
        let view = AiSettingsView::from(&AiSettings::default_unconfigured());
        assert_eq!(view.api_key_masked, None);
    }

    #[test]
    fn the_only_model_named_does_both_jobs() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = " ".to_owned();
        settings.fast_model = Some("light".to_owned());
        assert!(settings.validate().is_ok());
        let settings = settings.with_one_model_for_both();
        assert_eq!(settings.model, "light");
        assert_eq!(settings.fast_route().model, "light");

        let mut settings = AiSettings::default_unconfigured();
        settings.model = "strong".to_owned();
        let settings = settings.with_one_model_for_both();
        assert_eq!(settings.model, "strong");
        assert_eq!(settings.fast_route().model, "strong");
    }

    #[test]
    fn rejects_settings_that_name_no_model() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = "  ".to_owned();
        assert!(settings.validate().is_err());
    }

    #[test]
    fn openai_compatible_requires_a_base_url() {
        let settings = AiSettings {
            provider: AiProviderKind::OpenAiCompatible,
            model: "local-model".to_owned(),
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: None,
            base_url: None,
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_a_base_url_targeting_a_cloud_metadata_address() {
        let settings = AiSettings {
            provider: AiProviderKind::OpenAiCompatible,
            model: "local-model".to_owned(),
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: None,
            base_url: Some("http://169.254.169.254/latest/meta-data/".to_owned()),
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_a_base_url_targeting_localhost_or_loopback() {
        for raw in [
            "http://localhost:11434",
            "http://127.0.0.1:8080",
            "http://[::1]:11434",
            "http://[::ffff:169.254.169.254]/latest/meta-data/",
        ] {
            let settings = AiSettings {
                provider: AiProviderKind::OpenAiCompatible,
                model: "local-model".to_owned(),
                fast_model: None,
                sharing: ModelSharing::default(),
                api_key: None,
                base_url: Some(raw.to_owned()),
            };
            assert!(
                settings.validate().is_err(),
                "expected {raw} to be rejected"
            );
        }
    }

    #[test]
    fn rejects_a_non_http_scheme() {
        let settings = AiSettings {
            provider: AiProviderKind::OpenAiCompatible,
            model: "local-model".to_owned(),
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: None,
            base_url: Some("file:///etc/passwd".to_owned()),
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn accepts_a_normal_public_base_url() {
        let settings = AiSettings {
            provider: AiProviderKind::OpenAiCompatible,
            model: "local-model".to_owned(),
            fast_model: None,
            sharing: ModelSharing::default(),
            api_key: None,
            base_url: Some("https://api.together.xyz/v1".to_owned()),
        };
        assert!(settings.validate().is_ok());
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
            serde_json::to_string(&AiProviderKind::Gemini).unwrap(),
            "\"gemini\""
        );
        assert_eq!(
            serde_json::to_string(&AiProviderKind::OpenAiCompatible).unwrap(),
            "\"openai-compatible\""
        );
    }
}
