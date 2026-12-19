//! The assistant's action journal (docs/AGENT-PLAN.md §56) against a real Postgres: a change is written down, Undo swaps
//! the words back, Redo takes the undo back, a passage the owner edited since is never overwritten, and a second Undo of
//! the same change does nothing.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use std::sync::{Arc, Mutex};

use agent_core::{CallId, RunId};
use agent_ports::{BoxFuture, ToolContext};
use genuine_dev::infra::agent::admin_pack::AdminDispatch;
use genuine_dev::infra::agent::docs_pack::{self, Undo};
use genuine_dev::infra::agent::journal;
use serde_json::{Value, json};
use uuid::Uuid;

use support::fresh_database;

/// One draft held in memory; a save replaces its text the way the save route would.
struct Draft {
    body: Mutex<String>,
}

impl AdminDispatch for Draft {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        let body = self.body.lock().expect("lock").clone();
        Box::pin(async move {
            Ok((
                200,
                json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": "draft",
                    "scheduled_at": null, "body_markdown": body, "cover_image": null, "series": null, "metadata": {} }),
            ))
        })
    }

    fn post(
        &self,
        _uri: String,
        request: Value,
        _run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        if let Some(body) = request.get("body").and_then(Value::as_str) {
            *self.body.lock().expect("lock") = body.to_owned();
        }
        Box::pin(async { Ok((200, json!({}))) })
    }
}

fn text(draft: &Draft) -> String {
    draft.body.lock().expect("lock").clone()
}

fn edit(draft: &Draft, body: &str) {
    *draft.body.lock().expect("lock") = body.to_owned();
}

#[tokio::test]
async fn undo_swaps_the_words_back_redo_puts_them_in_again_and_a_later_edit_is_never_overwritten() {
    let (pool, _keep) = fresh_database().await;
    let draft = Arc::new(Draft {
        body: Mutex::new("The log protects commits. Then it flushes.".to_owned()),
    });
    let run = Uuid::now_v7();

    let tools = docs_pack::tools(draft.clone(), pool.clone()).expect("tools");
    tools[0]
        .call(
            ToolContext {
                run: RunId(run),
                call: CallId::new("c1").expect("id"),
                idempotency_key: "k".into(),
            },
            json!({ "slug": "wal", "quote": "protects commits", "replacement": "keeps commits safe" }),
        )
        .await
        .expect("the change is made");
    assert_eq!(text(&draft), "The log keeps commits safe. Then it flushes.");

    let entries = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(entries.len(), 1, "one change, one row");
    assert_eq!(entries[0].state, "applied");

    // Undo: the words are back, the change is marked undone and its inverse is recorded.
    let Undo::Done(inverse) = docs_pack::undo(&*draft, &pool, &entries[0])
        .await
        .expect("undo")
    else {
        panic!("the undo should have been made");
    };
    assert_eq!(text(&draft), "The log protects commits. Then it flushes.");
    assert_eq!(inverse.parent_id, Some(entries[0].id));
    assert_eq!(inverse.state, "applied");
    let again = journal::get(&pool, entries[0].id)
        .await
        .expect("get")
        .expect("row");
    assert_eq!(again.state, "undone");

    // A second Undo of the same row, say from another tab, does nothing.
    assert!(matches!(
        docs_pack::undo(&*draft, &pool, &again).await.expect("undo"),
        Undo::AlreadyUndone
    ));
    assert_eq!(
        journal::for_run(&pool, run).await.expect("journal").len(),
        2
    );

    // Redo is an undo of the undo.
    let Undo::Done(redone) = docs_pack::undo(&*draft, &pool, &inverse)
        .await
        .expect("redo")
    else {
        panic!("the redo should have been made");
    };
    assert_eq!(text(&draft), "The log keeps commits safe. Then it flushes.");
    assert_eq!(redone.parent_id, Some(inverse.id));

    // The owner then edits the passage by hand: Undo refuses and the owner's text stays.
    edit(
        &draft,
        "The log keeps commits really safe. Then it flushes.",
    );
    let Undo::Refused(reason) = docs_pack::undo(&*draft, &pool, &redone)
        .await
        .expect("undo")
    else {
        panic!("an edited passage must not be overwritten");
    };
    assert!(reason.contains("Nothing was changed"), "{reason}");
    assert_eq!(
        text(&draft),
        "The log keeps commits really safe. Then it flushes."
    );
    let still = journal::get(&pool, redone.id)
        .await
        .expect("get")
        .expect("row");
    assert_eq!(
        still.state, "applied",
        "a refused undo leaves the row as it was"
    );
}

#[tokio::test]
async fn a_change_that_removed_words_cannot_be_undone_and_says_where_to_look() {
    let (pool, _keep) = fresh_database().await;
    let draft = Arc::new(Draft {
        body: Mutex::new("Keep this. Drop this.".to_owned()),
    });
    let run = Uuid::now_v7();
    let tools = docs_pack::tools(draft.clone(), pool.clone()).expect("tools");
    tools[0]
        .call(
            ToolContext {
                run: RunId(run),
                call: CallId::new("c1").expect("id"),
                idempotency_key: "k".into(),
            },
            json!({ "slug": "wal", "quote": " Drop this.", "replacement": "" }),
        )
        .await
        .expect("the change is made");
    let entries = journal::for_run(&pool, run).await.expect("journal");
    let Undo::Refused(reason) = docs_pack::undo(&*draft, &pool, &entries[0])
        .await
        .expect("undo")
    else {
        panic!("a deletion has nowhere to put the words back");
    };
    assert!(reason.contains("revision history"), "{reason}");
    assert_eq!(text(&draft), "Keep this.");
}
