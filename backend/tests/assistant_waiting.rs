//! Messages that wait to be started, and copied conversations, against a real Postgres (docs/AGENT-PLAN.md §41, §54).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use genuine_dev::infra::agent::findings::TookIn;
use genuine_dev::infra::agent::pinned_answers::{self, Pinned};
use genuine_dev::infra::agent::threads::{self, Asked, Ending, Patch, Place};
use genuine_dev::infra::agent::waiting::{self, MOST_WAITING, TakenBack};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

async fn answered(pool: &PgPool, thread: Uuid, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(pool), thread, run, prompt)
        .await
        .expect("begin");
    threads::end_turn(
        &stores(pool),
        run,
        "an answer",
        Ending::Finished,
        &TookIn::default(),
    )
    .await
    .expect("end");
    run
}

/// Leaves `prompt` waiting in `thread` and returns the run it will start.
async fn leave(pool: &PgPool, thread: Uuid, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    let request = json!({ "prompt": prompt, "thread": null });
    assert!(
        waiting::add(pool, run, Uuid::now_v7(), thread, &request)
            .await
            .expect("add")
    );
    run
}

/// The messages that could start if there were room.
async fn ready(pool: &PgPool) -> Vec<Uuid> {
    let line = waiting::line(pool).await.expect("line");
    line.into_iter()
        .filter(|one| one.ready())
        .map(|one| one.run_id)
        .collect()
}

async fn prompts(pool: &PgPool, thread: Uuid) -> Vec<String> {
    let (_, turns) = threads::get(pool, &stores(pool), thread)
        .await
        .expect("get")
        .expect("a conversation");
    turns.into_iter().map(|turn| turn.prompt).collect()
}

#[tokio::test]
async fn a_message_starts_after_its_own_conversation_and_beside_the_others() {
    let pool = fresh_database().await;
    let busy = threads::create(&stores(&pool), "busy")
        .await
        .expect("thread");
    let running = Uuid::now_v7();
    threads::begin_turn(&stores(&pool), busy, running, "first")
        .await
        .expect("begin");
    let second = leave(&pool, busy, "second").await;
    let third = leave(&pool, busy, "third").await;
    let free = threads::create(&stores(&pool), "free")
        .await
        .expect("thread");
    let other = leave(&pool, free, "other").await;

    assert_eq!(
        ready(&pool).await,
        [other],
        "`busy` is still being answered"
    );
    threads::end_turn(
        &stores(&pool),
        running,
        "done",
        Ending::Finished,
        &TookIn::default(),
    )
    .await
    .expect("end");
    assert_eq!(ready(&pool).await, [second, other], "one at a time");

    let (_, request) = waiting::claim(&pool, second)
        .await
        .expect("claim")
        .expect("it waits");
    assert_eq!(request["thread"], json!(busy), "it names its conversation");
    assert!(
        waiting::claim(&pool, second)
            .await
            .expect("claim")
            .is_none(),
        "a second server leaves it alone"
    );
    assert_eq!(
        waiting::take_back(&pool, &stores(&pool), second)
            .await
            .expect("take back"),
        TakenBack::Started
    );
    waiting::fail(&pool, second, "the assistant is switched off")
        .await
        .expect("fail");
    assert_eq!(
        ready(&pool).await,
        [other],
        "the third was written to follow the second"
    );
    assert_eq!(
        waiting::take_back(&pool, &stores(&pool), second)
            .await
            .expect("take back"),
        TakenBack::Yes
    );
    assert_eq!(ready(&pool).await, [third, other]);
}

#[tokio::test]
async fn a_paused_conversation_holds_what_waits_in_it_until_it_goes_on() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "one")
        .await
        .expect("thread");
    let run = leave(&pool, thread, "draw it").await;
    threads::set_paused(&stores(&pool), thread, true)
        .await
        .expect("pause");
    assert!(ready(&pool).await.is_empty());
    threads::set_paused(&stores(&pool), thread, false)
        .await
        .expect("go on");
    assert_eq!(ready(&pool).await, [run]);
}

#[tokio::test]
async fn deleting_a_conversation_keeps_the_words_but_never_sends_them_later() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "one")
        .await
        .expect("thread");
    answered(&pool, thread, "first").await;
    leave(&pool, thread, "draw it").await;
    for deleted in [true, false] {
        let patch = Patch {
            deleted: Some(deleted),
            ..Patch::default()
        };
        threads::update(&pool, &stores(&pool), thread, patch)
            .await
            .expect("patch");
        assert!(ready(&pool).await.is_empty());
    }
    let left = waiting::of_thread(&pool, thread).await.expect("waiting");
    assert_eq!(left[0].text, "draw it");
    assert!(left[0].problem.is_some());
}

#[tokio::test]
async fn taking_back_a_first_message_takes_the_conversation_opened_for_it() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "one")
        .await
        .expect("thread");
    let run = leave(&pool, thread, "draw it").await;
    waiting::take_back(&pool, &stores(&pool), run)
        .await
        .expect("take back");
    assert!(
        !threads::exists(&stores(&pool), thread)
            .await
            .expect("exists")
    );
}

#[tokio::test]
async fn the_line_has_an_end() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "one")
        .await
        .expect("thread");
    for _ in 0..MOST_WAITING {
        leave(&pool, thread, "again").await;
    }
    let request = json!({ "prompt": "one too many" });
    assert!(
        !waiting::add(&pool, Uuid::now_v7(), Uuid::now_v7(), thread, &request)
            .await
            .expect("add")
    );
}

