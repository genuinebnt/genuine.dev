//! The assistant's conversations against a real Postgres (migration 0082).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use std::sync::Mutex;

use genuine_dev::app::ports::{AiRequest, AiUsage, ModelAnswer, TextModel};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::context;
use genuine_dev::infra::agent::findings::{Finding, TookIn};
use genuine_dev::infra::agent::threads::{self, Ending, Listing, Patch};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn turn(pool: &PgPool, thread: Uuid, prompt: &str, answer: &str, ending: Ending) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn(pool, thread, run, prompt)
        .await
        .expect("begin");
    threads::end_turn(pool, run, answer, ending, &TookIn::default())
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

    let context = context::assemble(&pool, thread).await.expect("context");

    assert_eq!(
        context.turns,
        vec![
            ("first?".into(), "first answer".into()),
            ("second?".into(), "second answer".into())
        ]
    );
}

#[tokio::test]
async fn a_question_that_was_never_started_leaves_no_turn_and_no_empty_conversation() {
    let pool = fresh_database().await;
    let going = threads::create(&pool, "Queues").await.expect("create");
    turn(&pool, going, "first?", "first answer", Ending::Finished).await;
    let opened = threads::create(&pool, "Busy").await.expect("create");
    let (refused, refused_first) = (Uuid::now_v7(), Uuid::now_v7());
    threads::begin_turn(&pool, going, refused, "again?")
        .await
        .expect("begin");
    threads::begin_turn(&pool, opened, refused_first, "hello?")
        .await
        .expect("begin");

    threads::withdraw_turn(&pool, refused, None)
        .await
        .expect("withdraw");
    threads::withdraw_turn(&pool, refused_first, Some(opened))
        .await
        .expect("withdraw");

    let (_, turns) = threads::get(&pool, going)
        .await
        .expect("get")
        .expect("the conversation stays");
    assert_eq!(turns.len(), 1);
    assert!(!threads::exists(&pool, opened).await.expect("exists"));
}

#[tokio::test]
async fn a_follow_up_is_shown_what_the_tools_found_in_the_turn_before() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Findings").await.expect("create");
    let run = Uuid::now_v7();
    threads::begin_turn(&pool, thread, run, "which posts mention WAL?")
        .await
        .expect("begin");
    let found = TookIn {
        findings: vec![Finding {
            tool: "admin.find".into(),
            found: r#"{"posts":["wal","raft"]}"#.into(),
        }],
        outside_text: false,
    };
    threads::end_turn(&pool, run, "Two posts.", Ending::Finished, &found)
        .await
        .expect("end");

    let context = context::assemble(&pool, thread).await.expect("context");

    assert!(context.turns[0].1.starts_with("Two posts."));
    assert!(context.turns[0].1.contains("raft"));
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
        ids(threads::list(&pool, Some("queues"), Listing::Chats)
            .await
            .expect("title")),
        vec![a]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("tagged"), Listing::Chats)
            .await
            .expect("answer")),
        vec![b]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("aba"), Listing::Chats)
            .await
            .expect("question")),
        vec![b]
    );
    assert_eq!(
        ids(threads::list(&pool, Some("50%"), Listing::Chats)
            .await
            .expect("percent")),
        vec![b]
    );
    assert!(
        threads::list(&pool, Some("%"), Listing::Chats)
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
        order(
            threads::list(&pool, None, Listing::Chats)
                .await
                .expect("list")
        ),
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
        order(
            threads::list(&pool, None, Listing::Chats)
                .await
                .expect("list")
        ),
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
        order(
            threads::list(&pool, None, Listing::Chats)
                .await
                .expect("list")
        ),
        vec![new]
    );
    assert_eq!(
        order(
            threads::list(&pool, None, Listing::Archived)
                .await
                .expect("archived")
        ),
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

#[tokio::test]
async fn a_wrong_mark_and_its_words_stay_on_the_turn_until_taken_back() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Queues").await.expect("create");
    let run = turn(&pool, thread, "first?", "an answer", Ending::Finished).await;

    assert!(
        threads::flag_wrong(&pool, run, Some(" It missed the ABA bug "))
            .await
            .expect("flag")
    );
    let (_, turns) = threads::get(&pool, thread)
        .await
        .expect("get")
        .expect("thread");
    assert!(turns[0].flagged);
    assert_eq!(turns[0].flag_note, "It missed the ABA bug");

    assert!(threads::flag_wrong(&pool, run, None).await.expect("unflag"));
    let (_, turns) = threads::get(&pool, thread)
        .await
        .expect("get")
        .expect("thread");
    assert!(!turns[0].flagged);
    assert_eq!(turns[0].flag_note, "");

    assert!(
        !threads::flag_wrong(&pool, Uuid::now_v7(), Some("x"))
            .await
            .expect("unknown run")
    );
}

