//! The assistant's conversations against a real Postgres (migration 0082).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_ports::stores::TurnState;
use agent_testkit::conformance;
use std::sync::Mutex;

use genuine_dev::app::ports::{
    AiRequest, AiUsage, Embedded, EmbeddingProvider, ModelAnswer, TextModel,
};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::answer_ratings::{self, Rating, Reason};
use genuine_dev::infra::agent::context;
use genuine_dev::infra::agent::findings::{Finding, TookIn};
use genuine_dev::infra::agent::given::LeftOut;
use genuine_dev::infra::agent::memory;
use genuine_dev::infra::agent::memory_scope::Scope;
use genuine_dev::infra::agent::reply::{self, Reply};
use genuine_dev::infra::agent::thread_clear::{self, Holds, Parts};
use genuine_dev::infra::agent::thread_search::{self, Has, Search};
use genuine_dev::infra::agent::threads::{self, Asked, Ending, Listing, Patch, Place};
use genuine_dev::infra::agent::turn_search;
use genuine_dev::infra::retrieval::{Meaning, QueryEmbedder};
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

async fn turn(pool: &PgPool, thread: Uuid, prompt: &str, answer: &str, ending: Ending) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(pool), thread, run, prompt)
        .await
        .expect("begin");
    threads::end_turn(&stores(pool), run, answer, ending, &TookIn::default())
        .await
        .expect("end");
    run
}

/// The run of the turn the conversation now ends at.
async fn tip(pool: &PgPool, thread: Uuid) -> Uuid {
    threads::turn_before(&stores(pool), thread, Place::End)
        .await
        .expect("tip")
        .flatten()
        .expect("a turn")
}

/// What the next question at the end of the conversation would be shown.
async fn seen(pool: &PgPool, thread: Uuid) -> context::Carried {
    let last = tip(pool, thread).await;
    context::assemble(&stores(pool), thread, Some(last), &LeftOut::default())
        .await
        .expect("context")
}

/// Asks `prompt` at `place` and answers it.
async fn turn_at(pool: &PgPool, thread: Uuid, place: Place, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    let before = threads::turn_before(&stores(pool), thread, place)
        .await
        .expect("place")
        .expect("the turn is in this conversation");
    threads::begin_turn_after(&stores(pool), thread, run, before, Asked::of(prompt))
        .await
        .expect("begin");
    threads::end_turn(
        &stores(pool),
        run,
        &format!("{prompt} answered"),
        Ending::Finished,
        &TookIn::default(),
    )
    .await
    .expect("end");
    run
}

async fn questions(pool: &PgPool, thread: Uuid) -> Vec<String> {
    let (_, turns) = threads::get(pool, &stores(pool), thread)
        .await
        .expect("get")
        .expect("exists");
    turns.into_iter().map(|turn| turn.prompt).collect()
}

#[tokio::test]
async fn asking_again_in_the_place_of_a_turn_keeps_the_way_it_leaves() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    turn_at(&pool, thread, Place::End, "one").await;
    let second = turn_at(&pool, thread, Place::End, "two").await;
    turn_at(&pool, thread, Place::End, "three").await;

    let reworded = turn_at(&pool, thread, Place::InsteadOf(second), "two, reworded").await;

    assert_eq!(questions(&pool, thread).await, ["one", "two, reworded"]);
    let shown: Vec<String> = seen(&pool, thread)
        .await
        .turns
        .into_iter()
        .map(|t| t.0)
        .collect();
    assert_eq!(
        shown,
        ["one", "two, reworded"],
        "the model reads only this way"
    );
    let (_, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("exists");
    assert_eq!(turns[1].versions, [second, reworded]);

    assert!(
        threads::show(&stores(&pool), thread, second)
            .await
            .expect("show")
    );
    assert_eq!(
        questions(&pool, thread).await,
        ["one", "two", "three"],
        "back to its newest turn"
    );
}

#[tokio::test]
async fn the_ways_from_a_turn_come_side_by_side_each_with_what_followed_it() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    turn_at(&pool, thread, Place::End, "one").await;
    let second = turn_at(&pool, thread, Place::End, "two").await;
    turn_at(&pool, thread, Place::End, "three").await;
    let reworded = turn_at(&pool, thread, Place::InsteadOf(second), "two, reworded").await;

    let asked = |ways: Vec<threads::Way>| -> Vec<(Uuid, Vec<String>)> {
        ways.into_iter()
            .map(|way| {
                let prompts = way.turns.into_iter().map(|turn| turn.prompt).collect();
                (way.run_id, prompts)
            })
            .collect()
    };
    let ways = threads::ways(&pool, &stores(&pool), thread, reworded)
        .await
        .expect("ways");
    assert_eq!(
        asked(ways),
        [
            (second, vec!["two".to_owned(), "three".to_owned()]),
            (reworded, vec!["two, reworded".to_owned()]),
        ]
    );
    assert_eq!(
        questions(&pool, thread).await,
        ["one", "two, reworded"],
        "looking at them moves nothing"
    );

    let other = threads::create(&stores(&pool), "Other")
        .await
        .expect("create");
    let none = threads::ways(&pool, &stores(&pool), other, second)
        .await
        .expect("ways");
    assert!(none.is_empty(), "not a turn of that conversation");
}

