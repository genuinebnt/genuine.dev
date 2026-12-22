//! The harness's conversation as rig sends it, and back.
//!
//! Providers accept only `[A-Za-z0-9_-]` in a tool name, while the harness names tools `<pack>.<tool>`. Names use the
//! lower-case alphabet plus `_` and `.`, so swapping `.` for `-` loses nothing and can be undone exactly.

use std::collections::HashMap;

use agent_core::{
    CallId, ErrorClass, Message, Part, Role, ToolCall, ToolDescriptor, ToolName, Usage,
};
use agent_ports::{ModelError, ModelRequest, ModelResponse};
use rig_core::completion::{
    AssistantContent, AssistantMessage, CachePoint, CompletionRequest, CompletionResponse,
    ToolDefinition,
};
use rig_core::message::{
    self as rig_message, CallId as RigCallId, ToolName as RigToolName, ToolResult,
    ToolResultContent, UserContent,
};

/// How the host prices a model, used only when the provider reports no cost of its own.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Pricing {
    /// Millionths of a dollar per million input tokens.
    pub input_micros_per_million: u64,
    /// Millionths of a dollar per million output tokens.
    pub output_micros_per_million: u64,
}

impl Pricing {
    fn cost_micros(self, input_tokens: u64, output_tokens: u64) -> u64 {
        let input = u128::from(input_tokens) * u128::from(self.input_micros_per_million);
        let output = u128::from(output_tokens) * u128::from(self.output_micros_per_million);
        u64::try_from((input + output) / 1_000_000).unwrap_or(u64::MAX)
    }
}

fn unknown(message: impl Into<String>) -> ModelError {
    ModelError {
        class: ErrorClass::Unknown,
        retry_after_ms: None,
        message: message.into(),
    }
}

/// The name a provider is given for a harness tool.
pub fn wire_tool_name(name: &str) -> String {
    name.replace('.', "-")
}

/// The harness name for a name a provider sent back, or `None` when it is not one the harness could have issued.
pub fn harness_tool_name(wire: &str) -> Option<ToolName> {
    ToolName::new(wire.replace('-', ".")).ok()
}

fn rig_tool_name(name: &str) -> Result<RigToolName, ModelError> {
    RigToolName::new(wire_tool_name(name)).map_err(|error| unknown(error.to_string()))
}

fn definition(descriptor: &ToolDescriptor) -> Result<ToolDefinition, ModelError> {
    Ok(ToolDefinition::new(
        rig_tool_name(descriptor.name.as_str())?,
        descriptor.description.clone(),
        descriptor.input_schema.clone(),
    ))
}

