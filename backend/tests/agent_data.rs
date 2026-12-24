//! What the assistant keeps, for how long, and taking it out (docs/AGENT-PLAN.md §49), against a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_threads.rs`.

mod support;

use futures_util::StreamExt;
use genuine_dev::app::ports::SiteSettingsRepository;
use genuine_dev::domain::ReferenceSearchSettings;
use genuine_dev::domain::attached_file::AttachedFile;
use genuine_dev::infra::agent::files;
use genuine_dev::infra::agent::findings::TookIn;
use genuine_dev::infra::agent::keeping::{self, Keeping};
use genuine_dev::infra::agent::mcp_tokens::{self, Scope};
use genuine_dev::infra::agent::receivers::{self, Gets};
use genuine_dev::infra::agent::threads::{self, Ending, Listing};
use genuine_dev::infra::agent::{data_export, memory, retention};
use genuine_dev::infra::ai;
use genuine_dev::infra::content_backup::{export, import};
use genuine_dev::infra::repo::PgSiteSettingsRepository;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

async fn conversation(pool: &PgPool, title: &str) -> Uuid {
    let thread = threads::create(&stores(pool), title)
        .await
        .expect("a conversation");
    let run = Uuid::now_v7();
    threads::begin_turn(&stores(pool), thread, run, "Why a ring?")
        .await
        .expect("begin");
    threads::end_turn(
        &stores(pool),
        run,
        "It never grows.",
        Ending::Finished,
        &TookIn::default(),
    )
    .await
    .expect("end");
    thread
}

/// Attaches a text file called `name` to the last message of `thread`.
async fn attach(pool: &PgPool, thread: Uuid, name: &str) {
    let file = AttachedFile::parse(name, name.as_bytes().to_vec()).expect("a text file");
    let file = files::store(pool, &file).await.expect("stored");
    let run: Uuid =
        sqlx::query_scalar("select run_id from agent_thread_turns where thread_id = $1")
            .bind(thread)
            .fetch_one(pool)
            .await
            .expect("a turn");
    files::keep_with_turn(pool, run, &[file])
        .await
        .expect("attached");
}

async fn untouched_for(pool: &PgPool, thread: Uuid, months: i32) {
    sqlx::query(
        "update agent_threads set updated_at = now() - make_interval(months => $2) where id = $1",
    )
    .bind(thread)
    .bind(months)
    .execute(pool)
    .await
    .expect("aged");
}

async fn listed(pool: &PgPool, listing: Listing) -> Vec<String> {
    let mut titles: Vec<String> = threads::list(pool, &stores(pool), None, listing)
        .await
        .expect("the list")
        .into_iter()
        .map(|row| row.title)
        .collect();
    titles.sort();
    titles
}

#[tokio::test(flavor = "multi_thread")]
async fn old_conversations_go_only_once_the_owner_chose_a_time_and_then_only_to_deleted() {
    let pool = fresh_database().await;
    let old = conversation(&pool, "Old").await;
    let pinned = conversation(&pool, "Pinned").await;
    conversation(&pool, "New").await;
    sqlx::query("update agent_threads set pinned = true where id = $1")
        .bind(pinned)
        .execute(&pool)
        .await
        .expect("pinned");
    untouched_for(&pool, old, 13).await;
    untouched_for(&pool, pinned, 13).await;

    retention::clear_old(&pool, &stores(&pool))
        .await
        .expect("the job");
    assert_eq!(
        listed(&pool, Listing::Chats).await,
        ["New", "Old", "Pinned"]
    );

    let keeping = Keeping {
        conversation_months: Some(12),
        ..Keeping::default()
    };
    keeping::save(&pool, keeping).await.expect("saved");
    retention::clear_old(&pool, &stores(&pool))
        .await
        .expect("the job");
    assert_eq!(listed(&pool, Listing::Chats).await, ["New", "Pinned"]);
    assert_eq!(listed(&pool, Listing::Deleted).await, ["Old"]);
}

/// A run of the owner's with one step, one tool note and one long result.
async fn run_with_details(pool: &PgPool, state: &str) -> Uuid {
    let run = Uuid::now_v7();
    for statement in [
        "insert into agent_runs (id, audience, state) values ($1, 'admin', 'running')",
        "insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, 0, 0, 'started', '{}')",
        "insert into agent_run_frames (run_id, kind, frame) values ($1, 'progress', '{}')",
    ] {
        sqlx::query(statement)
            .bind(run)
            .execute(pool)
            .await
            .expect("a run");
    }
    sqlx::query("update agent_runs set state = $2 where id = $1")
        .bind(run)
        .bind(state)
        .execute(pool)
        .await
        .expect("its state");
    run
}