#[tokio::test]
async fn a_first_question_can_be_asked_again_and_another_conversations_turn_cannot_be_a_place() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    let first = turn_at(&pool, thread, Place::End, "one").await;
    turn_at(&pool, thread, Place::InsteadOf(first), "one, reworded").await;
    assert_eq!(questions(&pool, thread).await, ["one, reworded"]);

    let other = threads::create(&stores(&pool), "Other")
        .await
        .expect("create");
    let place = threads::turn_before(&stores(&pool), other, Place::After(first)).await;
    assert_eq!(place.expect("place"), None);
    assert!(
        !threads::show(&stores(&pool), other, first)
            .await
            .expect("show")
    );
}

#[tokio::test]
async fn a_summary_of_one_way_is_not_shown_on_another() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    let first = turn_at(&pool, thread, Place::End, "one").await;
    let second = turn_at(&pool, thread, Place::End, "two").await;
    sqlx::query(
        "update agent_threads set summary = 'They chose tagged pointers.',
             summary_through = (select created_at from agent_thread_turns where run_id = $2) where id = $1",
    )
    .bind(thread)
    .bind(second)
    .execute(&pool)
    .await
    .expect("summary");
    turn_at(&pool, thread, Place::End, "three").await;
    assert!(
        seen(&pool, thread).await.turns[0]
            .1
            .contains("tagged pointers")
    );

    turn_at(&pool, thread, Place::After(first), "another way").await;

    let shown = seen(&pool, thread).await.turns;
    assert!(
        shown
            .iter()
            .all(|(_, answer)| !answer.contains("tagged pointers"))
    );
    assert_eq!(shown[0].0, "one", "what the summary covered is read again");
}

#[tokio::test]
async fn a_conversation_that_held_outside_words_stays_marked_whichever_way_it_goes() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queue")
        .await
        .expect("create");
    let first = turn_at(&pool, thread, Place::End, "one").await;
    assert!(!seen(&pool, thread).await.outside_text);
    let read = turn_at(&pool, thread, Place::End, "read this page").await;
    let strangers = TookIn {
        outside_text: true,
        covers: vec!["wal".to_owned()],
        ..TookIn::default()
    };
    threads::end_turn(
        &stores(&pool),
        read,
        "It says…",
        Ending::Finished,
        &strangers,
    )
    .await
    .expect("end");
    let (_, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("exists");
    assert_eq!(turns[1].covers, ["wal"], "its cover card comes back");

    turn_at(&pool, thread, Place::After(first), "another way").await;

    let shown = seen(&pool, thread).await;
    assert_eq!(shown.turns.len(), 2, "only the way it goes now");
    assert!(shown.outside_text);
}

#[tokio::test]
async fn what_the_owner_left_out_is_not_given_to_the_model() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Findings")
        .await
        .expect("create");
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(&pool), thread, run, "which posts mention WAL?")
        .await
        .expect("begin");
    let found = TookIn {
        findings: vec![Finding {
            tool: "admin.find".into(),
            found: r#"{"posts":["raft"]}"#.into(),
        }],
        ..TookIn::default()
    };
    threads::end_turn(&stores(&pool), run, "Two posts.", Ending::Finished, &found)
        .await
        .expect("end");
    let with = |names: &[&str]| {
        let names: Vec<String> = names.iter().map(|name| (*name).to_owned()).collect();
        let pool = pool.clone();
        async move {
            context::assemble(
                &stores(&pool),
                thread,
                Some(run),
                &LeftOut::from_names(&names),
            )
            .await
            .expect("context")
        }
    };

    assert_eq!(
        with(&[]).await.given.len(),
        2,
        "the turns, and what tools found"
    );
    let without_found = with(&["found"]).await;
    assert_eq!(without_found.turns[0].1, "Two posts.");
    assert_eq!(with(&["earlier"]).await, context::Carried::default());
}

