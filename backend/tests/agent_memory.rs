//! The assistant's memory against a real Postgres (migration 0083).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use agent_testkit::conformance;
use genuine_dev::infra::agent::memory::{self, Kept, Patch, Refused};
use genuine_dev::infra::agent::memory_cleanup;
use genuine_dev::infra::agent::memory_export;
use genuine_dev::infra::agent::memory_judge;
use genuine_dev::infra::agent::memory_pack;
use genuine_dev::infra::agent::memory_scope::{self, Open, Scope};
use genuine_dev::infra::agent::retention;
use genuine_dev::infra::agent::style_sheet;
use genuine_dev::infra::agent::threads;
use genuine_dev::infra::agent::voice;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

async fn keep(pool: &PgPool, body: &str) -> Uuid {
    match memory::keep(&stores(pool), body, false, None)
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

    let again = memory::keep(&stores(&pool), "  prefers   SHORT posts ", false, None)
        .await
        .expect("db")
        .expect("accepted");

    assert_eq!(again, Kept::Already(first));
    assert_eq!(
        memory::keep(&stores(&pool), "   ", false, None)
            .await
            .expect("db"),
        Err(Refused::Empty)
    );
    assert_eq!(
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .len(),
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
        &stores(&pool),
        trashed,
        Patch {
            trashed: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("ok");

    let recalled = memory::recall(&stores(&pool), "how do I write tags", &[])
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

    let nothing_open = memory::recall(&stores(&pool), "anything", &[])
        .await
        .expect("recall");
    let in_a = memory::recall(
        &stores(&pool),
        "anything",
        &[Scope::Post("post-a".to_owned())],
    )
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
    memory::keep(
        &stores(&pool),
        "Always answer in British English",
        true,
        None,
    )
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

    let recalled = memory::recall(&stores(&pool), "Add a diagram to my concurrency post", &[])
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
    memory::recall(&stores(&pool), "q", &[])
        .await
        .expect("recall");

    let listed = memory::list(&stores(&pool), None, false)
        .await
        .expect("list");

    assert_eq!(listed[0].id, id);
    assert_eq!(listed[0].uses, 1);
    assert!(listed[0].last_used_at.is_some());

    for n in 0..5 {
        keep(&pool, &format!("{n} {}", "long note ".repeat(40))).await;
    }
    let shown = memory::recall(&stores(&pool), "q", &[])
        .await
        .expect("recall");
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
        &stores(&pool),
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
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .is_empty()
    );
    assert_eq!(
        memory::list(&stores(&pool), None, true)
            .await
            .expect("trash")
            .len(),
        1
    );

    memory::update(
        &stores(&pool),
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
    let listed = memory::list(&stores(&pool), Some("long"), false)
        .await
        .expect("list");
    assert_eq!(
        (listed[0].body.as_str(), listed[0].always),
        ("Prefers long posts", true)
    );
    assert_eq!(
        memory::update(
            &stores(&pool),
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
        memory::update(&stores(&pool), Uuid::now_v7(), Patch::default())
            .await
            .expect("db"),
        Ok(false)
    );
}

#[tokio::test]
async fn the_remember_tool_keeps_the_note_once_even_when_called_twice() {
    let pool = fresh_database().await;
    let tools = memory_pack::tools(&pool, &stores(&pool)).expect("tools");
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
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .len(),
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
    memory::embed_pending(&stores(pool), &Topics, MODEL)
        .await
        .expect("embedded");
}

#[tokio::test]
async fn a_memory_is_found_by_meaning_when_it_shares_no_word_with_the_question() {
    let pool = fresh_database().await;
    many_memories(&pool).await;
    let question = "How can I make these lookups quicker?";
    let question_vector = memory::Question::new(vector_of(question), MODEL);

    let by_words = memory::recall(&stores(&pool), question, &[])
        .await
        .expect("recall");
    let by_meaning =
        memory::recall_by_meaning(&stores(&pool), None, question, &[], Some(&question_vector))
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
        &stores(&pool),
        None,
        question,
        &[Scope::Post("post-a".to_owned())],
        Some(&memory::Question::new(vector_of(question), MODEL)),
    )
    .await
    .expect("recall");
    let other_model = memory::recall_by_meaning(
        &stores(&pool),
        None,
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
        &stores(&pool),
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
    let embedded = memory::embed_pending(&stores(&pool), &Topics, MODEL)
        .await
        .expect("embedded");

    assert_eq!(without, 1, "only the edited one lost its vector");
    assert_eq!(embedded, 1);
    assert_eq!(
        memory::embed_pending(&stores(&pool), &Topics, MODEL)
            .await
            .expect("nothing left"),
        0
    );
}

#[tokio::test]
async fn the_search_tool_reads_past_conversations_and_needs_no_yes() {
    let pool = fresh_database().await;
    let thread = genuine_dev::infra::agent::threads::create(&stores(&pool), "Digest")
        .await
        .expect("thread");
    let run = Uuid::now_v7();
    genuine_dev::infra::agent::threads::begin_turn(
        &stores(&pool),
        thread,
        run,
        "When does the digest go out?",
    )
    .await
    .expect("begin");
    genuine_dev::infra::agent::threads::end_turn(
        &stores(&pool),
        run,
        "Mondays at nine.",
        genuine_dev::infra::agent::threads::Ending::Finished,
        &genuine_dev::infra::agent::findings::TookIn::default(),
    )
    .await
    .expect("end");
    let tool = memory_pack::read_tools(&pool, &stores(&pool))
        .expect("tools")
        .remove(0);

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
            &stores(&pool),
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

    let purged = memory_cleanup::purge_trashed(&stores(&pool), memory_cleanup::TRASH_DAYS)
        .await
        .expect("purge");

    assert_eq!(purged, 1);
    assert!(
        memory::get(&stores(&pool), long_ago)
            .await
            .expect("db")
            .is_none()
    );
    assert!(
        memory::get(&stores(&pool), just_now)
            .await
            .expect("db")
            .is_some()
    );
    assert!(
        memory::get(&stores(&pool), kept)
            .await
            .expect("db")
            .is_some()
    );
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
    memory::embed_pending(&stores(&pool), &Topics, MODEL)
        .await
        .expect("embedded");

    let review = memory_cleanup::review(&stores(&pool))
        .await
        .expect("review");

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
    let tool = memory_pack::read_tools(&pool, &stores(&pool))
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
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .len(),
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
    memory::embed_pending(&stores(&pool), &Topics, MODEL)
        .await
        .expect("embedded");
    let counts = memory_cleanup::scopes(&stores(&pool))
        .await
        .expect("scopes");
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
        &stores(&pool),
        &memory_cleanup::Forgetting::About(Scope::Post("wal".to_owned())),
    )
    .await
    .expect("forget");

    assert_eq!(forgotten, 2);
    let shown = memory::recall(
        &stores(&pool),
        "post",
        &[Scope::Post("wal".into()), Scope::Post("other".into())],
    )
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
        memory::list(&stores(&pool), None, true)
            .await
            .expect("trash")
            .len(),
        2
    );

    let everything =
        memory_cleanup::forget(&stores(&pool), &memory_cleanup::Forgetting::Everything)
            .await
            .expect("forget all");
    assert_eq!(everything, 2);
    assert!(
        memory::recall(&stores(&pool), "post", &[Scope::Post("other".into())])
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

    let waiting = memory::recall(&stores(&pool), "intros", &[])
        .await
        .expect("recall");
    let listed = memory::list(&stores(&pool), None, false)
        .await
        .expect("list");
    memory::update(
        &stores(&pool),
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
        &stores(&pool),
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
    let after = memory::list(&stores(&pool), None, false)
        .await
        .expect("list");
    assert_eq!(bodies(&after), vec!["Avoid rhetorical questions in intros"]);
    let recalled = memory::recall(&stores(&pool), "intros", &[])
        .await
        .expect("recall");
    assert_eq!(
        bodies(&recalled),
        vec!["Avoid rhetorical questions in intros"]
    );
}

/// A model that answers every call with one fixed text.
struct Says(&'static str);

impl genuine_dev::app::ports::TextModel for Says {
    async fn complete(
        &self,
        _: genuine_dev::app::ports::AiRequest,
    ) -> Result<genuine_dev::app::ports::ModelAnswer, AppError> {
        Ok(genuine_dev::app::ports::ModelAnswer {
            text: self.0.to_owned(),
            usage: AiUsage::default(),
        })
    }
}

async fn said(pool: &PgPool, thread: Uuid, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(pool), thread, run, prompt)
        .await
        .expect("turn");
    sqlx::query("update agent_thread_turns set status = 'finished' where run_id = $1")
        .bind(run)
        .execute(pool)
        .await
        .expect("finish");
    run
}

#[tokio::test]
async fn a_suggestion_adds_a_proposed_note_once_and_never_again_after_it_is_rejected() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Chat")
        .await
        .expect("thread");
    let run = said(&pool, thread, "Please never use semicolons in my posts.").await;
    let model = Says(
        r#"{"notes":[{"note":"Never use semicolons in posts.","quote":"never use semicolons"}]}"#,
    );

    let first = memory_judge::suggest(&pool, &stores(&pool), &model)
        .await
        .expect("db")
        .expect("model answered");

    assert_eq!(first.read, 1);
    assert_eq!(first.proposed.len(), 1);
    assert_eq!(first.proposed[0].state, "proposed");
    let source: Option<Uuid> =
        sqlx::query_scalar("select source_run from agent_memories where id = $1")
            .bind(first.proposed[0].id)
            .fetch_one(&pool)
            .await
            .expect("source");
    assert_eq!(source, Some(run));
    assert_eq!(
        first.proposed[0].origin.as_deref(),
        Some("You said: “never use semicolons”")
    );
    // The proposal is not recalled until the owner approves it.
    assert!(
        memory::recall(&stores(&pool), "semicolons", &[])
            .await
            .expect("recall")
            .is_empty()
    );

    // Nothing new was said, so nothing is read and no model is asked.
    let again = memory_judge::suggest(&pool, &stores(&pool), &model)
        .await
        .expect("db")
        .expect("no model needed");
    assert_eq!(again.read, 0);

    // A rejected note is never proposed again, even when more is said.
    memory::update(
        &stores(&pool),
        first.proposed[0].id,
        Patch {
            decision: Some(memory::Decision::Rejected),
            ..Patch::default()
        },
    )
    .await
    .expect("db")
    .expect("valid");
    said(&pool, thread, "Again: never use semicolons.").await;
    let later = memory_judge::suggest(&pool, &stores(&pool), &model)
        .await
        .expect("db")
        .expect("model answered");
    assert_eq!(later.read, 1);
    assert!(later.proposed.is_empty());
}

#[tokio::test]
async fn a_suggestion_run_that_fails_does_not_use_up_the_messages() {
    struct Down;
    impl genuine_dev::app::ports::TextModel for Down {
        async fn complete(
            &self,
            _: genuine_dev::app::ports::AiRequest,
        ) -> Result<genuine_dev::app::ports::ModelAnswer, AppError> {
            Err(AppError::Ai("no model".into()))
        }
    }
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Chat")
        .await
        .expect("thread");
    said(&pool, thread, "Please never use semicolons in my posts.").await;

    assert!(
        memory_judge::suggest(&pool, &stores(&pool), &Down)
            .await
            .expect("db")
            .is_none()
    );

    let retry = memory_judge::suggest(&pool, &stores(&pool), &Says(r#"{"notes":[]}"#))
        .await
        .expect("db")
        .expect("answered");
    assert_eq!(retry.read, 1);
}

async fn embed_at(pool: &PgPool, id: Uuid, angle_to_first: f32) {
    let mut vector = vec![0.0_f32; 1024];
    vector[0] = angle_to_first;
    vector[1] = (1.0 - angle_to_first * angle_to_first).sqrt();
    sqlx::query("update agent_memories set embedding = $2, embedding_model = $3 where id = $1")
        .bind(id)
        .bind(pgvector::Vector::from(vector))
        .bind(MODEL)
        .execute(pool)
        .await
        .expect("embed");
}

#[tokio::test]
async fn candidates_are_alike_but_not_duplicates_and_stay_within_one_scope() {
    let pool = fresh_database().await;
    let old = keep(&pool, "Keep posts under 800 words").await;
    let new = keep(&pool, "Posts may run to 3000 words").await;
    let duplicate = keep(&pool, "Keep every post under 800 words").await;
    let far = keep(&pool, "Newsletter goes out on Mondays").await;
    let elsewhere = Uuid::now_v7();
    sqlx::query(
        "insert into agent_memories (id, body, scope, scope_ref) values ($1, 'Posts here may run long', 'document', 'wal')",
    )
    .bind(elsewhere)
    .execute(&pool)
    .await
    .expect("scoped memory");
    sqlx::query("update agent_memories set created_at = now() - interval '5 days' where id = $1")
        .bind(old)
        .execute(&pool)
        .await
        .expect("backdate");
    // Cosine to the first note: 1.0 (itself), 0.75, 0.98 (a duplicate), 0 (unrelated), 0.75 (another scope).
    embed_at(&pool, old, 1.0).await;
    embed_at(&pool, new, 0.75).await;
    embed_at(&pool, duplicate, 0.98).await;
    let mut unrelated = vec![0.0_f32; 1024];
    unrelated[2] = 1.0;
    sqlx::query("update agent_memories set embedding = $2, embedding_model = $3 where id = $1")
        .bind(far)
        .bind(pgvector::Vector::from(unrelated))
        .bind(MODEL)
        .execute(&pool)
        .await
        .expect("embed");
    embed_at(&pool, elsewhere, 0.75).await;

    let pairs = memory_judge::candidates(&stores(&pool))
        .await
        .expect("candidates");

    let names: Vec<(&str, &str)> = pairs
        .iter()
        .map(|p| (p.older.body.as_str(), p.newer.body.as_str()))
        .collect();
    assert!(names.contains(&("Keep posts under 800 words", "Posts may run to 3000 words")));
    assert!(
        !names
            .iter()
            .any(|(a, b)| a.contains("Mondays") || b.contains("Mondays"))
    );
    assert!(
        !names
            .iter()
            .any(|(a, b)| *a == "Posts here may run long" || *b == "Posts here may run long")
    );
    assert!(!names.contains(&(
        "Keep posts under 800 words",
        "Keep every post under 800 words"
    )));
}

async fn publish(pool: &PgPool, slug: &str, title: &str, body: &str, origin: &str, days_ago: i32) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at, origin)
         values ($1, $2, 'post', $3, $4, '', 'published', now() - make_interval(days => $5), $6)",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(title)
    .bind(body)
    .bind(days_ago)
    .bind(origin)
    .execute(pool)
    .await
    .expect("post");
}

#[tokio::test]
async fn seeding_proposes_habits_from_the_owners_posts_only_and_reads_each_post_once() {
    let pool = fresh_database().await;
    publish(
        &pool,
        "queues",
        "Lock-free queues",
        "We say cache line, never cacheline.",
        "owner",
        3,
    )
    .await;
    publish(
        &pool,
        "sample",
        "A sample post",
        "Sample text that says never cacheline too.",
        "seed",
        2,
    )
    .await;
    let model =
        Says(r#"{"notes":[{"note":"Write cache line as two words.","quote":"never cacheline"}]}"#);

    let first = memory_judge::seed(&pool, &stores(&pool), &model)
        .await
        .expect("db")
        .expect("model answered");

    assert_eq!(first.read, 1, "the sample post is not read");
    assert_eq!(first.proposed.len(), 1);
    assert_eq!(first.proposed[0].state, "proposed");
    assert_eq!(
        first.proposed[0].origin.as_deref(),
        Some("“never cacheline” in Lock-free queues")
    );
    let source: Option<Uuid> =
        sqlx::query_scalar("select source_run from agent_memories where id = $1")
            .bind(first.proposed[0].id)
            .fetch_one(&pool)
            .await
            .expect("source");
    assert_eq!(source, None);

    let again = memory_judge::seed(&pool, &stores(&pool), &model)
        .await
        .expect("db")
        .expect("no model needed");
    assert_eq!(again.read, 0);

    publish(
        &pool,
        "atomics",
        "Atomics",
        "Each part ends with a short recap.",
        "owner",
        0,
    )
    .await;
    let later = memory_judge::seed(&pool, &stores(&pool), &Says(
        r#"{"notes":[{"note":"End each part with a recap.","quote":"ends with a short recap"}]}"#,
    ))
    .await
    .expect("db")
    .expect("answered");
    assert_eq!(later.read, 1);
    assert_eq!(later.proposed.len(), 1);
}

#[tokio::test]
async fn an_export_holds_every_note_except_rejected_proposals() {
    let pool = fresh_database().await;
    let kept = keep(&pool, "Prefers short posts").await;
    let trashed = keep(&pool, "Old habit").await;
    let rejected = keep(&pool, "Never proposed again").await;
    sqlx::query("update agent_memories set trashed_at = now() where id = $1")
        .bind(trashed)
        .execute(&pool)
        .await
        .expect("trash");
    sqlx::query("update agent_memories set state = 'rejected' where id = $1")
        .bind(rejected)
        .execute(&pool)
        .await
        .expect("reject");

    let exported = memory_export::all(&stores(&pool)).await.expect("export");

    let mut ids: Vec<Uuid> = exported.iter().map(|m| m.id).collect();
    ids.sort();
    let mut expected = vec![kept, trashed];
    expected.sort();
    assert_eq!(ids, expected);
}

#[tokio::test]
async fn a_memory_remembers_the_questions_it_was_shown_for_and_old_records_are_trimmed() {
    let pool = fresh_database().await;
    let id = keep(&pool, "Prefers short posts").await;
    let thread = threads::create(&stores(&pool), "Chat")
        .await
        .expect("thread");
    let asked = said(&pool, thread, "How long should this intro be?").await;

    // Twice, as when a run is taken up again.
    for _ in 0..2 {
        memory::recall_by_meaning(&stores(&pool), Some(asked), "intros", &[], None)
            .await
            .expect("recall");
    }
    let other = keep(&pool, "Newsletter goes out on Mondays").await;

    let why = memory::recalled_for(&stores(&pool), id, 5)
        .await
        .expect("why");
    assert_eq!(why.len(), 1);
    assert_eq!(why[0].run_id, asked);
    assert_eq!(
        why[0].question.as_deref(),
        Some("How long should this intro be?")
    );
    assert!(
        memory::recalled_for(&stores(&pool), other, 5)
            .await
            .expect("why")
            .is_empty()
    );

    sqlx::query("update agent_memory_recalls set recalled_at = now() - interval '100 days'")
        .execute(&pool)
        .await
        .expect("backdate");
    retention::clear_old(&pool, &stores(&pool))
        .await
        .expect("the daily job");
    let why = memory::recalled_for(&stores(&pool), id, 5).await;
    assert!(why.expect("why").is_empty());
}

#[tokio::test]
async fn the_style_sheet_is_kept_capped_and_cleared_by_saving_nothing() {
    let pool = fresh_database().await;
    assert_eq!(style_sheet::get(&pool).await.expect("get"), "");

    let saved = style_sheet::put(&pool, "Voice: plain.  \nShort intros.\n")
        .await
        .expect("db")
        .expect("accepted");

    assert_eq!(saved, "Voice: plain.\nShort intros.");
    assert_eq!(style_sheet::get(&pool).await.expect("get"), saved);
    assert!(
        style_sheet::put(&pool, &"x".repeat(style_sheet::MAX_BYTES + 1))
            .await
            .expect("db")
            .is_err()
    );
    assert_eq!(style_sheet::get(&pool).await.expect("get"), saved);
    style_sheet::put(&pool, "")
        .await
        .expect("db")
        .expect("cleared");
    assert_eq!(style_sheet::get(&pool).await.expect("get"), "");
}

#[tokio::test]
async fn reading_the_voice_uses_the_owners_published_posts_only() {
    let pool = fresh_database().await;
    publish(&pool, "a", "A", "We wrote it. I think so.", "owner", 3).await;
    publish(&pool, "b", "B", "We wrote it too.", "owner", 2).await;
    publish(&pool, "sample", "Sample", "Sample text.", "seed", 1).await;
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, origin)
         values ($1, 'draft', 'post', 'Draft', 'A draft.', '', 'draft', 'owner')",
    )
    .bind(Uuid::now_v7())
    .execute(&pool)
    .await
    .expect("draft");

    let found = voice::read(&pool).await.expect("read");

    assert_eq!(found.posts, 2);
    assert!(found.too_few);
}

#[tokio::test]
async fn the_first_run_card_counts_own_posts_notes_waiting_and_in_force_and_the_sheet() {
    use genuine_dev::domain::AiAvailability;
    use genuine_dev::infra::agent::{first_run, style_sheet};

    let pool = fresh_database().await;
    publish(&pool, "mine", "Mine", "Words.", "owner", 1).await;
    publish(&pool, "sample", "Sample", "Words.", "seed", 1).await;
    keep(&pool, "Prefers short posts").await;
    let waiting = keep(&pool, "Newsletter goes out on Mondays").await;
    sqlx::query("update agent_memories set state = 'proposed' where id = $1")
        .bind(waiting)
        .execute(&pool)
        .await
        .expect("propose");
    style_sheet::put(&pool, "Short sentences.")
        .await
        .expect("put")
        .expect("accepted");

    let setup = first_run::read(&pool, &stores(&pool), AiAvailability::NoKey, 1000, 0, false)
        .await
        .expect("setup");

    assert_eq!(
        (
            setup.posts,
            setup.proposed,
            setup.approved,
            setup.style_sheet_bytes
        ),
        (1, 1, 1, "Short sentences.".len())
    );
    assert!(!setup.sample_draft && !setup.settings_without_card);
    assert_eq!(setup.routines_on, 0);
}

// ---- notes about one post or series ----

async fn post_in_series(pool: &PgPool, slug: &str, series: Option<&str>) {
    if let Some(series) = series {
        sqlx::query("insert into series (slug, name) values ($1, $1) on conflict do nothing")
            .bind(series)
            .execute(pool)
            .await
            .expect("series");
    }
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, series_id, series_part)
         select $1, $2, 'post', $2, '', '', 'draft', s.id, case when s.id is null then null else 1 end
         from (select 1) one left join series s on s.slug = $3",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(series)
    .execute(pool)
    .await
    .expect("post");
}

