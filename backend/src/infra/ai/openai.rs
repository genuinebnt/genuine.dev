//! Thin hand-written OpenAI chat-completions client. Also serves any
//! "openai-compatible" self-hosted model server (Groq, Together.ai, Ollama, …)
//! via a configurable `base_url` — they speak the same wire format, so this is
//! one client pointed somewhere else rather than a fourth implementation.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};

use crate::app::ports::{AiOutcome, AiProvider, AiRequest, Role};
use crate::error::AppError;

const DEFAULT_BASE_URL: &str = "https://api.openai.com";

pub struct OpenAiProvider {
    client: Client,
    api_key: String,
    model: String,
    base_url: String,
}

impl OpenAiProvider {
    pub fn new(api_key: String, model: String, base_url: Option<String>) -> Self {
        Self {
            client: Client::new(),
            api_key,
            model,
            base_url: base_url.unwrap_or_else(|| DEFAULT_BASE_URL.to_owned()),
        }
    }
}

#[derive(Serialize)]
struct WireMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Deserialize)]
struct WireResponse {
    #[serde(default)]
    choices: Vec<WireChoice>,
}

#[derive(Deserialize)]
struct WireChoice {
    message: WireResponseMessage,
}

#[derive(Deserialize)]
struct WireResponseMessage {
    content: Option<String>,
    #[serde(default)]
    tool_calls: Vec<WireToolCall>,
}

#[derive(Deserialize)]
struct WireToolCall {
    id: String,
    function: WireToolCallFunction,
}

#[derive(Deserialize)]
struct WireToolCallFunction {
    name: String,
    /// A JSON object, itself encoded as a string — that's the wire format.
    arguments: String,
}

impl AiProvider for OpenAiProvider {
    async fn complete(&self, req: AiRequest) -> Result<AiOutcome, AppError> {
        let messages: Vec<WireMessage> = req
            .messages
            .iter()
            .map(|m| WireMessage {
                role: role_str(m.role),
                content: &m.content,
            })
            .collect();

        let mut body = json!({
            "model": self.model,
            "max_tokens": req.max_tokens,
            "messages": messages,
        });
        if !req.tools.is_empty() {
            body["tools"] = json!(
                req.tools
                    .iter()
                    .map(|t| json!({
                        "type": "function",
                        "function": {
                            "name": t.name,
                            "description": t.description,
                            "parameters": t.input_schema,
                        },
                    }))
                    .collect::<Vec<_>>()
            );
        }

        let resp = self
            .client
            .post(format!("{}/v1/chat/completions", self.base_url))
            .bearer_auth(&self.api_key)
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Ai(format!("openai request failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(AppError::Ai(format!("openai returned {status}: {text}")));
        }

        let parsed: WireResponse = resp
            .json()
            .await
            .map_err(|e| AppError::Ai(format!("openai response decode failed: {e}")))?;

        let choice = parsed
            .choices
            .into_iter()
            .next()
            .ok_or_else(|| AppError::Ai("openai response had no choices".into()))?;

        if let Some(call) = choice.message.tool_calls.into_iter().next() {
            let input: JsonValue = serde_json::from_str(&call.function.arguments).map_err(|e| {
                AppError::Ai(format!(
                    "openai tool call arguments were not valid JSON: {e}"
                ))
            })?;
            return Ok(AiOutcome::ToolCall {
                name: call.function.name,
                input,
                call_id: call.id,
            });
        }

        choice.message.content.map(AiOutcome::Text).ok_or_else(|| {
            AppError::Ai("openai response had neither content nor a tool call".into())
        })
    }
}

fn role_str(role: Role) -> &'static str {
    match role {
        Role::System => "system",
        Role::User => "user",
        Role::Assistant => "assistant",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_plain_text_choice() {
        let body = r#"{"choices":[{"message":{"content":"hello there"}}]}"#;
        let parsed: WireResponse = serde_json::from_str(body).unwrap();
        assert_eq!(
            parsed.choices[0].message.content.as_deref(),
            Some("hello there")
        );
    }

    #[test]
    fn parses_a_tool_call_choice() {
        let body = r#"{"choices":[{"message":{"content":null,"tool_calls":[
            {"id":"call_1","function":{"name":"search","arguments":"{\"q\":\"rust\"}"}}
        ]}}]}"#;
        let parsed: WireResponse = serde_json::from_str(body).unwrap();
        assert_eq!(
            parsed.choices[0].message.tool_calls[0].function.name,
            "search"
        );
    }
}