#[tokio::test]
async fn a_thread_remembers_only_finished_turns_oldest_first() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    turn(&pool, thread, "first?", "first answer", Ending::Finished).await;
    turn(&pool, thread, "stopped?", "half an ans", Ending::Stopped).await;
    turn(&pool, thread, "second?", "second answer", Ending::Finished).await;

    let context = seen(&pool, thread).await;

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
    let going = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    let tip_before = Some(turn(&pool, going, "first?", "first answer", Ending::Finished).await);
    let opened = threads::create(&stores(&pool), "Busy")
        .await
        .expect("create");
    let (refused, refused_first) = (Uuid::now_v7(), Uuid::now_v7());
    threads::begin_turn(&stores(&pool), going, refused, "again?")
        .await
        .expect("begin");
    threads::begin_turn(&stores(&pool), opened, refused_first, "hello?")
        .await
        .expect("begin");

    threads::withdraw_turn(&stores(&pool), refused, None, tip_before)
        .await
        .expect("withdraw");
    threads::withdraw_turn(&stores(&pool), refused_first, Some(opened), None)
        .await
        .expect("withdraw");

    let (_, turns) = threads::get(&pool, &stores(&pool), going)
        .await
        .expect("get")
        .expect("the conversation stays");
    assert_eq!(turns.len(), 1);
    assert!(
        !threads::exists(&stores(&pool), opened)
            .await
            .expect("exists")
    );
}

#[tokio::test]
async fn a_follow_up_is_shown_what_the_tools_found_in_the_turn_before() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Findings")
        .await
        .expect("create");
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(&pool), thread, run, "which posts mention WAL?")
        .await
        .expect("begin");
    let found = TookIn {
        findings: vec![Finding {
            tool: "admin.find".into(),
            found: r#"{"posts":["wal","raft"]}"#.into(),
        }],
        ..TookIn::default()
    };
    threads::end_turn(&stores(&pool), run, "Two posts.", Ending::Finished, &found)
        .await
        .expect("end");

    let context = seen(&pool, thread).await;

    assert!(context.turns[0].1.starts_with("Two posts."));
    assert!(context.turns[0].1.contains("raft"));
}

#[tokio::test]
async fn a_turn_still_running_shows_no_answer_yet() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Live")
        .await
        .expect("create");
    threads::begin_turn(&stores(&pool), thread, Uuid::now_v7(), "going?")
        .await
        .expect("begin");

    let (head, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("exists");

    assert_eq!(head.turns, 1);
    assert_eq!(turns[0].status, TurnState::Running);
    assert!(turns[0].answer.is_none());
}

#[tokio::test]
async fn a_turn_says_whether_its_run_changed_anything() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Edits")
        .await
        .expect("create");
    turn(&pool, thread, "read it", "read", Ending::Finished).await;
    let edited = turn(&pool, thread, "fix it", "fixed", Ending::Finished).await;
    sqlx::query(
        "insert into action_journal (id, run_id, actor, tool, target_kind, target_id, before, after, state) \
         values ($1, $2, 'assistant', 'docs.replace', 'document', 'epochs', '{}', '{}', 'applied')",
    )
    .bind(Uuid::now_v7())
    .bind(edited)
    .execute(&pool)
    .await
    .expect("change");

    let (_, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("exists");

    assert_eq!(
        turns.iter().map(|turn| turn.changed).collect::<Vec<_>>(),
        [false, true]
    );
}

#[tokio::test]
async fn search_finds_words_in_title_question_or_answer_and_takes_wildcards_literally() {
    let pool = fresh_database().await;
    let a = threads::create(&stores(&pool), "Lock-free queues")
        .await
        .expect("a");
    let b = threads::create(&stores(&pool), "Cover ideas")
        .await
        .expect("b");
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
        ids(
            threads::list(&pool, &stores(&pool), Some("queues"), Listing::Chats)
                .await
                .expect("title")
        ),
        vec![a]
    );
    assert_eq!(
        ids(
            threads::list(&pool, &stores(&pool), Some("tagged"), Listing::Chats)
                .await
                .expect("answer")
        ),
        vec![b]
    );
    assert_eq!(
        ids(
            threads::list(&pool, &stores(&pool), Some("aba"), Listing::Chats)
                .await
                .expect("question")
        ),
        vec![b]
    );
    assert_eq!(
        ids(
            threads::list(&pool, &stores(&pool), Some("50%"), Listing::Chats)
                .await
                .expect("percent")
        ),
        vec![b]
    );
    assert!(
        threads::list(&pool, &stores(&pool), Some("%"), Listing::Chats)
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
    let old = threads::create(&stores(&pool), "old").await.expect("old");
    let new = threads::create(&stores(&pool), "new").await.expect("new");
    turn(&pool, new, "q", "a", Ending::Finished).await;

    let order = |rows: Vec<threads::ThreadRow>| rows.into_iter().map(|r| r.id).collect::<Vec<_>>();
    assert_eq!(
        order(
            threads::list(&pool, &stores(&pool), None, Listing::Chats)
                .await
                .expect("list")
        ),
        vec![new, old]
    );

    threads::update(
        &pool,
        &stores(&pool),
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
            threads::list(&pool, &stores(&pool), None, Listing::Chats)
                .await
                .expect("list")
        ),
        vec![old, new]
    );

    threads::update(
        &pool,
        &stores(&pool),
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
            threads::list(&pool, &stores(&pool), None, Listing::Chats)
                .await
                .expect("list")
        ),
        vec![new]
    );
    assert_eq!(
        order(
            threads::list(&pool, &stores(&pool), None, Listing::Archived)
                .await
                .expect("archived")
        ),
        vec![old]
    );

    threads::update(
        &pool,
        &stores(&pool),
        old,
        Patch {
            archived: Some(false),
            title: Some("  renamed  ".into()),
            ..Patch::default()
        },
    )
    .await
    .expect("restore");
    let (head, _) = threads::get(&pool, &stores(&pool), old)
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
        &stores(&pool),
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

