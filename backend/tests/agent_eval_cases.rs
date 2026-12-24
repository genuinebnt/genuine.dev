//! Failure clusters and the test cases drafted from them (docs/AGENT-PLAN.md §63 H3), against a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use genuine_dev::infra::agent::eval_cases::{self, Decision};
use genuine_dev::infra::agent::run_index::{self, Audience};
use genuine_dev::infra::agent::stores::Stores;
use genuine_dev::infra::agent::threads;
use genuine_dev::infra::insights::assistant;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use support::fresh_database;

/// An owner's run that ended with `cause`, asked as `prompt` in a chat thread.
async fn failed_run(pool: &PgPool, thread: Uuid, cause: &str, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    run_index::register(pool, run, Audience::Admin, Some(Uuid::now_v7()), None)
        .await
        .expect("register");
    sqlx::query("insert into agent_thread_turns (run_id, thread_id, prompt) values ($1, $2, $3)")
        .bind(run)
        .bind(thread)
        .bind(prompt)
        .execute(pool)
        .await
        .expect("turn");
    run_index::finish(pool, run, "failed", Some(cause))
        .await
        .expect("finish");
    run
}

async fn thread(pool: &PgPool) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query("insert into agent_threads (id, title) values ($1, 'chat')")
        .bind(id)
        .execute(pool)
        .await
        .expect("thread");
    id
}

#[tokio::test]
async fn runs_that_ended_the_same_way_form_one_cluster_and_one_case_drafted_from_the_newest_question()
 {
    let pool = fresh_database().await;
    let chat = thread(&pool).await;
    failed_run(&pool, chat, "budget:steps", "old question").await;
    failed_run(&pool, chat, "budget:steps", "middle question").await;
    failed_run(&pool, chat, "budget:steps", "newest question").await;
    failed_run(&pool, chat, "model:timeout", "unrelated").await;

    let facts = assistant::gather(&pool, OffsetDateTime::now_utc())
        .await
        .expect("gather");
    let steps = facts
        .failure_clusters
        .iter()
        .find(|cluster| cluster.cause == "budget:steps")
        .expect("cluster");
    assert_eq!(steps.runs, 3);

    assert!(
        eval_cases::draft_for(&pool, "budget:steps")
            .await
            .expect("draft")
    );
    assert!(
        !eval_cases::draft_for(&pool, "budget:steps")
            .await
            .expect("again"),
        "a cause keeps the one case it has"
    );
    let cases = eval_cases::list(&pool).await.expect("list");
    assert_eq!(cases.len(), 1);
    assert_eq!(cases[0].prompt, "newest question");
    assert_eq!(cases[0].state, "proposed");
    assert_eq!(cases[0].words, "it used every step it was allowed");
}

#[tokio::test]
async fn a_dismissed_case_is_not_drafted_again_and_a_guests_failed_run_never_becomes_one() {
    let pool = fresh_database().await;
    let chat = thread(&pool).await;
    failed_run(&pool, chat, "stall:no_progress", "what the owner asked").await;
    eval_cases::draft_for(&pool, "stall:no_progress")
        .await
        .expect("draft");
    let case = eval_cases::list(&pool).await.expect("list").remove(0);
    assert!(
        eval_cases::decide(&pool, case.id, Decision::Dismiss)
            .await
            .expect("decide")
    );
    failed_run(&pool, chat, "stall:no_progress", "a newer question").await;
    assert!(
        !eval_cases::draft_for(&pool, "stall:no_progress")
            .await
            .expect("again")
    );
    assert_eq!(
        eval_cases::list(&pool).await.expect("list")[0].state,
        "dismissed"
    );

    let guest = Uuid::now_v7();
    run_index::register(&pool, guest, Audience::Guest, None, None)
        .await
        .expect("register");
    sqlx::query("insert into agent_thread_turns (run_id, thread_id, prompt) values ($1, $2, 'a stranger wrote this')")
        .bind(guest)
        .bind(chat)
        .execute(&pool)
        .await
        .expect("turn");
    run_index::finish(&pool, guest, "failed", Some("gave_up"))
        .await
        .expect("finish");
    assert!(
        !eval_cases::draft_for(&pool, "gave_up")
            .await
            .expect("draft")
    );
    let facts = assistant::gather(&pool, OffsetDateTime::now_utc())
        .await
        .expect("gather");
    assert!(
        facts
            .failure_clusters
            .iter()
            .all(|cluster| cluster.cause != "gave_up")
    );
}

#[tokio::test]
async fn an_answer_said_to_be_wrong_is_a_case_until_the_owner_takes_that_back() {
    let pool = fresh_database().await;
    let chat = thread(&pool).await;
    let run = failed_run(&pool, chat, "gave_up", "Which post is about Raft?").await;
    for note in ["It named the wrong post.", "It named a draft."] {
        threads::flag_wrong(&Stores::postgres(&pool), run, Some(note))
            .await
            .expect("flag");
        eval_cases::propose_said_wrong(&pool, run)
            .await
            .expect("propose");
    }

    let cases = eval_cases::list(&pool).await.expect("list");
    assert_eq!(cases.len(), 1);
    assert!(cases[0].said_wrong);
    assert_eq!(cases[0].prompt, "Which post is about Raft?");
    assert!(cases[0].expectation.ends_with("It named a draft."));

    eval_cases::withdraw_said_wrong(&pool, run)
        .await
        .expect("withdraw");
    assert!(eval_cases::list(&pool).await.expect("list").is_empty());
}

#[tokio::test]
async fn a_kept_case_stays_when_the_mark_is_taken_back() {
    let pool = fresh_database().await;
    let chat = thread(&pool).await;
    let run = failed_run(&pool, chat, "gave_up", "Which post is about Raft?").await;
    threads::flag_wrong(&Stores::postgres(&pool), run, Some(""))
        .await
        .expect("flag");
    eval_cases::propose_said_wrong(&pool, run)
        .await
        .expect("propose");
    let case = eval_cases::list(&pool).await.expect("list").remove(0);
    assert_eq!(case.expectation, "The answer is right this time.");
    eval_cases::decide(&pool, case.id, Decision::Keep)
        .await
        .expect("keep");

    eval_cases::withdraw_said_wrong(&pool, run)
        .await
        .expect("withdraw");

    assert_eq!(
        eval_cases::list(&pool).await.expect("list")[0].state,
        "kept"
    );
}
