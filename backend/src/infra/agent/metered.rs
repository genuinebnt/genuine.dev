//! An agent's model with every request it sends written into the AI usage log as it happens, so the cap sees a run's spend
//! while the run is going. It stands right in front of the provider: a step the router sends to a second model, or asks
//! again, is two requests, and is written down as two.

use std::time::Duration;

use agent_core::{ErrorClass, Message, Part, Role};
use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};

use crate::app::ports::AiUsage;
use crate::infra::ai_usage::{Call, Held, Outcome, outcome_of_limit};

pub struct Metered<M> {
    pub inner: M,
    pub call: Call,
    pub provider: &'static str,
    pub model: String,
    /// The most tokens the model may write in one step: an answer that long was cut off.
    pub longest_answer: u64,
}

impl<M: ModelPort> ModelPort for Metered<M> {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            let sent = self
                .call
                .sent(self.provider, &self.model)
                .holding(held(&request));
            match self.inner.complete(request, sink).await {
                Ok(response) => {
                    let usage = AiUsage {
                        input_tokens: response.usage.input_tokens,
                        output_tokens: response.usage.output_tokens,
                        // Millionths of a dollar fit a float exactly far beyond any real cost.
                        cost_usd: Some(response.usage.cost_micros as f64 / 1_000_000.0),
                        cache_read_tokens: response.usage.cache_read_tokens,
                        cache_write_tokens: response.usage.cache_write_tokens,
                    };
                    let outcome = if response.usage.output_tokens >= self.longest_answer {
                        Outcome::CutOff
                    } else {
                        Outcome::Ok
                    };
                    let asked_for: Vec<String> = response
                        .calls
                        .iter()
                        .map(|call| call.tool.as_str().to_owned())
                        .collect();
                    sent.ended(outcome, &usage, &asked_for).await;
                    Ok(response)
                }
                Err(error) => {
                    sent.refused(outcome_of(&error), &error.message).await;
                    Err(error)
                }
            }
        })
    }
}

fn outcome_of(error: &ModelError) -> Outcome {
    match error.class {
        ErrorClass::RateLimited => outcome_of_limit(
            error.retry_after_ms.map(Duration::from_millis),
            &error.message,
        ),
        ErrorClass::Timeout => Outcome::NoAnswer,
        _ => Outcome::Failed,
    }
}

/// How the request divides into what the owner can do something about.
fn held(request: &ModelRequest) -> Held {
    let mut held = Held {
        tools: request
            .tools
            .iter()
            .map(|tool| serde_json::to_string(tool).map_or(0, |json| json.len()))
            .sum(),
        ..Held::default()
    };
    let question = request
        .messages
        .iter()
        .rposition(|message| message.role == Role::User);
    for (at, message) in request.messages.iter().enumerate() {
        let length = length(message);
        match message.role {
            Role::System => held.instructions += length,
            Role::Tool => held.read += length,
            Role::User if Some(at) == question => held.question += length,
            Role::User | Role::Assistant => held.earlier += length,
        }
    }
    held
}

fn length(message: &Message) -> usize {
    message
        .parts
        .iter()
        .map(|part| match part {
            Part::Text { text, .. } => text.len(),
            Part::ToolCall { call } => call.args.to_string().len(),
            Part::ToolResult { content, .. } => content.to_string().len(),
            // Its bytes are the provider's to count; here it is only pointed at.
            Part::File { .. } => 0,
        })
        .sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(role: Role, text: &str) -> Message {
        Message {
            role,
            parts: vec![Part::Text {
                text: text.to_owned(),
                provenance: None,
            }],
        }
    }

    #[test]
    fn the_last_question_is_told_apart_from_the_conversation_before_it() {
        let request = ModelRequest {
            step: 1,
            messages: vec![
                said(Role::System, "rules!"),
                said(Role::User, "first"),
                said(Role::Assistant, "answer"),
                said(Role::User, "now"),
                said(Role::Tool, "page"),
            ],
            tools: Vec::new(),
        };

        assert_eq!(
            held(&request),
            Held {
                tools: 0,
                instructions: 6,
                earlier: 11,
                read: 4,
                question: 3,
            }
        );
    }
}