/// A search with no embedding model set up.
async fn by_words(pool: &PgPool, query: &str) -> Vec<turn_search::Found> {
    turn_search::search(
        &*stores(pool).turns,
        query,
        5,
        None::<&QueryEmbedder<Topics>>,
    )
    .await
    .expect("search")
    .turns
}

/// A stand-in embedder: a text lands on the axis of the first topic whose word it holds.
struct Topics;

const AXES: [&[&str]; 2] = [&["newsletter", "digest", "email"], &["cover", "palette"]];

fn vector_of(text: &str) -> Vec<f32> {
    let lower = text.to_lowercase();
    let axis = AXES
        .iter()
        .position(|words| words.iter().any(|word| lower.contains(word)))
        .unwrap_or(1023);
    let mut vector = vec![0.0_f32; 1024];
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

fn embedder(model: &str) -> QueryEmbedder<Topics> {
    QueryEmbedder {
        provider: Topics,
        model: model.to_owned(),
    }
}

#[tokio::test]
async fn a_past_turn_is_found_by_meaning_and_leaves_with_its_conversation() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Cadence")
        .await
        .expect("create");
    let run = turn(
        &pool,
        thread,
        "When does the digest go out?",
        "Mondays.",
        Ending::Finished,
    )
    .await;
    turn(&pool, thread, "The digest again", "half", Ending::Stopped).await;
    let embedded = turn_search::embed_pending(&*stores(&pool).turns, &embedder("m"))
        .await
        .expect("embed");
    let again = turn_search::embed_pending(&*stores(&pool).turns, &embedder("m"))
        .await
        .expect("embed");
    let ask = "How often do I email subscribers?";

    let words_only = by_words(&pool, ask).await;
    let near = embedder("m");
    let meant = turn_search::search(&*stores(&pool).turns, ask, 5, Some(&near))
        .await
        .expect("search");
    let off_topic = turn_search::search(&*stores(&pool).turns, "compilers", 5, Some(&near))
        .await
        .expect("search");
    let quoted = turn_search::search(
        &*stores(&pool).turns,
        "\"email subscribers\"",
        5,
        Some(&near),
    )
    .await
    .expect("search");
    let other = embedder("another-model");
    let other_model = turn_search::search(&*stores(&pool).turns, ask, 5, Some(&other))
        .await
        .expect("search");

    assert_eq!((embedded, again), (1, 0), "a stopped turn is not embedded");
    assert!(words_only.is_empty());
    assert_eq!(meant.turns.iter().map(|t| t.run).collect::<Vec<_>>(), [run]);
    assert_eq!(meant.meaning, Meaning::Used);
    assert!(off_topic.turns.is_empty() && quoted.turns.is_empty());
    assert!(
        other_model.turns.is_empty(),
        "vectors of two models are never compared"
    );

    let patch = Patch {
        deleted: Some(true),
        ..Patch::default()
    };
    threads::update(&pool, &stores(&pool), thread, patch)
        .await
        .expect("delete");
    let deleted = turn_search::search(&*stores(&pool).turns, ask, 5, Some(&near))
        .await
        .expect("search");
    assert!(deleted.turns.is_empty());
    sqlx::query("update agent_threads set deleted_at = now() - interval '31 days'")
        .execute(&pool)
        .await
        .expect("backdate");
    threads::purge_deleted(&stores(&pool), 30)
        .await
        .expect("purge");
    assert_eq!(
        count(&pool, "select count(*) from agent_turn_vectors").await,
        0
    );
}

#[tokio::test]
async fn a_past_conversation_is_found_by_what_was_said_and_a_stopped_turn_is_not() {
    let pool = fresh_database().await;
    let newsletter = threads::create(&stores(&pool), "Newsletter")
        .await
        .expect("create");
    let other = threads::create(&stores(&pool), "Covers")
        .await
        .expect("create");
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

    let found = by_words(&pool, "newsletter digest monday").await;
    let as_asked = by_words(&pool, "what did we say about the newsletter").await;
    let none = by_words(&pool, "   ").await;
    let left_out = by_words(&pool, "digest -monday").await;

    assert_eq!(found.len(), 1);
    assert_eq!((found[0].run, found[0].thread), (kept, newsletter));
    assert_eq!(found[0].title, "Newsletter");
    assert!(found[0].answer.contains("[Monday]"), "{}", found[0].answer);
    assert_eq!(as_asked.len(), 1, "a question need not match word for word");
    assert!(none.is_empty());
    assert!(
        left_out.is_empty(),
        "a word marked with - is left out of the match"
    );
}

