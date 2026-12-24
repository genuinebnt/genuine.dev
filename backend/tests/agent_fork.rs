//! Going on from a step of a run that is over (docs/AGENT-PLAN.md §15, §56), against a real Postgres.

mod support;

use agent_core::RunId;
use genuine_dev::infra::agent::chat_mode::ChatMode;
use genuine_dev::infra::agent::dials::Standing;
use genuine_dev::infra::agent::findings::TookIn;
use genuine_dev::infra::agent::threads::Ending;
use genuine_dev::infra::agent::{fork, run_index, threads};
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

/// A finished turn whose one step points at a long result that was kept aside.
async fn a_finished_turn(pool: &PgPool) -> (Uuid, Uuid, Uuid) {
    let thread = threads::create(&stores(pool), "Notes on io_uring")
        .await
        .expect("thread");
    let run = Uuid::now_v7();
    run_index::register_chat(
        pool,
        run,
        Uuid::now_v7(),
        None,
        ChatMode::Auto,
        &Standing::default(),
    )
    .await
    .expect("register");
    threads::begin_turn(&stores(pool), thread, run, "What is still missing?")
        .await
        .expect("turn");
    let long = Uuid::now_v7();
    sqlx::query(
        "insert into agent_artifacts (id, run_id, kind, content, size_bytes, content_sha256)
         values ($1, $2, 'text', 'the whole post', 14, 'abc')",
    )
    .bind(long)
    .bind(run)
    .execute(pool)
    .await
    .expect("a long result");
    sqlx::query(
        "insert into agent_run_steps (run_id, seq, at_ms, kind, payload)
         values ($1, 0, 5, 'tool_result', jsonb_build_object('said', 'the rest is in ' || $2))",
    )
    .bind(run)
    .bind(long.to_string())
    .execute(pool)
    .await
    .expect("a step");
    run_index::finish(pool, run, "failed", Some("tool:timeout"))
        .await
        .expect("finish");
    (thread, run, long)
}

#[tokio::test]
async fn a_new_run_stands_beside_the_old_one_with_its_own_copy_of_the_steps_and_their_long_results()
{
    let pool = fresh_database().await;
    let (thread, old, long) = a_finished_turn(&pool).await;
    let owner = Uuid::now_v7();
    let source = fork::source(&pool, thread, old)
        .await
        .expect("read")
        .expect("the turn");
    let log = fork::log_of(&pool, old).await.expect("the log");
    let new = Uuid::now_v7();

    fork::lay_down(&pool, owner, old, &source, RunId(new), &log)
        .await
        .expect("laid down");

    let turns: Vec<(Uuid, Option<Uuid>, String)> = sqlx::query_as(
        "select run_id, after_run, prompt from agent_thread_turns where thread_id = $1 order by (run_id = $2)",
    )
    .bind(thread)
    .bind(new)
    .fetch_all(&pool)
    .await
    .expect("turns");
    let asked = "What is still missing?".to_owned();
    assert_eq!(
        turns,
        [(old, None, asked.clone()), (new, None, asked)],
        "two versions of one turn"
    );
    let (tip, mode): (Option<Uuid>, Option<String>) = sqlx::query_as(
        "select thread.tip_run, run.mode from agent_threads thread, agent_runs run
         where thread.id = $1 and run.id = $2",
    )
    .bind(thread)
    .bind(new)
    .fetch_one(&pool)
    .await
    .expect("the conversation");
    assert_eq!((tip, mode.as_deref()), (Some(new), Some("auto")));

    let copy: Uuid = sqlx::query_scalar("select id from agent_artifacts where run_id = $1")
        .bind(new)
        .fetch_one(&pool)
        .await
        .expect("the copy");
    let copied = fork::log_of(&pool, new).await.expect("the new log");
    assert_eq!(copied[0].payload["said"], format!("the rest is in {copy}"));
    assert_ne!(copy, long);
    assert_eq!(
        fork::log_of(&pool, old).await.expect("the old log"),
        log,
        "the old run is untouched"
    );
}

#[tokio::test]
async fn going_on_in_a_copied_conversation_leaves_the_one_it_was_copied_from_as_it_was() {
    let pool = fresh_database().await;
    let (original, old, _) = a_finished_turn(&pool).await;
    threads::end_turn(&stores(&pool), old, "", Ending::Failed, &TookIn::default())
        .await
        .expect("the turn is over");
    let copy = threads::copy(&stores(&pool), original)
        .await
        .expect("copied")
        .expect("something to copy");
    let source = fork::source(&pool, copy, old)
        .await
        .expect("read")
        .expect("the copy shows the turn too");
    let new = Uuid::now_v7();

    fork::lay_down(&pool, Uuid::now_v7(), old, &source, RunId(new), &[])
        .await
        .expect("laid down");

    let tips: Vec<(Uuid, Option<Uuid>)> =
        sqlx::query_as("select id, tip_run from agent_threads order by (id = $1)")
            .bind(copy)
            .fetch_all(&pool)
            .await
            .expect("both conversations");
    assert_eq!(tips, [(original, Some(old)), (copy, Some(new))]);
    assert!(
        fork::source(&pool, original, new)
            .await
            .expect("read")
            .is_none(),
        "the original does not hold the new answer"
    );
}
