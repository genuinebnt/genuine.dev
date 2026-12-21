//! The assistant's memory against a real Postgres (migration 0083).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use genuine_dev::infra::agent::memory::{self, Kept, Patch, Refused};
use genuine_dev::infra::agent::memory_cleanup;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
            ..Patch::default()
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
    let pool = fresh_database().await;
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

// ---- recall by meaning (migration 0106) ----

use genuine_dev::app::ports::{AiUsage, Embedded, EmbeddingProvider};
use genuine_dev::error::AppError;

/// A stand-in embedder: a text lands on the axis of the first topic whose word it holds, so two texts about one topic are
/// near each other without sharing a single word.
struct Topics;

const AXES: [&[&str]; 3] = [
    &["cache", "memoization", "lookups", "speed"],
    &["newsletter", "mondays", "subscribers"],
    &["cover", "teal", "palette"],
];

fn vector_of(text: &str) -> Vec<f32> {
    let mut vector = vec![0.0_f32; 1024];
    let lower = text.to_lowercase();
    let axis = AXES
        .iter()
        .position(|words| words.iter().any(|word| lower.contains(word)))
        .unwrap_or(1023);
    vector[axis] = 1.0;
    vector
}

impl EmbeddingProvider for Topics {
    async fn embed(&self, texts: Vec<String>) -> Result<Embedded, AppError> {
        Ok(Embedded {
            vectors: texts.iter().map(|text| vector_of(text)).collect(),
            usage: AiUsage::default(),
        })
    }
}

const MODEL: &str = "test-model";

async fn many_memories(pool: &PgPool) {
    for body in [
        "Prefers memoization to a second pass",
        "Newsletter goes out on Mondays",
        "Cover images use the teal palette",
        "Series parts end with a recap",
        "Avoid the word leverage",
        "Prefers short posts",
        "Likes diagrams for concurrency posts",
    ] {
        keep(pool, body).await;
    }
    memory::embed_pending(pool, &Topics, MODEL)
        .await
        .expect("embedded");
}

#[test]
fn a_memory_ranked_well_by_both_lists_beats_one_ranked_first_by_only_one() {
    let (a, b, c) = (Uuid::now_v7(), Uuid::now_v7(), Uuid::now_v7());

    assert_eq!(memory::fuse(&[&[a, b], &[c, b]]), vec![b, a, c]);
    assert_eq!(memory::fuse(&[&[a], &[]]), vec![a]);
    assert!(memory::fuse(&[]).is_empty());
}

#[tokio::test]
async fn a_memory_is_found_by_meaning_when_it_shares_no_word_with_the_question() {
    let pool = fresh_database().await;
    many_memories(&pool).await;
    let question = "How can I make these lookups quicker?";
    let question_vector = memory::Question::new(vector_of(question), MODEL);

    let by_words = memory::recall(&pool, question, &[]).await.expect("recall");
    let by_meaning = memory::recall_by_meaning(&pool, question, &[], Some(&question_vector))
        .await
        .expect("recall");

    assert!(bodies(&by_words).is_empty(), "no word is shared");
    assert_eq!(
        bodies(&by_meaning),
        ["Prefers memoization to a second pass"]
    );
}

#[tokio::test]
async fn meaning_never_reaches_another_documents_note_or_another_models_vectors() {
    let pool = fresh_database().await;
    many_memories(&pool).await;
    sqlx::query("insert into agent_memories (id, body, scope, scope_ref, embedding, embedding_model) values ($1, 'Cache the lookups in post B', 'document', 'post-b', $2, $3)")
        .bind(Uuid::now_v7())
        .bind(pgvector::Vector::from(vector_of("cache")))
        .bind(MODEL)
        .execute(&pool)
        .await
        .expect("insert");
    let question = "speed";

    let in_a = memory::recall_by_meaning(
        &pool,
        question,
        &[("document", "post-a")],
        Some(&memory::Question::new(vector_of(question), MODEL)),
    )
    .await
    .expect("recall");
    let other_model = memory::recall_by_meaning(
        &pool,
        question,
        &[],
        Some(&memory::Question::new(vector_of(question), "another-model")),
    )
    .await
    .expect("recall");

    assert!(!bodies(&in_a).contains(&"Cache the lookups in post B"));
    assert!(
        bodies(&other_model).is_empty(),
        "vectors of another model are never compared"
    );
}