#[tokio::test]
async fn a_wrong_mark_and_its_words_stay_on_the_turn_until_taken_back() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    let run = turn(&pool, thread, "first?", "an answer", Ending::Finished).await;

    assert!(
        threads::flag_wrong(&stores(&pool), run, Some(" It missed the ABA bug "))
            .await
            .expect("flag")
    );
    let (_, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("thread");
    let rating = turns[0].rating.as_ref().expect("rated");
    assert_eq!(rating.reason, Some(Reason::Wrong));
    assert_eq!(rating.note, "It missed the ABA bug");

    assert!(
        threads::flag_wrong(&stores(&pool), run, None)
            .await
            .expect("unflag")
    );
    let (_, turns) = threads::get(&pool, &stores(&pool), thread)
        .await
        .expect("get")
        .expect("thread");
    assert_eq!(turns[0].rating, None);

    assert!(
        !threads::flag_wrong(&stores(&pool), Uuid::now_v7(), Some("x"))
            .await
            .expect("unknown run")
    );
}

#[tokio::test]
async fn a_deleted_conversation_leaves_every_list_comes_back_on_undo_and_is_purged_after_its_days()
{
    let pool = fresh_database().await;
    let gone = threads::create(&stores(&pool), "Digest timing")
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
    let kept = threads::create(&stores(&pool), "Covers")
        .await
        .expect("create");

    let delete = |value| Patch {
        deleted: Some(value),
        ..Patch::default()
    };
    assert!(
        threads::update(&pool, &stores(&pool), gone, delete(true))
            .await
            .expect("delete")
    );

    let titles =
        |rows: Vec<threads::ThreadRow>| rows.into_iter().map(|r| r.title).collect::<Vec<_>>();
    assert_eq!(
        titles(
            threads::list(&pool, &stores(&pool), None, Listing::Chats)
                .await
                .expect("chats")
        ),
        vec!["Covers"]
    );
    assert_eq!(
        titles(
            threads::list(&pool, &stores(&pool), None, Listing::Deleted)
                .await
                .expect("deleted")
        ),
        vec!["Digest timing"]
    );
    assert!(
        !threads::exists(&stores(&pool), gone).await.expect("exists"),
        "a deleted thread cannot be continued"
    );
    assert!(
        threads::get(&pool, &stores(&pool), gone)
            .await
            .expect("get")
            .is_none()
    );

    assert!(
        threads::update(&pool, &stores(&pool), gone, delete(false))
            .await
            .expect("undo")
    );
    assert_eq!(
        threads::list(&pool, &stores(&pool), None, Listing::Chats)
            .await
            .expect("chats")
            .len(),
        2
    );

    threads::update(&pool, &stores(&pool), gone, delete(true))
        .await
        .expect("delete again");
    assert_eq!(
        threads::purge_deleted(&stores(&pool), 30)
            .await
            .expect("too early"),
        0
    );
    sqlx::query("update agent_threads set deleted_at = now() - interval '31 days' where id = $1")
        .bind(gone)
        .execute(&pool)
        .await
        .expect("age it");
    assert_eq!(
        threads::purge_deleted(&stores(&pool), 30)
            .await
            .expect("purge"),
        1
    );
    assert!(
        threads::list(&pool, &stores(&pool), None, Listing::Deleted)
            .await
            .expect("deleted")
            .is_empty()
    );
    assert!(threads::exists(&stores(&pool), kept).await.expect("exists"));
}

#[tokio::test]
async fn a_row_shows_the_start_of_the_last_answer_and_the_words_around_a_search_match() {
    let pool = fresh_database().await;
    let id = threads::create(&stores(&pool), "Weekly send")
        .await
        .expect("create");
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

    let rows = threads::list(&pool, &stores(&pool), None, Listing::Chats)
        .await
        .expect("list");
    assert_eq!(
        rows[0].preview, "Keep it under six words.",
        "whitespace is folded"
    );
    assert!(rows[0].hit.is_none());

    let rows = threads::list(&pool, &stores(&pool), Some("MONDAY"), Listing::Chats)
        .await
        .expect("search");
    let hit = rows[0].hit.as_deref().expect("a hit");
    assert!(hit.contains("Monday morning"), "{hit}");

    let rows = threads::list(&pool, &stores(&pool), Some("weekly send"), Listing::Chats)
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
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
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
        !context::compact(&stores(&pool), &model, thread, tip(&pool, thread).await)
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
        context::compact(&stores(&pool), &model, thread, tip(&pool, thread).await)
            .await
            .expect("compact")
    );
    let shown = seen(&pool, thread).await;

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
        context::compact(&stores(&pool), &model, thread, tip(&pool, thread).await)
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