async fn keep_about(pool: &PgPool, scope: Scope, body: &str) {
    memory::keep_for(&stores(pool), &scope, body, false, None)
        .await
        .expect("db")
        .expect("accepted");
}

fn open(document: &str) -> Open {
    Open {
        document: Some(document.to_owned()),
        series: None,
    }
}

#[tokio::test]
async fn an_open_post_brings_its_own_notes_and_its_series_notes_before_the_matching_ones() {
    let pool = fresh_database().await;
    post_in_series(&pool, "wal", Some("storage")).await;
    post_in_series(&pool, "tags", None).await;
    for n in 0..8 {
        keep(&pool, &format!("Everyday note {n} about covers")).await;
    }
    keep_about(&pool, Scope::Post("wal".into()), "Keep the copper cover").await;
    keep_about(&pool, Scope::Series("storage".into()), "End with a recap").await;
    keep_about(&pool, Scope::Post("tags".into()), "Only for the tags post").await;

    let scopes = memory_scope::scopes_of(&pool, &open("wal"))
        .await
        .expect("scopes");
    let in_wal = memory::recall(&stores(&pool), "unrelated words", &scopes)
        .await
        .expect("recall");
    let unsaved = memory_scope::scopes_of(&pool, &open("not-saved-yet"))
        .await
        .expect("scopes");

    assert_eq!(
        scopes,
        [Scope::Post("wal".into()), Scope::Series("storage".into())]
    );
    let mut seen = bodies(&in_wal);
    seen.sort_unstable();
    assert_eq!(seen, ["End with a recap", "Keep the copper cover"]);
    assert!(unsaved.is_empty());
}

