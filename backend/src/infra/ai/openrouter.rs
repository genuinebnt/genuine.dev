//! What a model behind OpenRouter can do. OpenRouter passes a request on to hundreds of models from many makers and says of each
//! what it takes in, so nothing here goes by a model's name.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant};

use reqwest::StatusCode;
use serde_json::Value;
use url::Url;

use super::model_list::UNASKABLE;

/// Where its API is, also for the owner to read who is sent something.
pub const ADDRESS: &str = "https://openrouter.ai/api/v1";

/// The models the owner's key may use, after the privacy choices made at OpenRouter. The plain list answers any key, so a
/// wrong one would only be noticed at the first question.
pub(super) const MODELS_ADDRESS: &str = "https://openrouter.ai/api/v1/models/user";

/// How long an answer about a model is good for.
const KEPT: Duration = Duration::from_secs(60 * 60);
/// How soon it is asked again after it could not be reached.
const ASKED_AGAIN: Duration = Duration::from_secs(60);
/// A question of the owner may be waiting for this.
const PATIENCE: Duration = Duration::from_secs(4);

/// What one model takes in and may write.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Abilities {
    pub images: bool,
    pub pdf: bool,
    pub audio: bool,
    pub tools: bool,
    /// It thinks before it answers, which counts as output.
    pub thinks: bool,
    /// The longest answer it may be asked for, thinking included.
    pub longest_answer: Option<u64>,
}

impl Abilities {
    /// Reads one entry of OpenRouter's model list.
    pub(super) fn of_entry(entry: &Value) -> Self {
        let takes = |kind| names(&entry["architecture"]["input_modalities"], kind);
        let can = |parameter| names(&entry["supported_parameters"], parameter);
        Self {
            images: takes("image"),
            pdf: takes("file"),
            audio: takes("audio"),
            tools: can("tools"),
            thinks: can("reasoning"),
            longest_answer: entry["top_provider"]["max_completion_tokens"].as_u64(),
        }
    }
}

fn names(list: &Value, wanted: &str) -> bool {
    list.as_array()
        .is_some_and(|list| list.iter().any(|name| name == wanted))
}

/// Whether an entry of the list answers a chat in words. The others draw, compose or only take work in batches; a router picks
/// among all of them, by what is asked.
pub(super) fn is_for_chat(entry: &Value) -> bool {
    let writes = &entry["architecture"]["output_modalities"];
    let only_words = writes
        .as_array()
        .is_some_and(|kinds| kinds.iter().all(|kind| kind == "text"));
    let is_router = entry["architecture"]["tokenizer"] == "Router";
    let answers_chat =
        entry["endpoints"].is_null() || names(&entry["endpoints"], "/api/v1/chat/completions");
    names(writes, "text") && (only_words || is_router) && answers_chat
}

/// `ADDRESS/{path}/{model}`, with the slash of the model's name left as it is.
pub(super) fn address_of(path: &str, model: &str) -> Result<Url, String> {
    let mut address = Url::parse(ADDRESS).map_err(|error| error.to_string())?;
    address
        .path_segments_mut()
        .map_err(|()| UNASKABLE.to_owned())?
        .push(path)
        .extend(model.split('/'));
    Ok(address)
}

#[derive(Clone, Copy)]
struct Answer {
    /// `None` when OpenRouter does not know the model, or has not said yet.
    abilities: Option<Abilities>,
    good_until: Instant,
}

static ANSWERS: LazyLock<Mutex<HashMap<String, Answer>>> = LazyLock::new(Mutex::default);

/// What OpenRouter says `model` can do; `None` when it does not know the model or cannot be asked. Asked once an hour.
pub async fn abilities(model: &str) -> Option<Abilities> {
    let model = model.trim();
    let known = ANSWERS
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .get(model)
        .copied();
    if let Some(answer) = known
        && Instant::now() < answer.good_until
    {
        return answer.abilities;
    }
    let (abilities, good_for) = match ask(model).await {
        Ok(abilities) => (abilities, KEPT),
        Err(error) => {
            tracing::warn!(%error, "OpenRouter could not say what a model can do");
            (known.and_then(|answer| answer.abilities), ASKED_AGAIN)
        }
    };
    ANSWERS
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .insert(
            model.to_owned(),
            Answer {
                abilities,
                good_until: Instant::now() + good_for,
            },
        );
    abilities
}

/// Asks about one model. The question is a public one, so the owner's key stays out of it.
async fn ask(model: &str) -> Result<Option<Abilities>, String> {
    let response = reqwest::Client::builder()
        .timeout(PATIENCE)
        .build()
        .map_err(|error| error.to_string())?
        .get(address_of("model", model)?)
        .send()
        .await
        .map_err(|error| error.without_url().to_string())?;
    if response.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let body: Value = response
        .error_for_status()
        .map_err(|error| error.without_url().to_string())?
        .json()
        .await
        .map_err(|error| error.without_url().to_string())?;
    Ok(Some(Abilities::of_entry(&body["data"])))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn entry(takes: &[&str], writes: &[&str], endpoint: &str) -> Value {
        json!({
            "id": "maker/model",
            "architecture": { "input_modalities": takes, "output_modalities": writes, "tokenizer": "Other" },
            "top_provider": { "max_completion_tokens": 65_536 },
            "supported_parameters": ["max_tokens", "reasoning", "tools"],
            "endpoints": [endpoint],
        })
    }

    #[test]
    fn a_model_can_do_what_its_entry_says_and_nothing_an_entry_leaves_out() {
        let told = Abilities::of_entry(&entry(
            &["text", "image", "file"],
            &["text"],
            "/api/v1/chat/completions",
        ));
        assert_eq!(
            told,
            Abilities {
                images: true,
                pdf: true,
                audio: false,
                tools: true,
                thinks: true,
                longest_answer: Some(65_536),
            }
        );
        let silent = Abilities::of_entry(&json!({ "id": "maker/model" }));
        assert!(!silent.images && !silent.tools && silent.longest_answer.is_none());
    }

    #[test]
    fn only_what_answers_a_chat_in_words_is_offered() {
        let chat = "/api/v1/chat/completions";
        assert!(is_for_chat(&entry(&["text"], &["text"], chat)));
        assert!(!is_for_chat(&entry(&["text"], &["text", "image"], chat)));
        assert!(!is_for_chat(&entry(
            &["text"],
            &["text"],
            "/api/v1/batches"
        )));
        let mut router = entry(&["text"], &["text", "image"], chat);
        router["architecture"]["tokenizer"] = json!("Router");
        assert!(is_for_chat(&router));
    }

    #[test]
    fn a_models_name_keeps_its_slash_in_the_address() {
        let address = address_of("model", "maker/model-5:free").expect("an address");
        assert_eq!(
            address.as_str(),
            "https://openrouter.ai/api/v1/model/maker/model-5:free"
        );
    }
}
