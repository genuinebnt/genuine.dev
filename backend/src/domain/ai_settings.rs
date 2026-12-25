//! AI provider configuration (Cmd+K hub, editor assist — `docs/ROADMAP.md`).
//!
//! Stored via `site_settings` under the `ai_settings` key. The API keys are the one
//! part that must never round-trip in full over `GET` — [`AiSettingsView`] carries
//! masked display copies instead, so a client can't casually read a real key back
//! out of the settings response.

use std::collections::BTreeMap;
use std::net::IpAddr;

use serde::{Deserialize, Serialize};
use url::Url;

use super::{DomainError, is_public_address};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
pub enum AiProviderKind {
    #[serde(rename = "anthropic")]
    Anthropic,
    #[serde(rename = "openai")]
    OpenAi,
    #[serde(rename = "gemini")]
    Gemini,
    /// One key for the models of many makers, named `maker/model`.
    #[serde(rename = "openrouter")]
    OpenRouter,
    /// Anything speaking the OpenAI chat-completions wire format at a custom
    /// `base_url` — a self-hosted model server, Groq, Together.ai, Ollama, etc.
    #[serde(rename = "openai-compatible")]
    OpenAiCompatible,
}

impl AiProviderKind {
    pub const ALL: [Self; 5] = [
        Self::Anthropic,
        Self::OpenAi,
        Self::Gemini,
        Self::OpenRouter,
        Self::OpenAiCompatible,
    ];

    /// The stable name, as stored in the settings and in `ai_calls.provider`.
    pub fn key(self) -> &'static str {
        match self {
            AiProviderKind::Anthropic => "anthropic",
            AiProviderKind::OpenAi => "openai",
            AiProviderKind::Gemini => "gemini",
            AiProviderKind::OpenRouter => "openrouter",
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

/// Which model does the owner's own work in the editor and the chat.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum OwnWork {
    /// The model named for it, always.
    #[default]
    Main,
    /// The readers' lighter model for small jobs, and the other one for the rest.
    Auto,
}

/// How hard the owner's model thinks in the assistant's work. Thinking is paid for like writing, and takes time.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Thinking {
    Low,
    /// As the provider has it.
    #[default]
    Normal,
    High,
    /// High while a post is written or changed, normal for everything else.
    Auto,
}

/// How the readers' model and the owner's share the work when both are set.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct ModelSharing {
    /// Readers are answered by the owner's model while their own is unavailable, instead of being asked to try later.
    pub readers_may_use_main: bool,
    pub small_jobs: SmallJobs,
    pub own_work: OwnWork,
}

/// The owner's API keys, at most one for each provider. A blank key counts as none.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(transparent)]
pub struct ProviderKeys(BTreeMap<AiProviderKind, String>);

impl ProviderKeys {
    /// Only the key of `provider`, when there is one.
    pub fn one(provider: AiProviderKind, key: Option<String>) -> Self {
        let mut keys = Self::default();
        keys.set(provider, key);
        keys
    }

    pub fn get(&self, provider: AiProviderKind) -> Option<&str> {
        self.0.get(&provider).map(String::as_str)
    }

    /// Keeps `key` for `provider`; `None` or a blank one removes what was kept.
    pub fn set(&mut self, provider: AiProviderKind, key: Option<String>) {
        match key.map(|key| key.trim().to_owned()) {
            Some(key) if !key.is_empty() => self.0.insert(provider, key),
            _ => self.0.remove(&provider),
        };
    }
}

/// Stored shape — the real keys live here, plaintext, same trust boundary as the
/// rest of `site_settings`. Never serialized straight back out to a client.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "StoredAiSettings")]
pub struct AiSettings {
    /// Whose model does the owner's own work.
    pub provider: AiProviderKind,
    /// The model of the owner's own work. Saved empty when only the readers' model is named, which then does both.
    pub model: String,
    /// Whose model answers readers; `None` when it is the provider of the owner's model.
    pub fast_provider: Option<AiProviderKind>,
    /// A smaller, cheaper model for readers' questions and the owner's small jobs. Empty or missing means the main model
    /// does it all.
    pub fast_model: Option<String>,
    pub sharing: ModelSharing,
    /// Of the owner's model only: readers are answered with the provider's usual thinking.
    pub thinking: Thinking,
    pub api_keys: ProviderKeys,
    /// Only meaningful (and shown) for `OpenAiCompatible`.
    pub base_url: Option<String>,
}