fn text_of(message: &Message) -> String {
    message
        .parts
        .iter()
        .filter_map(|part| match part {
            Part::Text { text, .. } => Some(text.as_str()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// Where a provider that wants cache markers should end a prefix: after the tools, after the system prompt and after the
/// whole conversation, which the run's next step reads back. A request with no tools is a one-shot call that nothing
/// reads back, so it is not worth a cache write.
fn cache_points(tools: usize, turns: usize) -> Vec<CachePoint> {
    if tools == 0 {
        return Vec::new();
    }
    vec![
        CachePoint::Tools,
        CachePoint::System,
        CachePoint::Messages(turns),
    ]
}

/// Builds the one request for this step. The leading system messages become the preamble; the last message is the prompt.
pub fn to_rig_request(
    request: &ModelRequest,
    max_tokens: Option<u64>,
) -> Result<CompletionRequest, ModelError> {
    let mut preamble = Vec::new();
    let mut names: HashMap<&str, &str> = HashMap::new();
    let mut converted: Vec<rig_message::Message> = Vec::new();

    for message in &request.messages {
        match message.role {
            Role::System if converted.is_empty() => preamble.push(text_of(message)),
            // A note added mid-run (a nudge) stays where it is: in the preamble it would change the prompt's first bytes
            // and lose the provider's cache.
            Role::System => converted.push(rig_message::Message::user(text_of(message))),
            Role::User => converted.push(rig_message::Message::user(text_of(message))),
            Role::Assistant => {
                let mut content = Vec::new();
                for part in &message.parts {
                    match part {
                        Part::Text { text, .. } if !text.is_empty() => {
                            content.push(AssistantContent::text(text.clone()));
                        }
                        Part::Text { .. } | Part::ToolResult { .. } => {}
                        Part::ToolCall { call } => {
                            names.insert(call.id.as_str(), call.tool.as_str());
                            content.push(AssistantContent::tool_call(
                                call.id.as_str(),
                                rig_tool_name(call.tool.as_str())?,
                                call.args.clone(),
                            ));
                        }
                    }
                }
                converted.push(rig_message::Message::Assistant(AssistantMessage::new(
                    content,
                )));
            }
            Role::Tool => {
                let mut results = Vec::new();
                for part in &message.parts {
                    if let Part::ToolResult {
                        call,
                        content,
                        is_error,
                        ..
                    } = part
                    {
                        let tool = names.get(call.as_str()).ok_or_else(|| {
                            unknown(format!(
                                "tool result {} has no matching call",
                                call.as_str()
                            ))
                        })?;
                        results.push(ToolResult {
                            call: RigCallId::from_wire(call.as_str()),
                            name: rig_tool_name(tool)?,
                            content: vec![ToolResultContent::text(content.to_string())],
                            is_error: *is_error,
                        });
                    }
                }
                converted.push(rig_message::Message::User {
                    content: results.into_iter().map(UserContent::ToolResult).collect(),
                });
            }
        }
    }

    let turns = converted.len();
    let prompt = converted
        .pop()
        .ok_or_else(|| unknown("a model request needs at least one message"))?;
    let tools = request
        .tools
        .iter()
        .map(definition)
        .collect::<Result<Vec<_>, _>>()?;

    let mut rig = CompletionRequest::new(prompt)
        .messages(converted)
        .tools(tools)
        .max_tokens(max_tokens);
    if !preamble.is_empty() {
        rig = rig.preamble(preamble.join("\n\n"));
    }
    rig.cache_points = cache_points(request.tools.len(), turns);
    Ok(rig)
}

/// Turns what the model answered into the harness's response, pricing it with `pricing` when the provider gave no cost.
pub fn from_rig_response(
    response: &CompletionResponse,
    pricing: Option<Pricing>,
) -> Result<ModelResponse, ModelError> {
    let mut text = String::new();
    let mut calls = Vec::new();
    for block in &response.choice {
        match block {
            AssistantContent::Text(part) => text.push_str(&part.text),
            AssistantContent::ToolCall(call) => {
                let wire_name = call.function.name.as_str();
                let tool = harness_tool_name(wire_name).ok_or_else(|| {
                    unknown(format!("the model called an unknown tool {wire_name}"))
                })?;
                let id = CallId::new(call.id.wire().into_owned())
                    .map_err(|error| unknown(format!("the model sent a bad call id: {error}")))?;
                calls.push(ToolCall {
                    id,
                    tool,
                    args: serde_json::Value::Object(call.function.arguments.clone()),
                });
            }
            _ => {}
        }
    }

    let usage = &response.usage;
    let input_tokens = usage.input_tokens.unwrap_or(0);
    let output_tokens = usage.output_tokens.unwrap_or(0);
    let cost_micros = match (&usage.cost, pricing) {
        (Some(cost), _) => dollars_to_micros(cost.total),
        (None, Some(pricing)) => pricing.cost_micros(input_tokens, output_tokens),
        (None, None) => 0,
    };
    Ok(ModelResponse {
        text,
        calls,
        usage: Usage {
            input_tokens,
            output_tokens,
            cost_micros,
            cache_read_tokens: usage.cached_input_tokens.unwrap_or(0),
            cache_write_tokens: usage.cache_creation_input_tokens.unwrap_or(0),
        },
    })
}

fn dollars_to_micros(dollars: f64) -> u64 {
    if dollars.is_finite() && dollars > 0.0 {
        // Saturating float-to-int cast is the intent: a cost too large for u64 is already past any budget.
        (dollars * 1_000_000.0).round() as u64
    } else {
        0
    }
}
