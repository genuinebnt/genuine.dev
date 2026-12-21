//! A result too big for a tool's cap becomes an artifact with a preview, and reads back a piece at a time.

#![allow(clippy::expect_used)]

use std::sync::Arc;

use agent_core::{CallId, RunId, ToolErrorClass};
use agent_ports::{ArtifactStore, Tool, ToolContext, ToolOutput};
use agent_runtime::offload::{ReadArtifact, offloading};
use agent_testkit::{FnTool, InMemoryArtifacts, descriptor};
use serde_json::{Value, json};
use uuid::Uuid;

fn context(run: u128) -> ToolContext {
    ToolContext::detached(
        RunId(Uuid::from_u128(run)),
        CallId::new("c1").expect("id"),
        String::new(),
    )
}

/// A tool of `cap` bytes that answers `text`.
fn tool_answering(text: String, cap: u32) -> Arc<dyn Tool> {
    let mut descriptor = descriptor(
        "notes.long",
        agent_core::EffectClass::Read,
        agent_core::Site::Server,
    );
    descriptor.output_cap_bytes = cap;
    Arc::new(FnTool::new(descriptor, move |_| {
        Ok(ToolOutput::content(Value::String(text.clone())))
    }))
}

fn long_text() -> String {
    (1..=2_000)
        .map(|line| format!("line {line}: the quick brown fox"))
        .collect::<Vec<_>>()
        .join("\n")
}

fn store() -> Arc<dyn ArtifactStore> {
    Arc::new(InMemoryArtifacts::default())
}

async fn stub_of(store: &Arc<dyn ArtifactStore>, text: String, cap: u32) -> Value {
    let tools = offloading(vec![tool_answering(text, cap)], store);
    tools[0]
        .call(context(1), json!({}))
        .await
        .expect("stored")
        .content
}

#[tokio::test]
async fn an_oversize_result_becomes_a_handle_and_a_preview_that_fits_the_cap() {
    let stub = stub_of(&store(), long_text(), 2_048).await;
    assert!(
        stub["artifact"]
            .as_str()
            .is_some_and(|handle| handle.starts_with("art_"))
    );
    assert!(
        stub["preview_head"]
            .as_str()
            .is_some_and(|head| head.starts_with("line 1:"))
    );
    assert!(
        stub["preview_tail"]
            .as_str()
            .is_some_and(|tail| tail.ends_with("quick brown fox"))
    );
    assert!(
        stub.to_string().len() <= 2_048,
        "the stub is {} bytes",
        stub.to_string().len()
    );
}

#[tokio::test]
async fn a_result_within_the_cap_is_left_alone() {
    let store = store();
    let tools = offloading(vec![tool_answering("short".into(), 2_048)], &store);
    let answer = tools[0].call(context(1), json!({})).await.expect("answers");
    assert_eq!(answer.content, json!("short"));
}

#[tokio::test]
async fn a_cap_too_small_for_a_preview_hands_the_result_on_for_the_runtime_to_refuse() {
    let store = store();
    let tools = offloading(vec![tool_answering(long_text(), 64)], &store);
    let answer = tools[0]
        .call(context(1), json!({}))
        .await
        .expect("passed on");
    assert!(answer.content.as_str().is_some_and(|text| text.len() > 64));
}

#[tokio::test]
async fn the_reader_gives_pieces_in_order_until_the_end() {
    let store = store();
    let stub = stub_of(&store, long_text(), 2_048).await;
    let handle = stub["artifact"].as_str().expect("handle").to_owned();
    let reader = ReadArtifact::new(store.clone()).expect("reader");

    let mut read = String::new();
    let mut offset = 0_u64;
    loop {
        let piece = reader
            .call(
                context(1),
                json!({ "handle": handle, "offset": offset, "length": 6000 }),
            )
            .await
            .expect("reads")
            .content;
        read.push_str(piece["text"].as_str().expect("text"));
        match piece["next_offset"].as_u64() {
            Some(next) => offset = next,
            None => break,
        }
    }
    assert_eq!(read, long_text());
}

#[tokio::test]
async fn a_query_lists_matching_lines_with_their_numbers() {
    let store = store();
    let stub = stub_of(&store, long_text(), 2_048).await;
    let handle = stub["artifact"].as_str().expect("handle");
    let reader = ReadArtifact::new(store.clone()).expect("reader");
    let found = reader
        .call(
            context(1),
            json!({ "handle": handle, "query": "LINE 1999:" }),
        )
        .await
        .expect("reads")
        .content;
    assert_eq!(
        found["matches"],
        json!([{ "line": 1999, "text": "line 1999: the quick brown fox" }])
    );
}

#[tokio::test]
async fn another_runs_handle_finds_nothing() {
    let store = store();
    let stub = stub_of(&store, long_text(), 2_048).await;
    let handle = stub["artifact"].as_str().expect("handle");
    let reader = ReadArtifact::new(store.clone()).expect("reader");
    let Err(error) = reader.call(context(2), json!({ "handle": handle })).await else {
        panic!("another run's handle must be refused");
    };
    assert_eq!(error.class, ToolErrorClass::InvalidInput);
}

#[tokio::test]
async fn text_with_multibyte_characters_is_cut_on_character_boundaries() {
    let store = store();
    let stub = stub_of(&store, "é".repeat(5_000), 2_048).await;
    let handle = stub["artifact"].as_str().expect("handle");
    let reader = ReadArtifact::new(store.clone()).expect("reader");
    let piece = reader
        .call(
            context(1),
            json!({ "handle": handle, "offset": 4_990, "length": 100 }),
        )
        .await
        .expect("reads")
        .content;
    assert_eq!(piece["text"], json!("é".repeat(10)));
    assert_eq!(piece["next_offset"], Value::Null);
}