/// What may be found in the database: also the settings saved while there was a single key, which was the provider's.
#[derive(Deserialize)]
struct StoredAiSettings {
    provider: AiProviderKind,
    model: String,
    #[serde(default)]
    fast_provider: Option<AiProviderKind>,
    #[serde(default)]
    fast_model: Option<String>,
    #[serde(default)]
    sharing: ModelSharing,
    #[serde(default)]
    thinking: Thinking,
    #[serde(default)]
    api_keys: ProviderKeys,
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    base_url: Option<String>,
}

impl From<StoredAiSettings> for AiSettings {
    fn from(stored: StoredAiSettings) -> Self {
        let mut api_keys = stored.api_keys;
        if api_keys.get(stored.provider).is_none() {
            api_keys.set(stored.provider, stored.api_key);
        }
        Self {
            provider: stored.provider,
            model: stored.model,
            fast_provider: stored.fast_provider,
            fast_model: stored.fast_model,
            sharing: stored.sharing,
            thinking: stored.thinking,
            api_keys,
            base_url: stored.base_url,
        }
    }
}

impl AiSettings {
    /// Sane zero-config starting point for a fresh install — no key, so every
    /// AI-calling endpoint still fails closed until the owner sets one.
    pub fn default_unconfigured() -> Self {
        Self::of(AiProviderKind::Anthropic, "claude-sonnet-5")
    }

