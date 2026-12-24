//! How much a provider lets one key ask, for the "Free Gemini key" meters in Analytics → AI. A free key is limited per
//! model: so many requests a minute, tokens a minute and requests a day.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::{AiProviderKind, DomainError, EmbeddingProviderKind};

/// The limits of one model; `None` where there is none, or none is known.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct KeyLimits {
    pub requests_per_minute: Option<u32>,
    pub tokens_per_minute: Option<u32>,
    pub requests_per_day: Option<u32>,
}

/// What Google gave a free key in December 2026. It publishes no list to read them from, so a refusal that names another
/// number, or the owner, corrects them.
const FREE_GEMINI_CHAT: KeyLimits = KeyLimits {
    requests_per_minute: Some(15),
    tokens_per_minute: Some(250_000),
    requests_per_day: Some(500),
};
const FREE_GEMINI_EMBEDDINGS: KeyLimits = KeyLimits {
    requests_per_minute: Some(100),
    tokens_per_minute: Some(30_000),
    requests_per_day: Some(1_000),
};

impl KeyLimits {
    /// The most any field takes, so a slip of the keyboard is told instead of kept.
    const MOST: u32 = 1_000_000_000;

    pub fn of_chat(provider: AiProviderKind) -> Self {
        match provider {
            AiProviderKind::Gemini => FREE_GEMINI_CHAT,
            AiProviderKind::Anthropic
            | AiProviderKind::OpenAi
            | AiProviderKind::OpenRouter
            | AiProviderKind::OpenAiCompatible => Self::default(),
        }
    }

    pub fn of_embeddings(provider: EmbeddingProviderKind) -> Self {
        match provider {
            EmbeddingProviderKind::Gemini => FREE_GEMINI_EMBEDDINGS,
            EmbeddingProviderKind::Voyage | EmbeddingProviderKind::OpenAi => Self::default(),
        }
    }

    /// These limits where they say something, and `otherwise` where they do not.
    pub fn or(self, otherwise: Self) -> Self {
        Self {
            requests_per_minute: self.requests_per_minute.or(otherwise.requests_per_minute),
            tokens_per_minute: self.tokens_per_minute.or(otherwise.tokens_per_minute),
            requests_per_day: self.requests_per_day.or(otherwise.requests_per_day),
        }
    }

    fn validate(&self) -> Result<(), DomainError> {
        let given = [
            self.requests_per_minute,
            self.tokens_per_minute,
            self.requests_per_day,
        ];
        if given
            .into_iter()
            .flatten()
            .any(|n| n == 0 || n > Self::MOST)
        {
            return Err(DomainError::Validation(
                "a limit of the key is a number from 1 up; leave it empty when there is none"
                    .to_owned(),
            ));
        }
        Ok(())
    }

    /// The limits a provider's refusal names. Google answers a 429 with the quota that was passed:
    /// `{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "500"}`.
    pub fn named_in(refusal: &str) -> Self {
        let mut named = Self::default();
        let body = refusal
            .find('{')
            .zip(refusal.rfind('}'))
            .filter(|(start, end)| start < end)
            .and_then(|(start, end)| {
                serde_json::from_str::<serde_json::Value>(&refusal[start..=end]).ok()
            });
        let details = body
            .as_ref()
            .and_then(|body| body.pointer("/error/details"))
            .and_then(serde_json::Value::as_array);
        for violation in details
            .into_iter()
            .flatten()
            .filter_map(|detail| detail["violations"].as_array())
            .flatten()
        {
            let id = violation["quotaId"].as_str().unwrap_or_default();
            let Some(value) = violation["quotaValue"]
                .as_str()
                .and_then(|value| value.parse().ok())
                .filter(|value| *value > 0)
            else {
                continue;
            };
            if id.contains("PerDay") {
                named.requests_per_day = Some(value);
            } else if id.contains("Token") {
                named.tokens_per_minute = Some(value);
            } else if id.contains("PerMinute") {
                named.requests_per_minute = Some(value);
            }
        }
        named
    }
}

/// What is stored under `ai_key_limits`: what the owner typed in Settings → AI, and what refusals have named, by model.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AiKeyLimits {
    pub chat: KeyLimits,
    pub embeddings: KeyLimits,
    pub learned: BTreeMap<String, KeyLimits>,
}

impl AiKeyLimits {
    pub const SETTINGS_KEY: &'static str = "ai_key_limits";

    pub fn validate(&self) -> Result<(), DomainError> {
        self.chat.validate()?;
        self.embeddings.validate()
    }

    /// Notes what a refusal named for `model`. Returns whether that is news.
    pub fn learn(&mut self, model: &str, named: KeyLimits) -> bool {
        let before = self.learned.get(model).copied().unwrap_or_default();
        let now = named.or(before);
        if now == before {
            return false;
        }
        self.learned.insert(model.to_owned(), now);
        true
    }

    /// The limits that hold for `model`: the owner's word, then the provider's own, then what is known of a free key.
    pub fn for_chat(&self, provider: AiProviderKind, model: &str) -> KeyLimits {
        self.chat
            .or(self.learned_for(model))
            .or(KeyLimits::of_chat(provider))
    }

    pub fn for_embeddings(&self, provider: EmbeddingProviderKind, model: &str) -> KeyLimits {
        self.embeddings
            .or(self.learned_for(model))
            .or(KeyLimits::of_embeddings(provider))
    }

    fn learned_for(&self, model: &str) -> KeyLimits {
        self.learned.get(model).copied().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const REFUSAL: &str = r#"status 429 Too Many Requests: { "error": { "code": 429, "details": [
        { "@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [
            { "quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "200" },
            { "quotaId": "GenerateContentInputTokensPerModelPerMinute-FreeTier", "quotaValue": "125000" } ] },
        { "@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "31s" } ] } }"#;

    #[test]
    fn a_refusal_names_the_limits_that_were_passed_and_no_other() {
        assert_eq!(
            KeyLimits::named_in(REFUSAL),
            KeyLimits {
                requests_per_minute: None,
                tokens_per_minute: Some(125_000),
                requests_per_day: Some(200),
            }
        );
        assert_eq!(KeyLimits::named_in("status 429"), KeyLimits::default());
    }

    #[test]
    fn the_owner_is_believed_before_the_refusal_and_the_refusal_before_what_is_known() {
        let mut stored = AiKeyLimits::default();
        assert!(stored.learn("gemini-flash", KeyLimits::named_in(REFUSAL)));
        assert!(!stored.learn("gemini-flash", KeyLimits::named_in(REFUSAL)));
        stored.chat.tokens_per_minute = Some(1_000_000);

        let now = stored.for_chat(AiProviderKind::Gemini, "gemini-flash");

        assert_eq!(now.tokens_per_minute, Some(1_000_000));
        assert_eq!(now.requests_per_day, Some(200));
        assert_eq!(now.requests_per_minute, Some(15));
        assert_eq!(
            stored.for_chat(AiProviderKind::Anthropic, "claude"),
            KeyLimits {
                tokens_per_minute: Some(1_000_000),
                ..KeyLimits::default()
            }
        );
    }

    #[test]
    fn a_limit_of_nothing_is_refused() {
        let mut stored = AiKeyLimits::default();
        stored.chat.requests_per_day = Some(0);
        assert!(stored.validate().is_err());
    }
}
