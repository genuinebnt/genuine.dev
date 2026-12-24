//! The models a provider says it offers, so the owner picks one instead of typing its name (docs/AGENT-PLAN.md §69), and
//! whether it still offers one that was picked before.
//!
//! Each provider has its own list endpoint and its own shape; the parsing is kept apart from the request so it can be tested
//! with a sample answer. The key is the owner's, sent to the provider the owner chose, and is not kept.

use std::time::Duration;

use reqwest::{RequestBuilder, StatusCode};
use serde_json::Value;
use url::Url;

use super::{resolve_api_key, validate_resolved_base_url};
use crate::domain::{AiProviderKind, AiSettings};

/// How long the provider has to answer.
const PATIENCE: Duration = Duration::from_secs(10);

/// The most a provider sends on one page of its list. No provider has this many, so one page is the whole list.
const PAGE: &str = "1000";

/// Parts of a name that tell a model apart that draws, speaks, listens or sorts instead of chatting. Providers list them with
/// the others and only some say what each is for.
const NOT_FOR_CHAT: [&str; 14] = [
    "embed",
    "tts",
    "whisper",
    "transcribe",
    "speech",
    "audio",
    "realtime",
    "live",
    "image",
    "imagen",
    "dall-e",
    "sora",
    "veo",
    "moderation",
];

/// A provider with the owner's key for it: where its models are asked about.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Account {
    pub provider: AiProviderKind,
    /// Only used for a compatible server.
    pub base_url: Option<String>,
    pub key: String,
}

impl Account {
    /// The account the model of `settings` is asked with; `None` without a key.
    pub fn of(settings: &AiSettings) -> Option<Self> {
        Some(Self {
            provider: settings.provider,
            base_url: settings.base_url.clone(),
            key: resolve_api_key(settings)?,
        })
    }

    /// Where the provider lists its models.
    async fn models_address(&self) -> Result<Url, String> {
        let address = match self.provider {
            AiProviderKind::Anthropic => "https://api.anthropic.com/v1/models".to_owned(),
            AiProviderKind::OpenAi => "https://api.openai.com/v1/models".to_owned(),
            AiProviderKind::Gemini => {
                "https://generativelanguage.googleapis.com/v1beta/models".to_owned()
            }
            AiProviderKind::OpenAiCompatible => {
                let base = self
                    .base_url
                    .as_deref()
                    .map(str::trim)
                    .filter(|base| !base.is_empty())
                    .ok_or("this provider needs its base URL first")?;
                crate::domain::validate_base_url(base).map_err(|error| error.to_string())?;
                validate_resolved_base_url(base)
                    .await
                    .map_err(|error| error.reason())?;
                format!("{}/models", base.trim_end_matches('/'))
            }
        };
        Url::parse(&address).map_err(|error| error.to_string())
    }

    fn request(&self, address: Url) -> Result<RequestBuilder, String> {
        let client = reqwest::Client::builder()
            .timeout(PATIENCE)
            .build()
            .map_err(|error| error.to_string())?;
        let request = client.get(address);
        Ok(match self.provider {
            AiProviderKind::Anthropic => request
                .header("x-api-key", &self.key)
                .header("anthropic-version", "2023-06-01"),
            AiProviderKind::Gemini => request.header("x-goog-api-key", &self.key),
            AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
                request.bearer_auth(&self.key)
            }
        })
    }
}

fn refusal(provider: AiProviderKind, status: StatusCode) -> String {
    match (provider, status.as_u16()) {
        // Gemini calls a key it does not know a bad request.
        (_, 401 | 403) | (AiProviderKind::Gemini, 400) => "the provider refused the key".to_owned(),
        (_, code) => format!("the provider answered {code}"),
    }
}

fn unreachable(error: &reqwest::Error) -> String {
    // The address is left out: it is long, and the owner chose the provider by name.
    if error.is_timeout() {
        "the provider did not answer in time".to_owned()
    } else {
        "the provider could not be reached".to_owned()
    }
}

/// Every model name the provider lists for `account`, or a sentence saying why they could not be had.
pub async fn listed(account: &Account) -> Result<Vec<String>, String> {
    let mut address = account.models_address().await?;
    match account.provider {
        AiProviderKind::Anthropic => address.set_query(Some(&format!("limit={PAGE}"))),
        AiProviderKind::Gemini => address.set_query(Some(&format!("pageSize={PAGE}"))),
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {}
    }
    let response = account
        .request(address)?
        .send()
        .await
        .map_err(|error| unreachable(&error))?;
    if !response.status().is_success() {
        return Err(refusal(account.provider, response.status()));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|_| "the provider's list could not be read".to_owned())?;
    Ok(names_in(account.provider, &body))
}