    /// One model of one provider, with no key yet.
    pub fn of(provider: AiProviderKind, model: &str) -> Self {
        Self {
            provider,
            model: model.to_owned(),
            fast_provider: None,
            fast_model: None,
            sharing: ModelSharing::default(),
            thinking: Thinking::default(),
            api_keys: ProviderKeys::default(),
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
    pub fn with_one_model_for_both(self) -> Self {
        if self.model.trim().is_empty() {
            let thinking = self.thinking;
            Self {
                thinking,
                ..self.fast_route()
            }
        } else {
            self
        }
    }

    /// These settings with the model that does the owner's small jobs.
    pub fn for_small_jobs(self) -> Self {
        match self.sharing.small_jobs {
            SmallJobs::Readers => self.fast_route(),
            SmallJobs::Main => self,
        }
    }

    /// These settings with the model that takes small jobs of the owner's work off the main one: the readers', when the owner chose
    /// Auto and the two are not the same.
    pub fn light_model(&self) -> Option<Self> {
        let light = self.clone().fast_route();
        (self.sharing.own_work == OwnWork::Auto && !light.same_model(self)).then_some(light)
    }

    /// These settings with the model swapped for the fast one, when there is one, and with its usual thinking.
    pub fn fast_route(mut self) -> Self {
        self.thinking = Thinking::Normal;
        if let Some(fast) = self.fast_model_name().map(str::to_owned) {
            self.model = fast;
            self.provider = self.fast_provider.unwrap_or(self.provider);
        }
        self
    }

    /// Whether `other` asks the same model of the same provider.
    pub fn same_model(&self, other: &Self) -> bool {
        self.provider == other.provider && self.model.trim() == other.model.trim()
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.model.trim().is_empty() && self.fast_model_name().is_none() {
            return Err(DomainError::Validation("name at least one model".into()));
        }
        let base_url = self.base_url.as_deref().unwrap_or("").trim();
        if !base_url.is_empty() {
            return validate_base_url(base_url);
        }
        let asked = [self.provider, self.clone().fast_route().provider];
        if asked.contains(&AiProviderKind::OpenAiCompatible) {
            return Err(DomainError::Validation(
                "base_url is required for an openai-compatible provider".into(),
            ));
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

/// What a client sees on `GET` — the keys are masked, never the real values.
#[derive(Debug, Clone, Serialize)]
pub struct AiSettingsView {
    pub provider: AiProviderKind,
    pub model: String,
    pub fast_provider: Option<AiProviderKind>,
    pub fast_model: Option<String>,
    pub sharing: ModelSharing,
    pub thinking: Thinking,
    /// A masked display copy (`"sk-...ab12"`) for each provider that has a key.
    pub api_keys_masked: BTreeMap<AiProviderKind, String>,
    pub base_url: Option<String>,
}

impl From<&AiSettings> for AiSettingsView {
    fn from(settings: &AiSettings) -> Self {
        Self {
            provider: settings.provider,
            model: settings.model.clone(),
            fast_provider: settings.fast_provider,
            fast_model: settings.fast_model.clone(),
            sharing: settings.sharing,
            thinking: settings.thinking,
            api_keys_masked: AiProviderKind::ALL
                .into_iter()
                .filter_map(|provider| Some((provider, mask_key(settings.api_keys.get(provider)?))))
                .collect(),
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
        let mut settings = AiSettings::default_unconfigured();
        settings
            .api_keys
            .set(AiProviderKind::Gemini, Some("sk-abcdefgh1234".to_owned()));
        let view = AiSettingsView::from(&settings);
        assert_eq!(
            view.api_keys_masked,
            BTreeMap::from([(AiProviderKind::Gemini, "sk-...1234".to_owned())])
        );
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
    fn a_light_model_is_named_only_under_auto_and_when_it_is_another_one() {
        let mut settings = AiSettings::default_unconfigured();
        settings.model = "strong".to_owned();
        settings.fast_model = Some("light".to_owned());
        assert!(settings.light_model().is_none());
        settings.sharing.own_work = OwnWork::Auto;
        assert_eq!(settings.light_model().expect("a light one").model, "light");
        settings.fast_model = None;
        assert!(settings.light_model().is_none());
    }

    #[test]
    fn the_single_key_saved_before_is_the_key_of_its_provider() {
        let stored = serde_json::json!({ "provider": "gemini", "model": "m", "api_key": "k" });
        let settings: AiSettings = serde_json::from_value(stored).expect("old settings load");
        assert_eq!(settings.api_keys.get(AiProviderKind::Gemini), Some("k"));

        let saved_again = serde_json::to_value(&settings).expect("settings are stored");
        assert_eq!(
            saved_again["api_keys"],
            serde_json::json!({ "gemini": "k" })
        );
        let settings: AiSettings = serde_json::from_value(saved_again).expect("settings load");
        assert_eq!(settings.api_keys.get(AiProviderKind::Gemini), Some("k"));
        assert_eq!(settings.api_keys.get(AiProviderKind::Anthropic), None);
    }

    #[test]
    fn the_readers_model_may_come_from_another_provider() {
        let mut settings = AiSettings::of(AiProviderKind::Anthropic, "strong");
        settings.fast_model = Some("light".to_owned());
        assert_eq!(
            settings.clone().fast_route().provider,
            AiProviderKind::Anthropic
        );
        settings.fast_provider = Some(AiProviderKind::Gemini);
        let readers = settings.clone().fast_route();
        assert_eq!(
            (readers.provider, readers.model.as_str()),
            (AiProviderKind::Gemini, "light")
        );

        // The only one named does both jobs, at its own provider.
        settings.model = String::new();
        let main = settings.with_one_model_for_both();
        assert_eq!(main.provider, AiProviderKind::Gemini);
        assert!(main.same_model(&main.clone().fast_route()));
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
        let settings = AiSettings::of(AiProviderKind::OpenAiCompatible, "local-model");
        assert!(settings.validate().is_err());

        let mut settings = AiSettings::default_unconfigured();
        settings.fast_model = Some("local-model".to_owned());
        settings.fast_provider = Some(AiProviderKind::OpenAiCompatible);
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_a_base_url_targeting_a_cloud_metadata_address() {
        let settings = AiSettings {
            base_url: Some("http://169.254.169.254/latest/meta-data/".to_owned()),
            ..AiSettings::of(AiProviderKind::OpenAiCompatible, "local-model")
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
                base_url: Some(raw.to_owned()),
                ..AiSettings::of(AiProviderKind::OpenAiCompatible, "local-model")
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
            base_url: Some("file:///etc/passwd".to_owned()),
            ..AiSettings::of(AiProviderKind::OpenAiCompatible, "local-model")
        };
        assert!(settings.validate().is_err());
    }

    #[test]
    fn accepts_a_normal_public_base_url() {
        let settings = AiSettings {
            base_url: Some("https://api.together.xyz/v1".to_owned()),
            ..AiSettings::of(AiProviderKind::OpenAiCompatible, "local-model")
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
            serde_json::to_string(&AiProviderKind::OpenRouter).unwrap(),
            "\"openrouter\""
        );
        assert_eq!(
            serde_json::to_string(&AiProviderKind::OpenAiCompatible).unwrap(),
            "\"openai-compatible\""
        );
    }

    #[test]
    fn readers_never_get_the_thinking_set_for_the_owner() {
        let mut settings = AiSettings::of(AiProviderKind::Anthropic, "strong");
        settings.thinking = Thinking::High;
        assert_eq!(settings.fast_route().thinking, Thinking::Normal);
    }

    #[test]
    fn a_readers_model_that_does_both_jobs_thinks_hard_for_the_owner() {
        let mut settings = AiSettings::of(AiProviderKind::Anthropic, "");
        settings.fast_model = Some("light".to_owned());
        settings.thinking = Thinking::High;
        let settings = settings.with_one_model_for_both();
        assert_eq!(
            (settings.model.as_str(), settings.thinking),
            ("light", Thinking::High)
        );
    }
}