#[tokio::test]
async fn a_note_follows_its_post_and_its_series_when_they_are_renamed() {
    use genuine_dev::domain::{Series, Slug};
    use genuine_dev::infra::redirects::PgRedirectRepository;
    use genuine_dev::infra::series::PgSeriesRepository;

    let pool = fresh_database().await;
    post_in_series(&pool, "wal", Some("storage")).await;
    keep_about(&pool, Scope::Post("wal".into()), "Keep the copper cover").await;
    keep_about(&pool, Scope::Series("storage".into()), "End with a recap").await;

    PgRedirectRepository::new(pool.clone())
        .rename_document("wal", "write-ahead-log")
        .await
        .expect("rename");
    let series = PgSeriesRepository::new(pool.clone());
    let old = Slug::parse("storage").expect("slug");
    let mut renamed: Series = series
        .get(
            &old,
            genuine_dev::infra::series::PartVisibility::IncludingDrafts,
        )
        .await
        .expect("read")
        .expect("there")
        .series;
    renamed.name = "Storage engines".to_owned();
    renamed.slug = Slug::parse("storage-engines").expect("slug");
    series.update(&old, &renamed, None).await.expect("renamed");

    let scopes = memory_scope::scopes_of(&pool, &open("write-ahead-log"))
        .await
        .expect("scopes");
    assert_eq!(
        memory::recall(&stores(&pool), "anything", &scopes)
            .await
            .expect("recall")
            .len(),
        2
    );
}

