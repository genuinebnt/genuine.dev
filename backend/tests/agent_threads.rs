//! The assistant's conversations against a real Postgres (migration 0082).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use genuine_dev::infra::agent::findings::Finding;
use genuine_dev::infra::agent::threads::{self, Ending, Patch};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn turn(pool: &PgPool, thread: Uuid, prompt: &str, answer: &str, ending: Ending) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn(pool, thread, run, prompt)
        .await
        .expect("begin");
    threads::end_turn(pool, run, answer, ending, &[])
        .await
        .expect("end");
    run
}

#[tokio::test]
async fn a_thread_remembers_only_finished_turns_oldest_first() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Queues").await.expect("create");
    turn(&pool, thread, "first?", "first answer", Ending::Finished).await;
    turn(&pool, thread, "stopped?", "half an ans", Ending::Stopped).await;
    turn(&pool, thread, "second?", "second answer", Ending::Finished).await;

    let context = threads::context(&pool, thread).await.expect("context");

    assert_eq!(
        context,
        vec![
            ("first?".into(), "first answer".into()),
            ("second?".into(), "second answer".into())
        ]
    );
}

#[tokio::test]
async fn a_follow_up_is_shown_what_the_tools_found_in_the_turn_before() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Findings").await.expect("create");
    let run = Uuid::now_v7();
    threads::begin_turn(&pool, thread, run, "which posts mention WAL?")
        .await
        .expect("begin");
    let found = [Finding {
        tool: "admin.find".into(),
        found: r#"{"posts":["wal","raft"]}"#.into(),
    }];
    threads::end_turn(&pool, run, "Two posts.", Ending::Finished, &found)
        .await
        .expect("end");

    let context = threads::context(&pool, thread).await.expect("context");

    assert!(context[0].1.starts_with("Two posts."));
    assert!(context[0].1.contains("raft"));
}

#[tokio::test]
async fn a_turn_still_running_shows_no_answer_yet() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Live").await.expect("create");
    threads::begin_turn(&pool, thread, Uuid::now_v7(), "going?")
        .await
        .expect("begin");

    let (head, turns) = threads::get(&pool, thread)
        .await
        .expect("get")
        .expect("exists");

    assert_eq!(head.turns, 1);
    assert_eq!(turns[0].status, "running");
    assert!(turns[0].answer.is_none());
}

#[tokio::test]
async fn search_finds_words_in_title_question_or_answer_and_takes_wildcards_literally() {
    let pool = fresh_database().await;
    let a = threads::create(&pool, "Lock-free queues").await.expect("a");
    let b = threads::create(&pool, "Cover ideas").await.expect("b");
    turn(
        &pool,
        b,
        "something about ABA",
        "tagged pointers help",
        Ending::Finished,
    )
    .await;
    turn(&pool, b, "discount?", "50% off", Ending::Finished).await;

    let ids = |rows: Vec<threads::ThreadRow>| rows.into_iter().map(|r| r.id).collect::<Vec<_>>();
    assert_eq!(
        ids(threads::list(&pool, Some("queues"), false)
            .await
            .expect("title")),
        vec![a]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("tagged"), false)
            .await
            .expect("answer")),
        vec![b]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("aba"), false)
            .await
            .expect("question")),
        vec![b]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("50%"), false)
            .await
            .expect("percent")),
        vec![b]
    );
    assert!(
        threads::list(&pool, Some("%"), false)
            .await
            .expect("lone percent")
            .len()
            == 1,
        "a lone % matches only a literal %"
    );
}

#[tokio::test]
async fn pinned_threads_come_first_and_archived_ones_leave_the_list_until_restored() {
    let pool = fresh_database().await;
    let old = threads::create(&pool, "old").await.expect("old");
    let new = threads::create(&pool, "new").await.expect("new");
    turn(&pool, new, "q", "a", Ending::Finished).await;

    let order = |rows: Vec<threads::ThreadRow>| rows.into_iter().map(|r| r.id).collect::<Vec<_>>();
    assert_eq!(
        order(threads::list(&pool, None, false).await.expect("list")),
        vec![new, old]
    );

    threads::update(
        &pool,
        old,
        Patch {
            pinned: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("pin");
    assert_eq!(
        order(threads::list(&pool, None, false).await.expect("list")),
        vec![old, new]
    );

    threads::update(
        &pool,
        old,
        Patch {
            archived: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("archive");
    assert_eq!(
        order(threads::list(&pool, None, false).await.expect("list")),
        vec![new]
    );
    assert_eq!(
        order(threads::list(&pool, None, true).await.expect("archived")),
        vec![old]
    );

    threads::update(
        &pool,
        old,
        Patch {
            archived: Some(false),
            title: Some("  renamed  ".into()),
            ..Patch::default()
        },
    )
    .await
    .expect("restore");
    let (head, _) = threads::get(&pool, old)
        .await
        .expect("get")
        .expect("exists");
    assert!(!head.archived);
    assert_eq!(head.title, "renamed");
}

#[tokio::test]
async fn updating_a_thread_that_does_not_exist_says_so() {
    let pool = fresh_database().await;

    let found = threads::update(
        &pool,
        Uuid::now_v7(),
        Patch {
            pinned: Some(true),
            ..Patch::default()
        },
    )
    .await
    .expect("update");

    assert!(!found);
}

#[tokio::test]
async fn a_past_conversation_is_found_by_what_was_said_and_a_stopped_turn_is_not() {
    let pool = fresh_database().await;
    let newsletter = threads::create(&pool, "Newsletter").await.expect("create");
    let other = threads::create(&pool, "Covers").await.expect("create");
    let kept = turn(
        &pool,
        newsletter,
        "When should the digest go out?",
        "Send the newsletter digest on Monday mornings, weekly.",
        Ending::Finished,
    )
    .await;
    turn(
        &pool,
        newsletter,
        "And the cadence?",
        "The digest cadence is half-writ",
        Ending::Stopped,
    )
    .await;
    turn(
        &pool,
        other,
        "Pick a cover",
        "Teal palette covers.",
        Ending::Finished,
    )
    .await;

    let found = threads::search(&pool, "newsletter digest monday", 5)
        .await
        .expect("search");
    let none = threads::search(&pool, "   ", 5).await.expect("search");
    let left_out = threads::search(&pool, "digest -monday", 5)
        .await
        .expect("search");

    assert_eq!(found.len(), 1);
    assert_eq!((found[0].run, found[0].thread), (kept, newsletter));
    assert_eq!(found[0].title, "Newsletter");
    assert!(found[0].answer.contains("[Monday]"), "{}", found[0].answer);
    assert!(none.is_empty());
    assert!(
        left_out.is_empty(),
        "a word marked with - is left out of the match"
    );
}
