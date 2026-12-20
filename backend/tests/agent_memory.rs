//! The assistant's memory against a real Postgres (migration 0083).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use genuine_dev::infra::agent::memory::{self, Kept, Patch, Refused};
use genuine_dev::infra::agent::memory_pack;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn keep(pool: &PgPool, body: &str) -> Uuid {
    match memory::keep(pool, body, false, None)
        .await
        .expect("db")
        .expect("accepted")
    {
        Kept::New(id) | Kept::Already(id) => id,
    }
}

fn bodies(memories: &[memory::Memory]) -> Vec<&str> {
    memories.iter().map(|m| m.body.as_str()).collect()
}

#[tokio::test]
async fn the_same_words_are_not_kept_twice_and_a_bad_memory_is_refused() {
    let (pool, _keep) = fresh_database().await;
    let first = keep(&pool, "Prefers short posts").await;

    let again = memory::keep(&pool, "  prefers   SHORT posts ", false, None)
        .await
        .expect("db")
        .expect("accepted");

    assert_eq!(again, Kept::Already(first));
    assert_eq!(
        memory::keep(&pool, "   ", false, None).await.expect("db"),
        Err(Refused::Empty)
    );
    assert_eq!(
        memory::list(&pool, None, false).await.expect("list").len(),
        1
    );
}

#[tokio::test]
async fn a_rejected_or_trashed_memory_is_never_recalled() {
    let (pool, _keep) = fresh_database().await;
    let kept = keep(&pool, "Keeps tags lowercase").await;
    let rejected = keep(&pool, "Rejected note about tags").await;
    let trashed = keep(&pool, "Trashed note about tags").await;
    sqlx::query("update agent_memories set state = 'rejected' where id = $1")
        .bind(rejected)
        .execute(&pool)
        .await
        .expect("reject");
    memory::update(
        &pool,
        trashed,
        Patch {
            trashed: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("ok");

    let recalled = memory::recall(&pool, "how do I write tags", &[])
        .await
        .expect("recall");

    assert_eq!(
        recalled.iter().map(|m| m.id).collect::<Vec<_>>(),
        vec![kept]
    );
}

#[tokio::test]
async fn scope_never_leaks_between_documents() {
    let (pool, _keep) = fresh_database().await;
    keep(&pool, "A global preference").await;
    for (slug, body) in [("post-a", "Only for post A"), ("post-b", "Only for post B")] {
        sqlx::query("insert into agent_memories (id, body, scope, scope_ref) values ($1, $2, 'document', $3)")
            .bind(Uuid::now_v7())
            .bind(body)
            .bind(slug)
            .execute(&pool)
            .await
            .expect("insert");
    }

    let nothing_open = memory::recall(&pool, "anything", &[])
        .await
        .expect("recall");
    let in_a = memory::recall(&pool, "anything", &[("document", "post-a")])
        .await
        .expect("recall");

    assert_eq!(bodies(&nothing_open), ["A global preference"]);
    let mut seen = bodies(&in_a);
    seen.sort_unstable();
    assert_eq!(seen, ["A global preference", "Only for post A"]);
}

#[tokio::test]
async fn with_many_memories_recall_brings_the_always_on_ones_and_the_matching_ones_only() {
    let (pool, _keep) = fresh_database().await;
    memory::keep(&pool, "Always answer in British English", true, None)
        .await
        .expect("db")
        .expect("ok");
    for body in [
        "Likes diagrams for concurrency posts",
        "Newsletter goes out on Mondays",
        "Cover images use the teal palette",
        "Series parts end with a recap",
        "Avoid the word leverage",
        "Prefers short posts",
    ] {
        keep(&pool, body).await;
    }

    let recalled = memory::recall(&pool, "Add a diagram to my concurrency post", &[])
        .await
        .expect("recall");

    assert_eq!(
        bodies(&recalled),
        [
            "Always answer in British English",
            "Likes diagrams for concurrency posts"
        ]
    );
}

#[tokio::test]
async fn recalling_counts_a_use_and_the_budget_caps_what_is_shown() {
    let (pool, _keep) = fresh_database().await;
    let id = keep(&pool, "Prefers short posts").await;
    memory::recall(&pool, "q", &[]).await.expect("recall");

    let listed = memory::list(&pool, None, false).await.expect("list");

    assert_eq!(listed[0].id, id);
    assert_eq!(listed[0].uses, 1);
    assert!(listed[0].last_used_at.is_some());

    for n in 0..5 {
        keep(&pool, &format!("{n} {}", "long note ".repeat(40))).await;
    }
    let shown = memory::recall(&pool, "q", &[]).await.expect("recall");
    let total: usize = shown.iter().map(|m| m.body.chars().count()).sum();
    assert!(
        total < 1_500 + 500,
        "recall stays within its budget, got {total}"
    );
}

#[tokio::test]
async fn trash_hides_a_memory_from_the_list_until_it_is_restored_and_an_edit_is_checked() {
    let (pool, _keep) = fresh_database().await;
    let id = keep(&pool, "Prefers short posts").await;

    memory::update(
        &pool,
        id,
        Patch {
            trashed: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("ok");
    assert!(
        memory::list(&pool, None, false)
            .await
            .expect("list")
            .is_empty()
    );
    assert_eq!(
        memory::list(&pool, None, true).await.expect("trash").len(),
        1
    );

    memory::update(
        &pool,
        id,
        Patch {
            trashed: Some(false),
            body: Some(" Prefers  long posts ".into()),
            always: Some(true),
        },
    )
    .await
    .expect("db")
    .expect("ok");
    let listed = memory::list(&pool, Some("long"), false)
        .await
        .expect("list");
    assert_eq!(
        (listed[0].body.as_str(), listed[0].always),
        ("Prefers long posts", true)
    );
    assert_eq!(
        memory::update(
            &pool,
            id,
            Patch {
                body: Some(String::new()),
                ..Patch::default()
            }
        )
        .await
        .expect("db"),
        Err(Refused::Empty)
    );
    assert_eq!(
        memory::update(&pool, Uuid::now_v7(), Patch::default())
            .await
            .expect("db"),
        Ok(false)
    );
}

#[tokio::test]
async fn the_remember_tool_keeps_the_note_once_even_when_called_twice() {
    let (pool, _keep) = fresh_database().await;
    let tools = memory_pack::tools(&pool).expect("tools");
    let context = || {
        ToolContext::detached(
            RunId(Uuid::now_v7()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    };

    tools[0]
        .call(context(), json!({ "text": "Prefers short posts" }))
        .await
        .expect("first");
    tools[0]
        .call(context(), json!({ "text": "Prefers short posts" }))
        .await
        .expect("second");
    let refused = tools[0].call(context(), json!({ "text": "  " })).await;

    assert_eq!(
        memory::list(&pool, None, false).await.expect("list").len(),
        1
    );
    assert!(refused.is_err(), "an empty note is refused, not kept");
}