#[tokio::test]
async fn the_remember_tool_keeps_a_note_about_one_post_and_refuses_a_post_that_does_not_exist() {
    let pool = fresh_database().await;
    post_in_series(&pool, "wal", None).await;
    let remember = memory_pack::tools(&pool, &stores(&pool))
        .expect("tools")
        .remove(0);
    let context = || {
        ToolContext::detached(
            RunId(Uuid::now_v7()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    };

    remember
        .call(
            context(),
            json!({ "text": "Keep the copper cover", "post": "wal" }),
        )
        .await
        .expect("kept");
    let nowhere = remember
        .call(context(), json!({ "text": "x", "post": "missing" }))
        .await;
    let both = remember
        .call(
            context(),
            json!({ "text": "x", "post": "wal", "series": "s" }),
        )
        .await;

    let kept = memory::list(&stores(&pool), None, false)
        .await
        .expect("list");
    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0].about(), Some(Scope::Post("wal".into())));
    assert!(nowhere.is_err() && both.is_err());
}

// ---- the clean-up check remembers what it was told ----

/// Answers by what it is asked about, and counts the calls.
#[derive(Default)]
struct Judge(std::sync::atomic::AtomicUsize);

impl genuine_dev::app::ports::TextModel for Judge {
    async fn complete(
        &self,
        request: genuine_dev::app::ports::AiRequest,
    ) -> Result<genuine_dev::app::ports::ModelAnswer, AppError> {
        self.0.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        let text = if request.messages[1].content.starts_with("STYLE SHEET") {
            r#"{"covered":[{"note":1,"quote":"Short intros"}]}"#
        } else {
            r#"{"verdict":"contradicts","a_quote":"under 800 words","b_quote":"to 3000 words"}"#
        };
        Ok(genuine_dev::app::ports::ModelAnswer {
            text: text.to_owned(),
            usage: AiUsage::default(),
        })
    }
}