// ---- clearing a conversation ----

/// A conversation of one finished turn that has a summary, a step log and a note learned in it.
async fn full_thread(pool: &PgPool, title: &str) -> (Uuid, Uuid) {
    let thread = threads::create(&stores(pool), title).await.expect("create");
    let run = turn(pool, thread, "Short intros?", "Yes.", Ending::Finished).await;
    memory::keep(
        &stores(pool),
        &format!("Prefers short intros {title}"),
        false,
        Some(run),
    )
    .await
    .expect("db")
    .expect("kept");
    sqlx::query(
        "update agent_threads set summary = 'What was said',
             summary_through = (select created_at from agent_thread_turns where run_id = $2) where id = $1",
    )
    .bind(thread)
    .bind(run)
    .execute(pool)
    .await
    .expect("summary");
    sqlx::query("insert into agent_runs (id, audience, state, ended_at) values ($1, 'admin', 'finished', now())")
        .bind(run)
        .execute(pool)
        .await
        .expect("run");
    sqlx::query("insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, 0, 0, 'x', '{}')")
        .bind(run)
        .execute(pool)
        .await
        .expect("step");
    (thread, run)
}

async fn count(pool: &PgPool, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql)
        .fetch_one(pool)
        .await
        .expect("count")
}

const ALL: Parts = Parts {
    messages: true,
    working: true,
    traces: true,
    memories: true,
};

async fn restore(pool: &PgPool, thread: Uuid) {
    let patch = Patch {
        deleted: Some(false),
        ..Patch::default()
    };
    assert!(
        threads::update(pool, &stores(pool), thread, patch)
            .await
            .expect("restore")
    );
}

#[tokio::test]
async fn a_cleared_conversation_is_gone_at_once_and_comes_back_whole_when_restored() {
    let pool = fresh_database().await;
    let (thread, _) = full_thread(&pool, "a").await;
    let before = thread_clear::holds(&stores(&pool), thread)
        .await
        .expect("holds");

    assert!(
        thread_clear::clear(&pool, &stores(&pool), thread, ALL)
            .await
            .expect("clear")
    );
    let gone = (
        threads::exists(&stores(&pool), thread)
            .await
            .expect("exists"),
        memory::list(&stores(&pool), None, false)
            .await
            .expect("list")
            .len(),
        count(
            &pool,
            "select count(*) from agent_threads where summary is not null",
        )
        .await,
    );
    assert!(
        !thread_clear::clear(&pool, &stores(&pool), thread, ALL)
            .await
            .expect("again"),
        "a deleted conversation is not cleared twice"
    );
    restore(&pool, thread).await;

    assert_eq!(
        before,
        Some(Holds {
            messages: 2,
            runs: 1,
            working: true,
            memories: 1,
            proposed: 0
        })
    );
    assert_eq!(gone, (false, 0, 0));
    assert_eq!(
        thread_clear::holds(&stores(&pool), thread)
            .await
            .expect("holds"),
        before
    );
}

#[tokio::test]
async fn only_what_was_ticked_is_cleared() {
    let pool = fresh_database().await;
    let (thread, _) = full_thread(&pool, "a").await;
    let parts = Parts {
        working: true,
        ..Parts::default()
    };

    thread_clear::clear(&pool, &stores(&pool), thread, parts)
        .await
        .expect("clear");

    let left = thread_clear::holds(&stores(&pool), thread)
        .await
        .expect("holds")
        .expect("the conversation stays");
    assert_eq!((left.messages, left.working, left.memories), (2, false, 1));
}

#[tokio::test]
async fn what_was_cleared_a_month_ago_is_deleted_and_a_run_with_a_test_case_keeps_its_row() {
    let pool = fresh_database().await;
    let (cleared, _) = full_thread(&pool, "a").await;
    let (with_case, tested) = full_thread(&pool, "b").await;
    let (recent, _) = full_thread(&pool, "c").await;
    sqlx::query("insert into agent_eval_cases (cause, source_run, prompt, expectation) values ('x', $1, 'p', 'e')")
        .bind(tested)
        .execute(&pool)
        .await
        .expect("case");
    for thread in [cleared, with_case, recent] {
        thread_clear::clear(&pool, &stores(&pool), thread, ALL)
            .await
            .expect("clear");
    }
    sqlx::query("update agent_thread_clears set cleared_at = now() - interval '31 days' where thread_id <> $1")
        .bind(recent)
        .execute(&pool)
        .await
        .expect("backdate");

    let carried_out = thread_clear::purge(&pool, &stores(&pool))
        .await
        .expect("purge");

    assert_eq!(carried_out, 2);
    assert_eq!(
        count(&pool, "select count(*) from agent_run_steps").await,
        1
    );
    let rows: Vec<Uuid> = sqlx::query_scalar("select id from agent_runs")
        .fetch_all(&pool)
        .await
        .expect("runs");
    assert_eq!(rows.len(), 2, "the tested run and the recently cleared one");
    assert!(rows.contains(&tested));
}

