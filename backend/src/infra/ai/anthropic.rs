//! Thin hand-written Anthropic Messages API client — not an SDK crate (see
//! `docs/ARCHITECTURE.md` decision log): the unofficial Rust SDKs on crates.io
//! sit at v0.0.x/v0.1.x, and the wire format is simple enough that a small
//! hand-written client is less code than adapting a third-party SDK's own
//! abstractions onto `AiProvider`.

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};

use crate::app::ports::{AiOutcome, AiProvider, AiRequest, Role};
use crate::error::AppError;

const API_VERSION: &str = "2023-06-01";
const DEFAULT_BASE_URL: &str = "https://api.anthropic.com";

pub struct AnthropicProvider {
    client: Client,
    api_key: String,
    model: String,
    base_url: String,
}

impl AnthropicProvider {
    pub fn new(api_key: String, model: String) -> Self {
        Self {
            client: Client::new(),
            api_key,
            model,
            base_url: DEFAULT_BASE_URL.to_owned(),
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
    content: Vec<WireContentBlock>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum WireContentBlock {
    Text {
        text: String,
    },
    ToolUse {
        id: String,
        name: String,
        input: JsonValue,
    },
    #[serde(other)]
    Other,
}

impl AiProvider for AnthropicProvider {
    async fn complete(&self, req: AiRequest) -> Result<AiOutcome, AppError> {
        // Anthropic takes the system prompt as a top-level field, not a message role.
        let system: String = req
            .messages
            .iter()
            .filter(|m| m.role == Role::System)
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n\n");
        let messages: Vec<WireMessage> = req
            .messages
            .iter()
            .filter(|m| m.role != Role::System)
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
        if !system.is_empty() {
            body["system"] = json!(system);
        }
        if !req.tools.is_empty() {
            body["tools"] = json!(
                req.tools
                    .iter()
                    .map(|t| json!({
                        "name": t.name,
                        "description": t.description,
                        "input_schema": t.input_schema,
                    }))
                    .collect::<Vec<_>>()
            );
        }

        let resp = self
            .client
            .post(format!("{}/v1/messages", self.base_url))
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", API_VERSION)
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Ai(format!("anthropic request failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(AppError::Ai(format!("anthropic returned {status}: {text}")));
        }

        let parsed: WireResponse = resp
            .json()
            .await
            .map_err(|e| AppError::Ai(format!("anthropic response decode failed: {e}")))?;

        for block in parsed.content {
            match block {
                WireContentBlock::Text { text } => return Ok(AiOutcome::Text(text)),
                WireContentBlock::ToolUse { id, name, input } => {
                    return Ok(AiOutcome::ToolCall {
                        name,
                        input,
                        call_id: id,
                    });
                }
                WireContentBlock::Other => continue,
            }
        }
        Err(AppError::Ai(
            "anthropic response had no text or tool_use content".into(),
        ))
    }
}

fn role_str(role: Role) -> &'static str {
    match role {
        Role::User => "user",
        Role::Assistant => "assistant",
        Role::System => unreachable!("system messages are filtered into the top-level field above"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_text_content_block() {
        let body = r#"{"content":[{"type":"text","text":"hello there"}]}"#;
        let parsed: WireResponse = serde_json::from_str(body).unwrap();
        assert!(
            matches!(&parsed.content[0], WireContentBlock::Text { text } if text == "hello there")
        );
    }

    #[test]
    fn parses_a_tool_use_content_block() {
        let body = r#"{"content":[{"type":"tool_use","id":"call_1","name":"search","input":{"q":"rust"}}]}"#;
        let parsed: WireResponse = serde_json::from_str(body).unwrap();
        assert!(
            matches!(&parsed.content[0], WireContentBlock::ToolUse { name, .. } if name == "search")
        );
    }

    #[test]
    fn ignores_unrecognized_block_types_instead_of_failing_to_parse() {
        let body = r#"{"content":[{"type":"thinking","thinking":"..."}]}"#;
        let parsed: WireResponse = serde_json::from_str(body).unwrap();
        assert!(matches!(&parsed.content[0], WireContentBlock::Other));
    }
}
