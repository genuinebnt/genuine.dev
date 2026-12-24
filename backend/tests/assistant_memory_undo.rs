//! Remembering a note is journaled, and Undo forgets it unless the owner edited it since (docs/AGENT-PLAN.md §56).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::undo::{Undo, undo};
use genuine_dev::infra::agent::{journal, memory, memory_pack};
use serde_json::{Value, json};
use uuid::Uuid;

use support::{fresh_database, stores};

/// The memory pack never reaches an admin route; this stands in where the undo asks for one.
struct NoRoutes;

impl AdminDispatch for NoRoutes {
    fn get(&self, _uri: String) -> agent_ports::BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async { Ok((404, Value::Null)) })
    }

    fn write(
        &self,
        _verb: WriteVerb,
        _uri: String,
        _body: Option<Value>,
        _run: String,
    ) -> agent_ports::BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async { Ok((404, Value::Null)) })
    }
}

fn ctx(run: Uuid) -> ToolContext {
    ToolContext::detached(RunId(run), CallId::new("c1").expect("id"), "k".into())
}

async fn kept(pool: &sqlx::PgPool) -> Vec<String> {
    memory::list(&stores(pool), None, false)
        .await
        .expect("list")
        .into_iter()
        .map(|note| note.body)
        .collect()
}

#[tokio::test]
async fn a_remembered_note_is_forgotten_by_undo_and_remembered_again_by_redo() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    let remember = memory_pack::tools(&pool, &stores(&pool))
        .expect("tools")
        .remove(0);
    remember
        .call(ctx(run), json!({ "text": "Prefers short posts" }))
        .await
        .expect("remembered");
    assert_eq!(kept(&pool).await, ["Prefers short posts"]);

    let entries = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(entries.len(), 1, "one note, one row");
    let Undo::Done(redo) = undo(&NoRoutes, &pool, &stores(&pool), &entries[0], None)
        .await
        .expect("undo")
    else {
        panic!("the note is forgotten");
    };
    assert!(kept(&pool).await.is_empty());
    let Undo::Done(_) = undo(&NoRoutes, &pool, &stores(&pool), &redo, None)
        .await
        .expect("redo")
    else {
        panic!("the note is remembered again");
    };
    assert_eq!(kept(&pool).await, ["Prefers short posts"]);
}

#[tokio::test]
async fn a_note_the_owner_edited_since_is_left_alone() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    let remember = memory_pack::tools(&pool, &stores(&pool))
        .expect("tools")
        .remove(0);
    remember
        .call(ctx(run), json!({ "text": "Prefers short posts" }))
        .await
        .expect("remembered");
    let note = memory::list(&stores(&pool), None, false)
        .await
        .expect("list")
        .remove(0);
    memory::update(
        &stores(&pool),
        note.id,
        memory::Patch {
            body: Some("Prefers short posts with code".to_owned()),
            ..memory::Patch::default()
        },
    )
    .await
    .expect("edit")
    .expect("accepted");

    let entries = journal::for_run(&pool, run).await.expect("journal");
    let Undo::Refused(reason) = undo(&NoRoutes, &pool, &stores(&pool), &entries[0], None)
        .await
        .expect("undo")
    else {
        panic!("an edited note is not forgotten");
    };
    assert!(reason.contains("edited"), "{reason}");
    assert_eq!(kept(&pool).await, ["Prefers short posts with code"]);
}

#[tokio::test]
async fn a_note_that_was_already_remembered_writes_no_second_row() {
    let pool = fresh_database().await;
    let remember = memory_pack::tools(&pool, &stores(&pool))
        .expect("tools")
        .remove(0);
    let first = Uuid::now_v7();
    remember
        .call(ctx(first), json!({ "text": "Prefers short posts" }))
        .await
        .expect("remembered");
    let second = Uuid::now_v7();
    remember
        .call(ctx(second), json!({ "text": "prefers  short posts" }))
        .await
        .expect("again");
    assert!(
        journal::for_run(&pool, second)
            .await
            .expect("journal")
            .is_empty()
    );
}