#[tokio::test]
async fn a_copy_shares_the_turns_so_far_and_then_goes_its_own_way() {
    let pool = fresh_database().await;
    let original = threads::create(&stores(&pool), "queues")
        .await
        .expect("thread");
    answered(&pool, original, "one").await;
    let two = answered(&pool, original, "two").await;
    threads::begin_turn(
        &stores(&pool),
        original,
        Uuid::now_v7(),
        "still being answered",
    )
    .await
    .expect("begin");

    let copy = threads::copy(&stores(&pool), original)
        .await
        .expect("copy")
        .expect("something to go on from");
    assert_eq!(prompts(&pool, copy).await, ["one", "two"]);
    answered(&pool, copy, "three, in the copy").await;
    assert_eq!(
        prompts(&pool, copy).await,
        ["one", "two", "three, in the copy"]
    );
    assert_eq!(
        prompts(&pool, original).await,
        ["one", "two", "still being answered"]
    );

    // A question of before the copy can be asked again in it, and shown both ways, without touching the original.
    let before = threads::turn_before(&stores(&pool), copy, Place::InsteadOf(two))
        .await
        .expect("place")
        .expect("it is a turn of the copy");
    let reworded = Uuid::now_v7();
    threads::begin_turn_after(
        &stores(&pool),
        copy,
        reworded,
        before,
        Asked::of("two, reworded"),
    )
    .await
    .expect("begin");
    assert_eq!(prompts(&pool, copy).await, ["one", "two, reworded"]);
    assert!(
        threads::show(&stores(&pool), copy, two)
            .await
            .expect("show")
    );
    assert_eq!(
        prompts(&pool, copy).await,
        ["one", "two", "three, in the copy"],
        "the way it had gone, not the original's"
    );
    let (_, turns) = threads::get(&pool, &stores(&pool), original)
        .await
        .expect("get")
        .expect("it");
    assert_eq!(turns[1].versions, [two], "the original has one way");
}

#[tokio::test]
async fn a_copy_outlives_the_conversation_it_came_from() {
    let pool = fresh_database().await;
    let original = threads::create(&stores(&pool), "queues")
        .await
        .expect("thread");
    answered(&pool, original, "one").await;
    let copy = threads::copy(&stores(&pool), original)
        .await
        .expect("copy")
        .expect("a copy");
    answered(&pool, original, "only in the original").await;
    sqlx::query("update agent_threads set deleted_at = now() - interval '40 days' where id = $1")
        .bind(original)
        .execute(&pool)
        .await
        .expect("delete");
    assert_eq!(
        threads::purge_deleted(&stores(&pool), 30)
            .await
            .expect("purge"),
        1
    );
    assert_eq!(prompts(&pool, copy).await, ["one"]);
}

#[tokio::test]
async fn a_pinned_question_shows_its_newest_answer_and_is_one_card_whatever_version_was_pinned() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "links")
        .await
        .expect("thread");
    let first = answered(&pool, thread, "Which links are broken?").await;
    answered(&pool, thread, "And which post has the most?").await;
    assert_eq!(
        pinned_answers::pin(&pool, first).await.expect("pin"),
        Some(Pinned {
            run: first,
            added: true
        })
    );

    let again = Uuid::now_v7();
    threads::begin_turn_after(
        &stores(&pool),
        thread,
        again,
        None,
        Asked::of("Which links are broken?"),
    )
    .await
    .expect("begin");
    let card = &pinned_answers::list(&pool).await.expect("list")[0];
    assert!(card.asking);
    assert_eq!(card.answer, "an answer");

    threads::end_turn(
        &stores(&pool),
        again,
        "none now",
        Ending::Finished,
        &TookIn::default(),
    )
    .await
    .expect("end");
    assert_eq!(
        pinned_answers::pin(&pool, again).await.expect("pin"),
        Some(Pinned {
            run: first,
            added: false
        })
    );
    let cards = pinned_answers::list(&pool).await.expect("list");
    assert_eq!(cards.len(), 1);
    assert_eq!(
        (cards[0].answer.as_str(), cards[0].asking),
        ("none now", false)
    );
}

#[tokio::test]
async fn a_pinned_question_says_why_it_was_not_asked_again_until_the_next_try() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "links")
        .await
        .expect("thread");
    let pinned = answered(&pool, thread, "Which links are broken?").await;
    pinned_answers::pin(&pool, pinned).await.expect("pin");
    let tried = Uuid::now_v7();
    let request =
        json!({ "prompt": "Which links are broken?", "thread": thread, "instead_of": pinned });
    waiting::add(&pool, tried, Uuid::now_v7(), thread, &request)
        .await
        .expect("add");
    assert!(pinned_answers::list(&pool).await.expect("list")[0].asking);

    let pause = |paused| {
        let pool = &pool;
        async move {
            threads::set_paused(&stores(pool), thread, paused)
                .await
                .expect("pause")
        }
    };
    pause(true).await;
    assert!(pinned_answers::list(&pool).await.expect("list")[0].paused);
    pause(false).await;

    waiting::fail(&pool, tried, "No model is chosen.")
        .await
        .expect("failed");
    let card = &pinned_answers::list(&pool).await.expect("list")[0];
    assert_eq!(
        (card.asking, card.problem.as_deref()),
        (false, Some("No model is chosen."))
    );

    pinned_answers::forget_failed_tries(&pool, pinned)
        .await
        .expect("forget");
    assert_eq!(
        pinned_answers::list(&pool).await.expect("list")[0].problem,
        None
    );
}

#[tokio::test]
async fn an_answer_still_being_written_is_not_pinned() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "links")
        .await
        .expect("thread");
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(&pool), thread, run, "Which links are broken?")
        .await
        .expect("begin");
    assert_eq!(pinned_answers::pin(&pool, run).await.expect("pin"), None);
}
