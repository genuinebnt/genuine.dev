//! The models a provider says it offers, so the owner picks one instead of typing its name (docs/AGENT-PLAN.md §69).
//!
//! Each provider has its own list endpoint and its own shape; the parsing is kept apart from the request so it can be tested
//! with a sample answer. The key is the owner's, sent to the provider the owner chose, and is not kept.

use std::time::Duration;

use serde_json::Value;

use crate::domain::AiProviderKind;

/// The most models returned; a provider with more is cut, because a picker with hundreds of rows helps nobody.
const MOST_MODELS: usize = 200;

/// How long the provider has to answer.
const PATIENCE: Duration = Duration::from_secs(10);

/// The model names `provider` offers for `key`, best known first, or a sentence saying why they could not be had.
pub async fn available(
    provider: AiProviderKind,
    base_url: Option<&str>,
    key: &str,
) -> Result<Vec<String>, String> {
    let client = reqwest::Client::builder()
        .timeout(PATIENCE)
        .build()
        .map_err(|error| error.to_string())?;
    let request = match provider {
        AiProviderKind::Anthropic => client
            .get("https://api.anthropic.com/v1/models?limit=100")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01"),
        AiProviderKind::OpenAi => client
            .get("https://api.openai.com/v1/models")
            .bearer_auth(key),
        AiProviderKind::Gemini => client
            .get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100")
            .header("x-goog-api-key", key),
        AiProviderKind::OpenAiCompatible => {
            let base = base_url
                .map(str::trim)
                .filter(|base| !base.is_empty())
                .ok_or("this provider needs its base URL first")?;
            crate::domain::validate_base_url(base).map_err(|error| error.to_string())?;
            client
                .get(format!("{}/models", base.trim_end_matches('/')))
                .bearer_auth(key)
        }
    };
    let response = request
        .send()
        .await
        .map_err(|error| format!("the provider could not be reached: {error}"))?;
    let status = response.status();
    if !status.is_success() {
        return Err(match status.as_u16() {
            401 | 403 => "the provider refused the key".to_owned(),
            code => format!("the provider answered {code}"),
        });
    }
    let body: Value = response
        .json()
        .await
        .map_err(|_| "the provider's list could not be read".to_owned())?;
    Ok(names_in(provider, &body))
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
    names.truncate(MOST_MODELS);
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
    fn an_answer_in_another_shape_is_an_empty_list_not_a_crash() {
        assert!(names_in(AiProviderKind::Anthropic, &json!({ "oops": 1 })).is_empty());
    }
}