/// The names of `listed` a chat can run on, for a picker.
pub fn for_chat(mut listed: Vec<String>) -> Vec<String> {
    listed.retain(|name| {
        let name = name.to_lowercase();
        !NOT_FOR_CHAT.iter().any(|part| {
            name.split(['-', '/', '_', ':', '.'])
                .any(|word| word == *part)
                || (part.len() > 4 && name.contains(part))
        })
    });
    listed
}

/// Whether `account` can still ask `model`: it is on the provider's list, or the provider knows it by that name all the same.
pub async fn is_offered(account: &Account, model: &str) -> Result<bool, String> {
    knows(account, &listed(account).await?, model).await
}

/// The same with the provider's list at hand. A name that is not on it may be another name of a model that is, which only the
/// provider can tell; a compatible server has no such question, so its list is taken at its word.
pub async fn knows(account: &Account, listed: &[String], model: &str) -> Result<bool, String> {
    let model = model.trim().trim_start_matches("models/");
    if on_list(listed, model) {
        return Ok(true);
    }
    if account.provider == AiProviderKind::OpenAiCompatible {
        // A server that lists nothing says nothing about the model.
        return Ok(listed.is_empty());
    }
    let mut address = account.models_address().await?;
    address
        .path_segments_mut()
        .map_err(|()| "the provider's address cannot be asked".to_owned())?
        .push(model);
    let response = account
        .request(address)?
        .send()
        .await
        .map_err(|error| unreachable(&error))?;
    match response.status() {
        status if status.is_success() => Ok(true),
        StatusCode::NOT_FOUND => Ok(false),
        status => Err(refusal(account.provider, status)),
    }
}

/// Whether `model` is one of `listed`, also when the list gives it with its tag (`name:latest`).
fn on_list(listed: &[String], model: &str) -> bool {
    listed.iter().any(|name| {
        name.strip_prefix(model)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with(':'))
    })
}

/// The model names in a provider's list answer.
fn names_in(provider: AiProviderKind, body: &Value) -> Vec<String> {
    let mut names: Vec<String> = match provider {
        AiProviderKind::Gemini => body["models"]
            .as_array()
            .into_iter()
            .flatten()
            // Embedding and other models cannot answer a chat.
            .filter(|model| {
                model["supportedGenerationMethods"]
                    .as_array()
                    .is_some_and(|methods| methods.iter().any(|method| method == "generateContent"))
            })
            .filter_map(|model| model["name"].as_str())
            .map(|name| name.trim_start_matches("models/").to_owned())
            .collect(),
        _ => body["data"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|model| model["id"].as_str())
            .map(str::to_owned)
            .collect(),
    };
    names.sort();
    names.dedup();
    names
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_openai_style_list_gives_its_ids_sorted_once() {
        let body = json!({ "data": [{ "id": "gpt-b" }, { "id": "gpt-a" }, { "id": "gpt-b" }] });
        assert_eq!(names_in(AiProviderKind::OpenAi, &body), ["gpt-a", "gpt-b"]);
    }

    #[test]
    fn a_gemini_list_keeps_only_models_that_can_chat_and_drops_the_prefix() {
        let body = json!({ "models": [
            { "name": "models/gemini-pro", "supportedGenerationMethods": ["generateContent"] },
            { "name": "models/embed-1", "supportedGenerationMethods": ["embedContent"] },
        ] });
        assert_eq!(names_in(AiProviderKind::Gemini, &body), ["gemini-pro"]);
    }

    #[test]
    fn a_picker_leaves_out_what_cannot_chat() {
        let listed = [
            "chat-5",
            "gemini-9-flash-image",
            "gemini-9-flash-tts",
            "text-embedding-3-large",
            "gpt-4o-transcribe",
            "olive-7b",
            "gemini-live-9",
        ];
        assert_eq!(
            for_chat(listed.map(str::to_owned).to_vec()),
            ["chat-5", "olive-7b"]
        );
    }

    #[test]
    fn a_tagged_name_is_on_the_list_without_its_tag_and_a_longer_one_is_not() {
        let listed = ["llama:latest".to_owned(), "light-2".to_owned()];
        assert!(on_list(&listed, "llama"));
        assert!(on_list(&listed, "light-2"));
        assert!(!on_list(&listed, "light"));
    }

    #[tokio::test]
    async fn a_compatible_server_is_taken_at_its_word_unless_it_lists_nothing() {
        let account = Account {
            provider: AiProviderKind::OpenAiCompatible,
            base_url: Some("https://models.example.com/v1".to_owned()),
            key: "k".to_owned(),
        };
        let listed = ["one".to_owned()];
        assert_eq!(knows(&account, &listed, "one").await, Ok(true));
        assert_eq!(knows(&account, &listed, "two").await, Ok(false));
        assert_eq!(knows(&account, &[], "two").await, Ok(true));
    }

    #[test]
    fn an_answer_in_another_shape_is_an_empty_list_not_a_crash() {
        assert!(names_in(AiProviderKind::Anthropic, &json!({ "oops": 1 })).is_empty());
    }
}