#[tokio::test]
async fn an_edited_memory_loses_its_vector_and_only_the_missing_ones_are_embedded() {
    let pool = fresh_database().await;
    many_memories(&pool).await;
    let id: Uuid =
        sqlx::query_scalar("select id from agent_memories where body like 'Prefers memoization%'")
            .fetch_one(&pool)
            .await
            .expect("id");

    memory::update(
        &pool,
        id,
        Patch {
            body: Some("Prefers a cache to a second pass".to_owned()),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("ok");
    let without: i64 =
        sqlx::query_scalar("select count(*) from agent_memories where embedding is null")
            .fetch_one(&pool)
            .await
            .expect("count");
    let embedded = memory::embed_pending(&pool, &Topics, MODEL)
        .await
        .expect("embedded");

    assert_eq!(without, 1, "only the edited one lost its vector");
    assert_eq!(embedded, 1);
    assert_eq!(
        memory::embed_pending(&pool, &Topics, MODEL)
            .await
            .expect("nothing left"),
        0
    );
}

#[tokio::test]
async fn the_search_tool_reads_past_conversations_and_needs_no_yes() {
    let pool = fresh_database().await;
    let thread = genuine_dev::infra::agent::threads::create(&pool, "Digest")
        .await
        .expect("thread");
    let run = Uuid::now_v7();
    genuine_dev::infra::agent::threads::begin_turn(
        &pool,
        thread,
        run,
        "When does the digest go out?",
    )
    .await
    .expect("begin");
    genuine_dev::infra::agent::threads::end_turn(
        &pool,
        run,
        "Mondays at nine.",
        genuine_dev::infra::agent::threads::Ending::Finished,
        &[],
    )
    .await
    .expect("end");
    let tool = memory_pack::read_tools(&pool).expect("tools").remove(0);

    let answer = tool
        .call(
            ToolContext::detached(
                RunId(Uuid::now_v7()),
                CallId::new("c1").expect("id"),
                "k".into(),
            ),
            json!({ "query": "digest" }),
        )
        .await
        .expect("search");

    assert!(!tool.descriptor().requires_owner);
    assert_eq!(answer.content["matches"].as_array().map(Vec::len), Some(1));
    assert_eq!(answer.content["matches"][0]["title"], "Digest");
}

#[tokio::test]
async fn the_trash_is_emptied_only_after_thirty_days() {
    let pool = fresh_database().await;
    let long_ago = keep(&pool, "Old note in the Trash").await;
    let just_now = keep(&pool, "Recent note in the Trash").await;
    let kept = keep(&pool, "A note that stays").await;
    for id in [long_ago, just_now] {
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
        .expect("accepted");
    }
    sqlx::query("update agent_memories set trashed_at = now() - interval '31 days' where id = $1")
        .bind(long_ago)
        .execute(&pool)
        .await
        .expect("backdate");

    let purged = memory_cleanup::purge_trashed(&pool, memory_cleanup::TRASH_DAYS)
        .await
        .expect("purge");

    assert_eq!(purged, 1);
    assert!(memory::get(&pool, long_ago).await.expect("db").is_none());
    assert!(memory::get(&pool, just_now).await.expect("db").is_some());
    assert!(memory::get(&pool, kept).await.expect("db").is_some());
}

#[tokio::test]
async fn the_review_names_alike_memories_of_one_scope_and_the_ones_nobody_recalls() {
    let pool = fresh_database().await;
    let older = keep(&pool, "Prefers memoization to a second pass").await;
    let newer = keep(&pool, "Cache lookups for speed").await;
    let alone = keep(&pool, "Newsletter goes out on Mondays").await;
    let stale = keep(&pool, "Cover images use the teal palette").await;
    let pinned_old = keep(&pool, "Avoid the word leverage").await;
    sqlx::query(
        "insert into agent_memories (id, body, scope, scope_ref) values ($1, 'Speed up lookups with a cache', 'document', 'some-post')",
    )
    .bind(Uuid::now_v7())
    .execute(&pool)
    .await
    .expect("scoped memory");
    sqlx::query("update agent_memories set created_at = now() - interval '2 days' where id = $1")
        .bind(older)
        .execute(&pool)
        .await
        .expect("backdate");
    sqlx::query(
        "update agent_memories set created_at = now() - interval '100 days' where id = any($1)",
    )
    .bind(vec![stale, pinned_old])
    .execute(&pool)
    .await
    .expect("backdate");
    sqlx::query("update agent_memories set always = true where id = $1")
        .bind(pinned_old)
        .execute(&pool)
        .await
        .expect("pin");
    memory::embed_pending(&pool, &Topics, MODEL)
        .await
        .expect("embedded");

    let review = memory_cleanup::review(&pool).await.expect("review");

    assert_eq!(review.duplicates.len(), 1);
    assert_eq!(review.duplicates[0].keep.id, newer);
    assert_eq!(
        review.duplicates[0]
            .redundant
            .iter()
            .map(|m| m.id)
            .collect::<Vec<_>>(),
        vec![older]
    );
    let unused: Vec<Uuid> = review.unused.iter().map(|m| m.id).collect();
    assert_eq!(unused, vec![stale]);
    assert!(!unused.contains(&alone));
}

#[tokio::test]
async fn the_review_tool_reads_and_changes_nothing() {
    let pool = fresh_database().await;
    keep(&pool, "Newsletter goes out on Mondays").await;
    let tool = memory_pack::read_tools(&pool)
        .expect("tools")
        .into_iter()
        .find(|tool| tool.descriptor().name.as_str() == memory_pack::REVIEW)
        .expect("memory.review");

    let answer = tool
        .call(
            ToolContext::detached(
                RunId(Uuid::now_v7()),
                CallId::new("c1").expect("id"),
                "k".into(),
            ),
            json!({}),
        )
        .await
        .expect("review");

    assert!(!tool.descriptor().requires_owner);
    assert_eq!(answer.content["duplicates"], json!([]));
    assert_eq!(
        memory::list(&pool, None, false).await.expect("list").len(),
        1
    );
}

#[tokio::test]
async fn a_forgotten_scope_is_counted_trashed_without_its_vector_and_never_recalled() {
    let pool = fresh_database().await;
    keep(&pool, "Global habit about newsletters on Mondays").await;
    for (body, slug) in [
        ("Note about this post", "wal"),
        ("Another about this post", "wal"),
        ("About a different post", "other"),
    ] {
        sqlx::query(
            "insert into agent_memories (id, body, scope, scope_ref) values ($1, $2, 'document', $3)",
        )
        .bind(Uuid::now_v7())
        .bind(body)
        .bind(slug)
        .execute(&pool)
        .await
        .expect("scoped memory");
    }
    memory::embed_pending(&pool, &Topics, MODEL)
        .await
        .expect("embedded");
    let counts = memory_cleanup::scopes(&pool).await.expect("scopes");
    assert_eq!(
        counts
            .iter()
            .map(|c| (c.scope.as_str(), c.reference.as_deref(), c.count))
            .collect::<Vec<_>>(),
        vec![
            ("document", Some("wal"), 2),
            ("document", Some("other"), 1),
            ("global", None, 1)
        ]
    );

    let forgotten = memory_cleanup::forget(
        &pool,
        &memory_cleanup::Forgetting::Scope {
            scope: "document".to_owned(),
            reference: Some("wal".to_owned()),
        },
    )
    .await
    .expect("forget");

    assert_eq!(forgotten, 2);
    let shown = memory::recall(&pool, "post", &[("document", "wal"), ("document", "other")])
        .await
        .expect("recall");
    assert_eq!(
        bodies(&shown).len(),
        2,
        "the global note and the other post's note remain: {:?}",
        bodies(&shown)
    );
    assert!(!bodies(&shown).iter().any(|b| b.contains("this post")));
    let vectors: i64 = sqlx::query_scalar(
        "select count(*) from agent_memories where scope_ref = 'wal' and (embedding is not null or embedding_model is not null)",
    )
    .fetch_one(&pool)
    .await
    .expect("count");
    assert_eq!(vectors, 0);
    assert_eq!(
        memory::list(&pool, None, true).await.expect("trash").len(),
        2
    );

    let everything = memory_cleanup::forget(&pool, &memory_cleanup::Forgetting::Everything)
        .await
        .expect("forget all");
    assert_eq!(everything, 2);
    assert!(
        memory::recall(&pool, "post", &[("document", "other")])
            .await
            .expect("recall")
            .is_empty()
    );
}

#[tokio::test]
async fn a_proposed_memory_waits_for_a_decision_and_a_rejected_one_is_never_listed_or_recalled() {
    let pool = fresh_database().await;
    let mut ids = Vec::new();
    for body in [
        "Avoid rhetorical questions in intros",
        "Use the tag for the counter",
    ] {
        let id = Uuid::now_v7();
        sqlx::query("insert into agent_memories (id, body, state) values ($1, $2, 'proposed')")
            .bind(id)
            .bind(body)
            .execute(&pool)
            .await
            .expect("proposal");
        ids.push(id);
    }

    let waiting = memory::recall(&pool, "intros", &[]).await.expect("recall");
    let listed = memory::list(&pool, None, false).await.expect("list");
    memory::update(
        &pool,
        ids[0],
        Patch {
            decision: Some(memory::Decision::Approved),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("accepted");
    memory::update(
        &pool,
        ids[1],
        Patch {
            decision: Some(memory::Decision::Rejected),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("accepted");

    assert!(waiting.is_empty());
    assert_eq!(listed.len(), 2, "a proposal is listed so it can be decided");
    let after = memory::list(&pool, None, false).await.expect("list");
    assert_eq!(bodies(&after), vec!["Avoid rhetorical questions in intros"]);
    let recalled = memory::recall(&pool, "intros", &[]).await.expect("recall");
    assert_eq!(
        bodies(&recalled),
        vec!["Avoid rhetorical questions in intros"]
    );
}
