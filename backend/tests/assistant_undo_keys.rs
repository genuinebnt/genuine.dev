//! Undo with an idempotency key (docs/AGENT-PLAN.md §56, §22) against a real Postgres: pressing again with the same key gets
//! the first press's row back and the change is not taken back twice, a key never serves another change, and an Undo that
//! stopped between putting the words back and writing the journal finishes when it is asked again.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use std::sync::{Arc, Mutex};

use agent_core::{CallId, RunId};
use agent_ports::{BoxFuture, ToolContext};
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::docs_pack;
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::agent::undo::{Undo, undo};
use serde_json::{Value, json};
use uuid::Uuid;

use support::{fresh_database, stores};

/// One draft held in memory, counting how many saves reached it.
struct Draft {
    body: Mutex<String>,
    saves: Mutex<u32>,
    pool: sqlx::PgPool,
}

impl Draft {
    fn new(pool: &sqlx::PgPool, body: &str) -> Arc<Self> {
        Arc::new(Self {
            body: Mutex::new(body.to_owned()),
            saves: Mutex::new(0),
            pool: pool.clone(),
        })
    }

    fn text(&self) -> String {
        self.body.lock().expect("lock").clone()
    }
}

impl AdminDispatch for Draft {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        let body = self.text();
        Box::pin(async move {
            Ok((
                200,
                json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": "draft",
                    "scheduled_at": null, "body_markdown": body, "cover_image": null, "series": null, "metadata": {} }),
            ))
        })
    }

    fn write(
        &self,
        _verb: WriteVerb,
        _uri: String,
        request: Option<Value>,
        run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            let (status, answer) = match &request {
                Some(request) => support::save_note(&self.pool, &run, request).await,
                None => (200, json!({})),
            };
            if status != 200 {
                // The note could not be written, so the save was not made.
                return Ok((status, answer));
            }
            if let Some(body) = request
                .as_ref()
                .and_then(|request| request.get("body"))
                .and_then(Value::as_str)
            {
                *self.body.lock().expect("lock") = body.to_owned();
                *self.saves.lock().expect("lock") += 1;
            }
            Ok((200, answer))
        })
    }
}

async fn changed_draft() -> (Arc<Draft>, sqlx::PgPool, Uuid) {
    let pool = fresh_database().await;
    let draft = Draft::new(&pool, "The log protects commits.");
    let run = Uuid::now_v7();
    let tools = docs_pack::tools(draft.clone()).expect("tools");
    tools[0]
        .call(
            ToolContext::detached(RunId(run), CallId::new("c1").expect("id"), "k".into()),
            json!({ "slug": "wal", "quote": "protects commits", "replacement": "keeps commits safe" }),
        )
        .await
        .expect("the change is made");
    *draft.saves.lock().expect("lock") = 0;
    (draft, pool, run)
}

#[tokio::test]
async fn pressing_again_with_the_same_key_returns_the_first_row_and_takes_nothing_back_twice() {
    let (draft, pool, run) = changed_draft().await;
    let entries = journal::for_run(&pool, run).await.expect("journal");

    let Undo::Done(first) = undo(&*draft, &pool, &stores(&pool), &entries[0], Some("press-1"))
        .await
        .expect("undo")
    else {
        panic!("the first press takes the change back");
    };
    let saves_after_first = *draft.saves.lock().expect("lock");

    // The answer was lost, so the page presses again: the stored row of the first press is the answer.
    let Undo::Done(again) = undo(&*draft, &pool, &stores(&pool), &entries[0], Some("press-1"))
        .await
        .expect("retry")
    else {
        panic!("the retry gets the first press's row");
    };
    assert_eq!(again.id, first.id);
    assert_eq!(
        *draft.saves.lock().expect("lock"),
        saves_after_first,
        "nothing was saved a second time"
    );
    assert_eq!(
        journal::for_run(&pool, run).await.expect("journal").len(),
        2,
        "one change and one undo, not two undos"
    );

    // The same press without a key is what it always was: the change is already taken back.
    assert!(matches!(
        undo(&*draft, &pool, &stores(&pool), &entries[0], None)
            .await
            .expect("again"),
        Undo::AlreadyUndone
    ));
}

#[tokio::test]
async fn a_key_used_for_one_change_never_serves_another() {
    let (draft, pool, run) = changed_draft().await;
    let entries = journal::for_run(&pool, run).await.expect("journal");
    let Undo::Done(inverse) = undo(&*draft, &pool, &stores(&pool), &entries[0], Some("press-1"))
        .await
        .expect("undo")
    else {
        panic!("taken back");
    };

    // The redo is a different change, so it may not borrow the first press's key.
    let Undo::Refused(reason) = undo(&*draft, &pool, &stores(&pool), &inverse, Some("press-1"))
        .await
        .expect("redo")
    else {
        panic!("a reused key is refused");
    };
    assert!(reason.contains("another change"), "{reason}");
    assert_eq!(
        draft.text(),
        "The log protects commits.",
        "nothing was done"
    );

    let Undo::Done(_) = undo(&*draft, &pool, &stores(&pool), &inverse, Some("press-2"))
        .await
        .expect("redo")
    else {
        panic!("a new key redoes it");
    };
    assert_eq!(draft.text(), "The log keeps commits safe.");
}

#[tokio::test]
async fn an_undo_that_stopped_before_the_journal_was_written_finishes_when_asked_again() {
    let (draft, pool, run) = changed_draft().await;
    let entries = journal::for_run(&pool, run).await.expect("journal");

    // The words went back, then the server stopped before the row was marked: the draft is as the undo leaves it, the row is
    // still "applied".
    *draft.body.lock().expect("lock") = "The log protects commits.".to_owned();
    assert_eq!(entries[0].state, "applied");

    let Undo::Done(inverse) = undo(&*draft, &pool, &stores(&pool), &entries[0], Some("press-1"))
        .await
        .expect("asked again")
    else {
        panic!("the retry finishes the undo");
    };
    assert_eq!(draft.text(), "The log protects commits.");
    assert_eq!(inverse.parent_id, Some(entries[0].id));
    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0].state, "undone");
}