#[tokio::test]
async fn a_conversation_keeps_what_it_was_started_over() {
    let pool = fresh_database().await;
    let thread = threads::create(&stores(&pool), "Queues")
        .await
        .expect("create");
    assert_eq!(
        threads::about(&stores(&pool), thread).await.expect("about"),
        None
    );

    for slug in ["wal", "another"] {
        threads::set_about(&stores(&pool), thread, &Scope::Post(slug.into()))
            .await
            .expect("set");
    }

    let listed = threads::list(&pool, &stores(&pool), None, Listing::Chats)
        .await
        .expect("list");
    assert_eq!(listed[0].about(), Some(Scope::Post("wal".into())));
}

async fn note_change(pool: &PgPool, run: Uuid, tool: &str, kind: &str, slug: &str) {
    sqlx::query(
        "insert into action_journal (id, run_id, actor, tool, target_kind, target_id, before, after, state) \
         values ($1, $2, 'assistant', $3, $4, $5, '{}', '{}', 'applied')",
    )
    .bind(Uuid::now_v7())
    .bind(run)
    .bind(tool)
    .bind(kind)
    .bind(slug)
    .execute(pool)
    .await
    .expect("change");
}

#[tokio::test]
async fn a_search_with_filters_finds_the_one_turn_that_has_it_all() {
    let pool = fresh_database().await;
    let stores = stores(&pool);
    let queue = threads::create(&stores, "Queue").await.expect("create");
    threads::set_about(&stores, queue, &Scope::Post("why-queues-stall".into()))
        .await
        .expect("set");
    let drawn = "Here is the queue.\n:::diagram\na\n:::";
    let picture = turn(&pool, queue, "draw it", drawn, Ending::Finished).await;
    let tidy = threads::create(&stores, "Tidy").await.expect("create");
    let code = "The loop:\n```rust\nloop {}\n```\nsee https://docs.rs";
    let edit = turn(&pool, tidy, "fix the queue", code, Ending::Finished).await;
    note_change(&pool, edit, "docs.replace_text", "document", "part-two").await;
    let inserted = turn(&pool, tidy, "and a picture", "Done.", Ending::Finished).await;
    note_change(&pool, inserted, "docs.insert_diagram", "document", "wal").await;
    let chart = threads::create(&stores, "Plain").await.expect("create");
    turn(
        &pool,
        chart,
        "chart?",
        "```mermaid\na-->b\n```",
        Ending::Finished,
    )
    .await;
    threads::flag_wrong(&stores, picture, Some("arrows"))
        .await
        .expect("flag");
    sqlx::query("insert into series (id, slug, name) values ($1, 'queues', 'Queues')")
        .bind(Uuid::from_u128(7))
        .execute(&pool)
        .await
        .expect("series");
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, series_id, series_part) \
         values ($1, 'part-two', 'post', 'Two', '', '', 'draft', $2, 1)",
    )
    .bind(Uuid::now_v7())
    .bind(Uuid::from_u128(7))
    .execute(&pool)
    .await
    .expect("part");

    let find = async |search: Search| {
        let filter = search
            .filter(&pool, &stores, &[chart])
            .await
            .expect("filter");
        let rows = threads::find(&pool, &stores, filter).await.expect("find");
        let found = rows.into_iter().map(|row| (row.title, row.hit_run));
        found.collect::<Vec<_>>()
    };
    let has = |has: &[Has]| Search {
        has: has.to_vec(),
        ..Search::default()
    };
    let titles = |found: Vec<(String, Option<Uuid>)>| {
        found
            .into_iter()
            .map(|(title, _)| title)
            .collect::<Vec<_>>()
    };

    assert_eq!(
        titles(find(has(&[Has::Drawing])).await),
        ["Plain", "Tidy", "Queue"],
        "written in the answer or put into a post"
    );
    assert_eq!(
        find(has(&[Has::Code, Has::Link, Has::Change])).await,
        [("Tidy".to_owned(), Some(edit))],
        "a mermaid drawing is not code"
    );
    assert!(find(has(&[Has::Code, Has::Drawing])).await.is_empty());
    assert!(find(has(&[Has::File])).await.is_empty());

    let about = |scope: Scope| Search {
        about: vec![scope],
        ..Search::default()
    };
    let started = Scope::Post("why-queues-stall".into());
    assert_eq!(titles(find(about(started)).await), ["Queue"]);
    assert_eq!(
        titles(find(about(Scope::Post("wal".into()))).await),
        ["Tidy"]
    );
    let series = Scope::Series("queues".into());
    assert_eq!(
        titles(find(about(series)).await),
        ["Tidy"],
        "one of its posts"
    );

    let wrong = Search {
        words: Some(" queue ".to_owned()),
        marked_wrong: true,
        ..Search::default()
    };
    assert_eq!(find(wrong).await, [("Queue".to_owned(), Some(picture))]);
    let drawn = threads::find(
        &pool,
        &stores,
        has(&[Has::Drawing])
            .filter(&pool, &stores, &[])
            .await
            .expect("filter"),
    );
    let marked: Vec<bool> = drawn
        .await
        .expect("find")
        .iter()
        .map(|row| row.hit_wrong)
        .collect();
    assert_eq!(marked, [false, false, true]);
    let good = Rating {
        good: true,
        reason: None,
        note: String::new(),
    };
    answer_ratings::rate(&pool, &stores, edit, &good)
        .await
        .expect("rate");
    let liked = Search {
        liked: true,
        ..has(&[Has::Code])
    };
    assert_eq!(find(liked).await, [("Tidy".to_owned(), Some(edit))]);
    let waiting = Search {
        needs_you: true,
        ..Search::default()
    };
    assert_eq!(titles(find(waiting).await), ["Plain"]);

    let filter = has(&[Has::Drawing]).filter(&pool, &stores, &[]).await;
    let alike = [edit, inserted];
    let alike = thread_search::holding(&pool, &stores, filter.expect("filter"), &alike);
    let rows = alike.await.expect("holding");
    assert_eq!(
        rows.len(),
        1,
        "found by meaning, it still has to have a drawing"
    );
    assert_eq!(rows[0].hit_run, Some(inserted));
}

