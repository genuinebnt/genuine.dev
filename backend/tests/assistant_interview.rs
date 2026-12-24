//! A chat interview (docs/AGENT-PLAN.md §68.1 N1) against the real conversation tables: `interview.write_section` takes
//! its sources from the owner's own messages of that conversation and no other.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use genuine_dev::infra::agent::{interview_pack, threads};
use serde_json::{Value, json};
use uuid::Uuid;

use support::{fresh_database, stores};

#[tokio::test]
async fn a_section_is_written_from_what_the_owner_said_in_this_conversation_only() {
    let pool = fresh_database().await;
    let (thread, other) = (
        threads::create(&stores(&pool), "the leak")
            .await
            .expect("thread"),
        threads::create(&stores(&pool), "another")
            .await
            .expect("thread"),
    );
    let run = Uuid::now_v7();
    threads::begin_turn(
        &stores(&pool),
        other,
        Uuid::now_v7(),
        "The database fell over.",
    )
    .await
    .expect("turn");
    threads::begin_turn(
        &stores(&pool),
        thread,
        Uuid::now_v7(),
        "Interview me about the leak.",
    )
    .await
    .expect("turn");
    threads::begin_turn(
        &stores(&pool),
        thread,
        run,
        "One thread never unpinned its epoch.",
    )
    .await
    .expect("turn");

    let tools = interview_pack::tools(&stores(&pool)).expect("tools");
    let context = ToolContext::detached(
        RunId(run),
        CallId::new("now").expect("call id"),
        "key".to_owned(),
    );
    let out: Value = tools[0]
        .call(
            context,
            json!({ "title": "Cause", "blocks": [
                { "sentence": "One thread never unpinned its epoch.", "sources": ["a2"] },
                { "sentence": "The database fell over.", "sources": ["a3"] }
            ]}),
        )
        .await
        .expect("a section")
        .content;

    let markdown = out["markdown"].as_str().expect("markdown");
    assert!(markdown.contains("One thread never unpinned its epoch."));
    assert!(!markdown.contains("database"), "{markdown}");
    assert_eq!(out["held_back"][0]["why"], "no source in your material");
}
