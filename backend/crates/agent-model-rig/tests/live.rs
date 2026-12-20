//! Calls a real Gemini model. Ignored by default: it needs `GEMINI_API_KEY` in the environment and spends a few cents.
//!
//! `GEMINI_API_KEY=... cargo test -p agent-model-rig --test live -- --ignored --nocapture`
#![allow(clippy::expect_used)]

use agent_core::{EffectClass, Idempotency, Message, Role, Site, ToolDescriptor, ToolName};
use agent_model_rig::RigModel;
use agent_ports::{ModelPort, ModelRequest};
use agent_testkit::RecordingSink;
use rig_core::providers::gemini::GeminiConfig;
use serde_json::json;

/// Override with `GEMINI_MODEL`; Google retires model names, so a 404 here usually means this one.
const DEFAULT_MODEL: &str = "gemini-3.5-flash-lite";

fn model() -> RigModel {
    let config = GeminiConfig::from_env().expect("GEMINI_API_KEY is set");
    let name = std::env::var("GEMINI_MODEL").unwrap_or_else(|_| DEFAULT_MODEL.to_owned());
    RigModel::new(config.client().completion(name).into()).with_max_tokens(512)
}

fn list_recent() -> ToolDescriptor {
    ToolDescriptor {
        name: ToolName::new("site.list_recent").expect("a name"),
        description: "Lists published posts, newest first.".into(),
        input_schema: json!({
            "type": "object",
            "properties": { "limit": { "type": "integer" } }
        }),
        effect: EffectClass::Read,
        site: Site::Server,
        timeout_ms: 1_000,
        output_cap_bytes: 1_000,
        idempotency: Idempotency::Natural,
        requires_owner: false,
        owner_when_tainted: false,
    }
}

#[tokio::test]
#[ignore = "calls a real provider"]
async fn a_plain_question_streams_text_and_reports_usage() {
    let mut sink = RecordingSink::default();
    let response = model()
        .complete(
            ModelRequest {
                step: 1,
                messages: vec![
                    Message::text(Role::System, "Answer in one short sentence."),
                    Message::text(Role::User, "What is the capital of France?"),
                ],
                tools: vec![],
            },
            &mut sink,
        )
        .await
        .expect("the provider answers");
    println!("answer: {}", response.text);
    assert!(response.text.contains("Paris"));
    assert_eq!(
        sink.text, response.text,
        "the streamed text is the whole answer"
    );
    assert!(response.usage.input_tokens > 0 && response.usage.output_tokens > 0);
}

#[tokio::test]
#[ignore = "calls a real provider"]
async fn the_model_calls_a_tool_by_its_harness_name() {
    let response = model()
        .complete(
            ModelRequest {
                step: 1,
                messages: vec![
                    Message::text(
                        Role::System,
                        "Use the tools you are given instead of guessing.",
                    ),
                    Message::text(Role::User, "What are my three most recent posts?"),
                ],
                tools: vec![list_recent()],
            },
            &mut agent_ports::NullSink,
        )
        .await
        .expect("the provider answers");
    println!("calls: {:?}", response.calls);
    let call = response.calls.first().expect("the model asked for a tool");
    assert_eq!(call.tool.as_str(), "site.list_recent");
}