#[tokio::test]
async fn a_deleted_conversation_leaves_every_list_comes_back_on_undo_and_is_purged_after_its_days()
{
    let pool = fresh_database().await;
    let gone = threads::create(&pool, "Digest timing")
        .await
        .expect("create");
    turn(
        &pool,
        gone,
        "When?",
        "Send it on Monday mornings.",
        Ending::Finished,
    )
    .await;
    let kept = threads::create(&pool, "Covers").await.expect("create");

    let delete = |value| Patch {
        deleted: Some(value),
        ..Patch::default()
    };
    assert!(
        threads::update(&pool, gone, delete(true))
            .await
            .expect("delete")
    );

    let titles =
        |rows: Vec<threads::ThreadRow>| rows.into_iter().map(|r| r.title).collect::<Vec<_>>();
    assert_eq!(
        titles(
            threads::list(&pool, None, Listing::Chats)
                .await
                .expect("chats")
        ),
        vec!["Covers"]
    );
    assert_eq!(
        titles(
            threads::list(&pool, None, Listing::Deleted)
                .await
                .expect("deleted")
        ),
        vec!["Digest timing"]
    );
    assert!(
        !threads::exists(&pool, gone).await.expect("exists"),
        "a deleted thread cannot be continued"
    );
    assert!(threads::get(&pool, gone).await.expect("get").is_none());

    assert!(
        threads::update(&pool, gone, delete(false))
            .await
            .expect("undo")
    );
    assert_eq!(
        threads::list(&pool, None, Listing::Chats)
            .await
            .expect("chats")
            .len(),
        2
    );

    threads::update(&pool, gone, delete(true))
        .await
        .expect("delete again");
    assert_eq!(
        threads::purge_deleted(&pool, 30).await.expect("too early"),
        0
    );
    sqlx::query("update agent_threads set deleted_at = now() - interval '31 days' where id = $1")
        .bind(gone)
        .execute(&pool)
        .await
        .expect("age it");
    assert_eq!(threads::purge_deleted(&pool, 30).await.expect("purge"), 1);
    assert!(
        threads::list(&pool, None, Listing::Deleted)
            .await
            .expect("deleted")
            .is_empty()
    );
    assert!(threads::exists(&pool, kept).await.expect("exists"));
}

#[tokio::test]
async fn a_row_shows_the_start_of_the_last_answer_and_the_words_around_a_search_match() {
    let pool = fresh_database().await;
    let id = threads::create(&pool, "Weekly send").await.expect("create");
    turn(
        &pool,
        id,
        "When should the digest go out?",
        "Monday morning works best for a weekly digest.",
        Ending::Finished,
    )
    .await;
    turn(
        &pool,
        id,
        "And the subject line?",
        "Keep it\n  under six words.",
        Ending::Finished,
    )
    .await;

    let rows = threads::list(&pool, None, Listing::Chats)
        .await
        .expect("list");
    assert_eq!(
        rows[0].preview, "Keep it under six words.",
        "whitespace is folded"
    );
    assert!(rows[0].hit.is_none());

    let rows = threads::list(&pool, Some("MONDAY"), Listing::Chats)
        .await
        .expect("search");
    let hit = rows[0].hit.as_deref().expect("a hit");
    assert!(hit.contains("Monday morning"), "{hit}");

    let rows = threads::list(&pool, Some("weekly send"), Listing::Chats)
        .await
        .expect("title search");
    assert_eq!(rows.len(), 1);
    assert!(rows[0].hit.is_none(), "only the title matched");
}

/// Writes a numbered summary and keeps what it was asked.
#[derive(Default)]
struct Summariser {
    asked: Mutex<Vec<String>>,
}

impl TextModel for Summariser {
    async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
        let mut asked = self.asked.lock().expect("lock");
        asked.push(request.messages[1].content.clone());
        Ok(ModelAnswer {
            text: format!("summary {}", asked.len()),
            usage: AiUsage::default(),
        })
    }
}

#[tokio::test]
async fn a_long_conversation_keeps_its_beginning_and_a_summary_in_place_of_old_turns() {
    let pool = fresh_database().await;
    let thread = threads::create(&pool, "Queues").await.expect("create");
    let model = Summariser::default();
    let long = "x".repeat(2_000);
    for n in 0..5 {
        turn(
            &pool,
            thread,
            &format!("question {n}"),
            &long,
            Ending::Finished,
        )
        .await;
    }
    assert!(
        !context::compact(&pool, &model, thread)
            .await
            .expect("compact"),
        "one older turn is not worth a model call"
    );
    for n in 5..8 {
        turn(
            &pool,
            thread,
            &format!("question {n}"),
            &long,
            Ending::Finished,
        )
        .await;
    }

    assert!(
        context::compact(&pool, &model, thread)
            .await
            .expect("compact")
    );
    let shown = context::assemble(&pool, thread).await.expect("context");

    assert_eq!(
        shown.turns.len(),
        5,
        "what is pinned and the four newest turns"
    );
    assert!(shown.turns[0].1.contains("began with: question 0"));
    assert!(shown.turns[0].1.contains("summary 1"));
    assert_eq!(shown.turns[1].0, "question 4");

    for n in 8..11 {
        turn(
            &pool,
            thread,
            &format!("question {n}"),
            &long,
            Ending::Finished,
        )
        .await;
    }
    assert!(
        context::compact(&pool, &model, thread)
            .await
            .expect("compact")
    );
    let asked = model.asked.lock().expect("lock").clone();
    assert!(
        asked[1].contains("summary 1"),
        "the next summary builds on the last"
    );
    assert!(
        !asked[1].contains("question 3"),
        "a turn is summarised once"
    );
}
