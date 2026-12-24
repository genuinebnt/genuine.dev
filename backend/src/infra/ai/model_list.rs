//! The models a provider says it offers, so the owner picks one instead of typing its name (docs/AGENT-PLAN.md §69), and
//! whether it still offers one that was picked before.
//!
//! Each provider has its own list endpoint and its own shape; the parsing is kept apart from the request so it can be tested
//! with a sample answer. The key is the owner's, sent to the provider the owner chose, and is not kept.

use std::time::Duration;

use reqwest::{RequestBuilder, StatusCode};
use serde::Serialize;
use serde_json::Value;
use url::Url;

use super::openrouter::{self, Abilities};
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

/// One model a provider lists.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Offered {
    pub name: String,
    /// What it can do, from a provider that says so; `None` from the others.
    pub can: Option<Can>,
}

/// What the owner is told about a model before picking it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Can {
    pub see: bool,
    /// The assistant works through its tools, so it cannot run on a model without them.
    pub use_tools: bool,
}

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
            AiProviderKind::OpenRouter => openrouter::MODELS_ADDRESS.to_owned(),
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

    /// Where the provider answers for `model` alone.
    async fn address_of(&self, model: &str) -> Result<Url, String> {
        if self.provider == AiProviderKind::OpenRouter {
            // It also knows a model by its dated name here, which its list leaves out.
            let mut address = openrouter::address_of("models", model)?;
            address
                .path_segments_mut()
                .map_err(|()| UNASKABLE.to_owned())?
                .push("endpoints");
            return Ok(address);
        }
        let mut address = self.models_address().await?;
        address
            .path_segments_mut()
            .map_err(|()| UNASKABLE.to_owned())?
            .push(model);
        Ok(address)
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
            AiProviderKind::OpenAi
            | AiProviderKind::OpenRouter
            | AiProviderKind::OpenAiCompatible => request.bearer_auth(&self.key),
        })
    }
}

pub(super) const UNASKABLE: &str = "the provider's address cannot be asked";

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

