//! Migration 0086: the old ⌘K and editor conversations are copied into the assistant's threads (against a real Postgres).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

const COPY: &str = include_str!("../migrations/0086_copy_ai_chat_into_agent_threads.sql");

async fn message(
    pool: &PgPool,
    conversation: Uuid,
    role: &str,
    content: &str,
    at_second: i64,
) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into ai_messages (id, conversation_id, role, content, created_at)
         values ($1, $2, $3, $4, timestamptz '2026-01-01 00:00:00+00' + make_interval(secs => $5))",
    )
    .bind(id)
    .bind(conversation)
    .bind(role)
    .bind(content)
    .bind(at_second as f64)
    .execute(pool)
    .await
    .expect("message");
    id
}

#[tokio::test]
async fn old_conversations_become_threads_with_one_turn_per_question_and_the_copy_is_safe_to_repeat()
 {
    let (pool, _keep) = fresh_database().await;
    let conversation = Uuid::now_v7();
    sqlx::query("insert into ai_conversations (id, title) values ($1, 'About WAL')")
        .bind(conversation)
        .execute(&pool)
        .await
        .expect("conversation");
    message(&pool, conversation, "system", "context", 0).await;
    let first = message(&pool, conversation, "user", "What is a WAL?", 1).await;
    message(&pool, conversation, "assistant", "A write-ahead log.", 2).await;
    let second = message(&pool, conversation, "user", "And fsync?", 3).await;
    message(&pool, conversation, "assistant", "It flushes the log.", 4).await;
    let unanswered = message(&pool, conversation, "user", "Hello?", 5).await;

    sqlx::raw_sql(COPY).execute(&pool).await.expect("copy");
    sqlx::raw_sql(COPY)
        .execute(&pool)
        .await
        .expect("copy again");

    let title: String = sqlx::query_scalar("select title from agent_threads where id = $1")
        .bind(conversation)
        .fetch_one(&pool)
        .await
        .expect("thread");
    assert_eq!(title, "About WAL");

    let turns: Vec<(Uuid, String, Option<String>, String)> = sqlx::query_as(
        "select run_id, prompt, answer, status from agent_thread_turns where thread_id = $1 order by created_at",
    )
    .bind(conversation)
    .fetch_all(&pool)
    .await
    .expect("turns");
    assert_eq!(
        turns,
        vec![
            (
                first,
                "What is a WAL?".into(),
                Some("A write-ahead log.".into()),
                "finished".into()
            ),
            (
                second,
                "And fsync?".into(),
                Some("It flushes the log.".into()),
                "finished".into()
            ),
            (unanswered, "Hello?".into(), None, "stopped".into()),
        ]
    );

    let old: i64 =
        sqlx::query_scalar("select count(*) from ai_messages where conversation_id = $1")
            .bind(conversation)
            .fetch_one(&pool)
            .await
            .expect("old rows");
    assert_eq!(old, 6, "the old rows are left as they were");
}