#[tokio::test]
async fn a_reply_carries_the_words_it_is_about_and_later_turns_still_know_them() {
    let pool = fresh_database().await;
    let stores = stores(&pool);
    let thread = threads::create(&stores, "Queue").await.expect("create");
    let answer = "Three things are missing. A busy queue looks like a stuck one.";
    let first = turn(&pool, thread, "what is missing?", answer, Ending::Finished).await;
    let half = turn(&pool, thread, "and?", "A half", Ending::Stopped).await;
    let elsewhere = threads::create(&stores, "Other").await.expect("create");
    let foreign = turn(&pool, elsewhere, "hi", "hello", Ending::Finished).await;

    let words = |run: Uuid, quote: Option<&str>| Reply {
        run,
        quote: quote.map(str::to_owned),
    };
    let find = async |reply: Reply| {
        let found = reply::passage(&stores, thread, &reply).await;
        found.expect("passage")
    };
    assert!(find(words(half, None)).await.is_none(), "it did not finish");
    assert!(find(words(foreign, None)).await.is_none());
    let whole = find(words(first, Some("  "))).await.expect("the answer");
    assert_eq!(whole.as_background().text, answer);
    assert_eq!(whole.of.words, None);
    let part = find(words(first, Some("a stuck one")))
        .await
        .expect("words");
    assert_eq!(part.as_background().text, "a stuck one");
    assert!(!part.as_background().outside_text);
    sqlx::query("update agent_thread_turns set outside_text = true where run_id = $1")
        .bind(first)
        .execute(&pool)
        .await
        .expect("mark");
    let marked = find(words(first, Some("a stuck one")))
        .await
        .expect("words");
    assert!(
        marked.as_background().outside_text,
        "read from the turn it quotes"
    );

    for (question, passage) in [("say more", part), ("shorter", whole)] {
        let run = Uuid::now_v7();
        let asked = Asked {
            replies_to: Some(passage.of),
            ..Asked::of(question)
        };
        threads::begin_turn_after(&stores, thread, run, Some(first), asked)
            .await
            .expect("begin");
        let shown = reply::of(&stores, run).await.expect("of").expect("a reply");
        assert_eq!(shown.run, first);
        let took_in = TookIn::default();
        threads::end_turn(&stores, run, "Yes.", Ending::Finished, &took_in)
            .await
            .expect("end");
        let carried = context::assemble(&stores, thread, Some(run), &LeftOut::default())
            .await
            .expect("carried");
        let (asked, _) = carried.turns.last().expect("a turn");
        let quoted = shown.quote.as_deref().unwrap_or(answer);
        assert!(asked.contains(&format!("“{quoted}”")), "{asked}");
        assert!(asked.ends_with(question));
    }
}

/// The connector's own tests run against the tables its crate makes. The site keeps the ones it had, with checks and
/// triggers of their own, so they have to pass as well.
#[tokio::test(flavor = "multi_thread")]
async fn the_sites_own_tables_pass_the_tests_every_conversation_store_passes() {
    let pool = fresh_database().await;
    let stores = stores(&pool);
    conformance::conversation_store_conformance(&*stores.conversations).await;
    conformance::turn_search_conformance(&*stores.conversations, &*stores.turns, 1024).await;
}