/// Every model the provider lists for `account`, or a sentence saying why they could not be had.
pub async fn listed(account: &Account) -> Result<Vec<Offered>, String> {
    let mut address = account.models_address().await?;
    match account.provider {
        AiProviderKind::Anthropic => address.set_query(Some(&format!("limit={PAGE}"))),
        AiProviderKind::Gemini => address.set_query(Some(&format!("pageSize={PAGE}"))),
        AiProviderKind::OpenAi | AiProviderKind::OpenRouter | AiProviderKind::OpenAiCompatible => {}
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
    Ok(offered_in(account.provider, &body))
}

/// The models of `listed` a chat can run on, for a picker.
pub fn for_chat(mut listed: Vec<Offered>) -> Vec<Offered> {
    listed.retain(|model| {
        let name = model.name.to_lowercase();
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
pub async fn knows(account: &Account, listed: &[Offered], model: &str) -> Result<bool, String> {
    let model = model.trim().trim_start_matches("models/");
    if on_list(account.provider, listed, model) {
        return Ok(true);
    }
    if account.provider == AiProviderKind::OpenAiCompatible {
        // A server that lists nothing says nothing about the model.
        return Ok(listed.is_empty());
    }
    let response = account
        .request(account.address_of(model).await?)?
        .send()
        .await
        .map_err(|error| unreachable(&error))?;
    match response.status() {
        status if status.is_success() => Ok(true),
        StatusCode::NOT_FOUND => Ok(false),
        status => Err(refusal(account.provider, status)),
    }
}

/// Whether `model` is one of `listed`, also when the list gives it with its tag (`name:latest`). At OpenRouter a tag makes it
/// another model, with its own price and life.
fn on_list(provider: AiProviderKind, listed: &[Offered], model: &str) -> bool {
    listed.iter().any(|offered| {
        offered.name.strip_prefix(model).is_some_and(|rest| {
            rest.is_empty() || (rest.starts_with(':') && provider != AiProviderKind::OpenRouter)
        })
    })
}

/// The models in a provider's list answer.
fn offered_in(provider: AiProviderKind, body: &Value) -> Vec<Offered> {
    let entries = |list: &str| body[list].as_array().into_iter().flatten();
    let named = |name: &str| Offered {
        name: name.to_owned(),
        can: None,
    };
    let mut models: Vec<Offered> = match provider {
        AiProviderKind::Gemini => entries("models")
            // Embedding and other models cannot answer a chat.
            .filter(|model| {
                model["supportedGenerationMethods"]
                    .as_array()
                    .is_some_and(|methods| methods.iter().any(|method| method == "generateContent"))
            })
            .filter_map(|model| model["name"].as_str())
            .map(|name| named(name.trim_start_matches("models/")))
            .collect(),
        AiProviderKind::OpenRouter => entries("data")
            .filter(|model| openrouter::is_for_chat(model))
            .filter_map(|model| {
                let abilities = Abilities::of_entry(model);
                Some(Offered {
                    name: model["id"].as_str()?.to_owned(),
                    can: Some(Can {
                        see: abilities.images,
                        use_tools: abilities.tools,
                    }),
                })
            })
            .collect(),
        AiProviderKind::Anthropic | AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            entries("data")
                .filter_map(|model| model["id"].as_str())
                .map(named)
                .collect()
        }
    };
    models.sort_by(|a, b| a.name.cmp(&b.name));
    models.dedup_by(|a, b| a.name == b.name);
    models
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn plain(names: &[&str]) -> Vec<Offered> {
        let offered = |name: &&str| Offered {
            name: (*name).to_owned(),
            can: None,
        };
        names.iter().map(offered).collect()
    }

    #[test]
    fn an_openai_style_list_gives_its_ids_sorted_once() {
        let body = json!({ "data": [{ "id": "gpt-b" }, { "id": "gpt-a" }, { "id": "gpt-b" }] });
        assert_eq!(
            offered_in(AiProviderKind::OpenAi, &body),
            plain(&["gpt-a", "gpt-b"])
        );
    }

    #[test]
    fn a_gemini_list_keeps_only_models_that_can_chat_and_drops_the_prefix() {
        let body = json!({ "models": [
            { "name": "models/gemini-pro", "supportedGenerationMethods": ["generateContent"] },
            { "name": "models/embed-1", "supportedGenerationMethods": ["embedContent"] },
        ] });
        assert_eq!(
            offered_in(AiProviderKind::Gemini, &body),
            plain(&["gemini-pro"])
        );
    }

    #[test]
    fn a_list_that_says_what_each_model_can_do_is_passed_on_with_it() {
        let model = |id: &str, writes: &str| {
            json!({
                "id": id,
                "architecture": { "input_modalities": ["text", "image"], "output_modalities": [writes] },
                "supported_parameters": ["max_tokens"],
            })
        };
        let body =
            json!({ "data": [model("maker/chat-5", "text"), model("maker/song-2", "audio")] });
        assert_eq!(
            offered_in(AiProviderKind::OpenRouter, &body),
            [Offered {
                name: "maker/chat-5".to_owned(),
                can: Some(Can {
                    see: true,
                    use_tools: false
                }),
            }]
        );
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
        assert_eq!(for_chat(plain(&listed)), plain(&["chat-5", "olive-7b"]));
    }

    #[test]
    fn a_tagged_name_is_on_the_list_without_its_tag_and_a_longer_one_is_not() {
        let listed = plain(&["llama:latest", "light-2"]);
        let own = AiProviderKind::OpenAiCompatible;
        assert!(on_list(own, &listed, "llama"));
        assert!(on_list(own, &listed, "light-2"));
        assert!(!on_list(own, &listed, "light"));
        assert!(!on_list(AiProviderKind::OpenRouter, &listed, "llama"));
    }

    #[tokio::test]
    async fn a_compatible_server_is_taken_at_its_word_unless_it_lists_nothing() {
        let account = Account {
            provider: AiProviderKind::OpenAiCompatible,
            base_url: Some("https://models.example.com/v1".to_owned()),
            key: "k".to_owned(),
        };
        let listed = plain(&["one"]);
        assert_eq!(knows(&account, &listed, "one").await, Ok(true));
        assert_eq!(knows(&account, &listed, "two").await, Ok(false));
        assert_eq!(knows(&account, &[], "two").await, Ok(true));
    }

    #[test]
    fn an_answer_in_another_shape_is_an_empty_list_not_a_crash() {
        assert!(offered_in(AiProviderKind::Anthropic, &json!({ "oops": 1 })).is_empty());
    }
}