impl Judge {
    fn calls(&self) -> usize {
        self.0.load(std::sync::atomic::Ordering::SeqCst)
    }
}

#[tokio::test]
async fn the_same_words_are_judged_once_and_an_edited_note_is_judged_again() {
    let pool = fresh_database().await;
    let old = keep(&pool, "Keep posts under 800 words").await;
    let new = keep(&pool, "Posts may run to 3000 words").await;
    embed_at(&pool, old, 1.0).await;
    embed_at(&pool, new, 0.75).await;
    keep(&pool, "Keep introductions short").await;
    style_sheet::put(&pool, "Short intros. Code early.")
        .await
        .expect("db")
        .expect("fits");
    let model = Judge::default();

    let first = memory_judge::conflicts(&pool, &stores(&pool), &model)
        .await
        .expect("first");
    let after_first = model.calls();
    let second = memory_judge::conflicts(&pool, &stores(&pool), &model)
        .await
        .expect("second");
    let after_second = model.calls();
    style_sheet::put(&pool, "Short intros. Code first.")
        .await
        .expect("db")
        .expect("fits");
    memory_judge::conflicts(&pool, &stores(&pool), &model)
        .await
        .expect("third");

    assert_eq!(first.contradictions.len(), 1);
    assert_eq!(
        first.in_style_sheet[0].memory.body,
        "Keep introductions short"
    );
    assert_eq!((after_first, after_second), (2, 2), "nothing asked twice");
    assert_eq!(second.contradictions.len(), 1);
    assert_eq!(second.in_style_sheet.len(), 1);
    assert_eq!(model.calls(), 3, "a changed sheet is held against again");

    sqlx::query("delete from agent_memories where id = $1")
        .bind(old)
        .execute(&pool)
        .await
        .expect("purged");
    let quoting: i64 = sqlx::query_scalar(
        "select count(*) from agent_memory_verdicts where memory_id = $1 or other_id = $1",
    )
    .bind(old)
    .fetch_one(&pool)
    .await
    .expect("count");
    assert_eq!(quoting, 0, "a verdict goes with the note it quotes");
}

/// The connector's own tests run against the tables its crate makes. The site keeps the ones it had, so they have to pass as
/// well.
#[tokio::test]
async fn the_sites_own_tables_pass_the_tests_every_memory_store_passes() {
    let pool = fresh_database().await;
    let stores = stores(&pool);
    conformance::memory_store_conformance(&*stores.memories).await;
    conformance::memory_search_conformance(&*stores.memories, &*stores.memory_search, 1024).await;
}