#[tokio::test(flavor = "multi_thread")]
async fn deleting_the_steps_leaves_the_answers_and_whatever_is_still_going() {
    let pool = fresh_database().await;
    conversation(&pool, "Rings").await;
    let over = run_with_details(&pool, "finished").await;
    let going = run_with_details(&pool, "running").await;
    assert_eq!(keeping::runs_with_details(&pool).await.expect("a count"), 1);

    let copy: Vec<_> = data_export::steps(pool.clone()).collect().await;
    assert_eq!(copy.len(), 2, "a copy can be taken first");

    let deleted = keeping::delete_run_details(&pool).await.expect("deleted");

    assert_eq!(deleted, 1);
    assert_eq!(keeping::runs_with_details(&pool).await.expect("a count"), 0);
    for table in ["agent_run_steps", "agent_run_frames"] {
        let left: Vec<Uuid> =
            sqlx::query_scalar(sqlx::AssertSqlSafe(format!("select run_id from {table}")))
                .fetch_all(&pool)
                .await
                .expect("what is left");
        assert_eq!(left, [going], "{table}");
    }
    let summary: bool =
        sqlx::query_scalar("select exists (select 1 from agent_runs where id = $1)")
            .bind(over)
            .fetch_one(&pool)
            .await
            .expect("the summary");
    assert!(summary, "how it ended is still known");
    let answer: Option<String> = sqlx::query_scalar("select answer from agent_thread_turns")
        .fetch_one(&pool)
        .await
        .expect("the conversation");
    assert_eq!(answer.as_deref(), Some("It never grows."));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_runs_steps_are_kept_for_the_days_the_owner_chose() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    sqlx::query(
        "insert into agent_runs (id, audience, state, created_at, ended_at)
         values ($1, 'admin', 'finished', now() - interval '40 days', now() - interval '40 days')",
    )
    .bind(run)
    .execute(&pool)
    .await
    .expect("a run");
    sqlx::query("insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, 0, 0, 'started', '{}')")
        .bind(run)
        .execute(&pool)
        .await
        .expect("a step");
    let steps = async || -> i64 {
        sqlx::query_scalar("select count(*) from agent_run_steps")
            .fetch_one(&pool)
            .await
            .expect("steps")
    };

    let longer = Keeping {
        run_detail_days: 60,
        ..Keeping::default()
    };
    keeping::save(&pool, longer).await.expect("saved");
    retention::clear_old(&pool, &stores(&pool))
        .await
        .expect("the job");
    assert_eq!(steps().await, 1);

    keeping::save(&pool, Keeping::default())
        .await
        .expect("saved");
    retention::clear_old(&pool, &stores(&pool))
        .await
        .expect("the job");
    assert_eq!(steps().await, 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_stored_keep_time_that_makes_no_sense_deletes_nothing_early() {
    let pool = fresh_database().await;
    sqlx::query("insert into site_settings (key, value) values ('agent_keeping', '{\"run_detail_days\": 0, \"conversation_months\": 0}')")
        .execute(&pool)
        .await
        .expect("a broken value");
    assert_eq!(
        keeping::load(&pool).await.expect("read"),
        Keeping::default()
    );
    assert!(
        keeping::save(
            &pool,
            Keeping {
                run_detail_days: 0,
                conversation_months: None
            }
        )
        .await
        .is_err()
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn deleting_every_conversation_can_be_taken_back_without_reviving_the_ones_deleted_before() {
    let pool = fresh_database().await;
    let earlier = conversation(&pool, "Deleted before").await;
    conversation(&pool, "One").await;
    conversation(&pool, "Two").await;
    sqlx::query("update agent_threads set deleted_at = now() - interval '1 day' where id = $1")
        .bind(earlier)
        .execute(&pool)
        .await
        .expect("deleted");

    let gone = keeping::delete_conversations(&pool).await.expect("deleted");
    assert_eq!(gone.conversations, 2);
    assert!(listed(&pool, Listing::Chats).await.is_empty());

    let back = keeping::restore_conversations(&pool, gone.deleted_at)
        .await
        .expect("restored");
    assert_eq!(back, 2);
    assert_eq!(listed(&pool, Listing::Chats).await, ["One", "Two"]);
    assert_eq!(listed(&pool, Listing::Deleted).await, ["Deleted before"]);
}

#[tokio::test(flavor = "multi_thread")]
async fn the_export_holds_conversations_memories_and_runs_and_nothing_deleted() {
    let pool = fresh_database().await;
    let kept = conversation(&pool, "Ring buffers").await;
    let gone = conversation(&pool, "Thrown away").await;
    attach(&pool, kept, "kept.md").await;
    attach(&pool, gone, "thrown.md").await;
    sqlx::query("update agent_threads set deleted_at = now() where id = $1")
        .bind(gone)
        .execute(&pool)
        .await
        .expect("deleted");
    memory::keep(&stores(&pool), "Writes British English", false, None)
        .await
        .expect("a note")
        .expect("not refused");
    sqlx::query(
        "insert into agent_runs (id, audience, state) values (gen_random_uuid(), 'admin', 'finished')",
    )
    .execute(&pool)
    .await
    .expect("a run");

    let files = data_export::files(&pool).await.expect("the export");
    let text = |path: &str| String::from_utf8(files[path].clone()).expect("text");

    let chats: Vec<&String> = files
        .keys()
        .filter(|path| path.starts_with("conversations/"))
        .collect();
    assert_eq!(chats.len(), 1, "{chats:?}");
    assert!(chats[0].contains("ring-buffers"));
    assert!(text(chats[0]).contains("> Why a ring?\n\nIt never grows."));
    assert!(text("content/assistant-memories.json").contains("Writes British English"));
    let attached: Vec<&String> = files
        .keys()
        .filter(|path| path.starts_with("files/"))
        .collect();
    assert_eq!(attached.len(), 1, "{attached:?}");
    assert_eq!(text(attached[0]), "kept.md");
    assert_eq!(text("runs.jsonl").lines().count(), 1);
    assert!(
        !files
            .values()
            .any(|bytes| String::from_utf8_lossy(bytes).contains("Thrown away"))
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn a_backup_brings_conversations_back_once_and_leaves_a_deleted_one_deleted() {
    let source = fresh_database().await;
    conversation(&source, "Ring buffers").await;
    let later_deleted = conversation(&source, "Later deleted").await;
    sqlx::query("update agent_thread_turns set outside_text = true where thread_id = $1")
        .bind(later_deleted)
        .execute(&source)
        .await
        .expect("a turn that read a stranger's words");
    let backup = export::snapshot(&source).await.expect("a backup");

    let empty = fresh_database().await;
    for _ in 0..2 {
        import::import(&empty, &backup, true)
            .await
            .expect("restored");
    }
    assert_eq!(
        listed(&empty, Listing::Chats).await,
        ["Later deleted", "Ring buffers"]
    );
    assert!(
        threads::get(&empty, &stores(&empty), later_deleted)
            .await
            .expect("read")
            .expect("the conversation")
            .1
            .iter()
            .all(|turn| turn.outside_text),
        "a restored conversation still asks before it follows a stranger"
    );
    let (turns, answered): (i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where answer = 'It never grows.' and status = 'finished') from agent_thread_turns",
    )
    .fetch_one(&empty)
    .await
    .expect("turns");
    assert_eq!((turns, answered), (2, 2), "a second import repeats nothing");

    sqlx::query("update agent_threads set deleted_at = now() where id = $1")
        .bind(later_deleted)
        .execute(&source)
        .await
        .expect("deleted");
    import::import(&source, &backup, true)
        .await
        .expect("imported");
    assert_eq!(listed(&source, Listing::Chats).await, ["Ring buffers"]);
}

#[tokio::test(flavor = "multi_thread")]
async fn the_overview_counts_each_kind_of_data() {
    let pool = fresh_database().await;
    conversation(&pool, "One").await;
    let kept = keeping::kept(&pool).await.expect("the overview");
    let rows = |kind: &str| kept.iter().find(|k| k.kind == kind).map(|k| k.rows);
    assert_eq!(rows("conversations"), Some(1));
    assert_eq!(rows("journal"), Some(0));
    assert_eq!(rows("files"), Some(0));
    assert_eq!(rows("tests"), Some(0));
    assert_eq!(kept.len(), 8);
    assert!(kept.iter().all(|k| k.bytes > 0));
}

async fn setting(pool: &PgPool, key: &str, value: serde_json::Value) {
    PgSiteSettingsRepository::new(pool.clone())
        .put(key, &value)
        .await
        .expect("the setting");
}

#[tokio::test(flavor = "multi_thread")]
async fn only_services_that_can_be_reached_are_named_as_seeing_anything() {
    let pool = fresh_database().await;
    assert_eq!(receivers::now(&pool).await.expect("nobody yet"), Vec::new());

    setting(
        &pool,
        ai::SETTINGS_KEY,
        json!({ "provider": "openai-compatible", "model": "m", "api_key": "k", "base_url": "https://models.example.com/v1" }),
    )
    .await;
    setting(
        &pool,
        ReferenceSearchSettings::SETTINGS_KEY,
        json!({ "provider": "brave", "api_key": null }),
    )
    .await;
    let (kept, _) = mcp_tokens::make(&pool, "Claude Desktop", Scope::Read, 30)
        .await
        .expect("a token");
    let (gone, _) = mcp_tokens::make(&pool, "Old laptop", Scope::Read, 30)
        .await
        .expect("a token");
    mcp_tokens::revoke(&pool, gone.id).await.expect("revoked");

    let named: Vec<(String, Gets)> = receivers::now(&pool)
        .await
        .expect("the list")
        .into_iter()
        .map(|receiver| (receiver.name, receiver.gets))
        .collect();
    assert_eq!(
        named,
        [
            ("models.example.com".to_owned(), Gets::Questions),
            (kept.label, Gets::Reads),
        ]
    );
}
