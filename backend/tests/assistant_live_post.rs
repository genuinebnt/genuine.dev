//! The assistant's change to a post that is live (docs/AGENT-PLAN.md §39), through the app's own routes on a real Postgres: it
//! goes into the post's pending changes with its journal row, readers keep what they have, and an Undo leaves nothing behind.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other integration tests.

mod support;

use std::sync::Arc;

use agent_core::{CallId, RunId, ToolErrorClass};
use agent_ports::{ToolContext, ToolError};
use genuine_dev::api::AppState;
use genuine_dev::api::auth::encode_jwt;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::router_port::RouterPort;
use genuine_dev::infra::agent::undo::{Undo, undo};
use genuine_dev::infra::agent::{docs_pack, journal, metadata_pack};

use serde_json::{Value, json};
use sqlx::PgPool;
use support::{fresh_database, stores};
use uuid::Uuid;

const LIVE: &str = "The log is written first.\n\nThen the page.";

struct Site {
    pool: PgPool,
    owner: Arc<RouterPort>,
}

impl Site {
    /// A site with one live post, `wal`.
    async fn with_a_live_post() -> Self {
        let pool = fresh_database().await;
        let state = AppState::new(pool.clone());
        state
            .agent_domains
            .attach_router(genuine_dev::api::router().with_state(state.clone()))
            .expect("the routes fit the contracts");
        let owner = state
            .agent_domains
            .owner_port(encode_jwt(Uuid::now_v7()).expect("token"));
        let site = Self { pool, owner };
        let saved = site
            .send(
                WriteVerb::Post,
                "/api/admin/docs",
                json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "Why.", "status": "published", "body": LIVE }),
            )
            .await;
        assert_eq!(saved.0, 200, "{}", saved.1);
        site
    }

    /// A request of the owner's own, from the editor.
    async fn send(&self, verb: WriteVerb, uri: &str, body: Value) -> (u16, Value) {
        self.owner
            .write(verb, uri.to_owned(), Some(body), String::new())
            .await
            .expect("sent")
    }

    async fn get(&self, uri: &str) -> Value {
        let (status, answer) = self.owner.get(uri.to_owned()).await.expect("sent");
        assert_eq!(status, 200, "{uri}: {answer}");
        answer
    }

    async fn call(&self, tool: &str, args: Value) -> Result<Value, ToolError> {
        let mut tools = docs_pack::tools(self.owner.clone()).expect("tools");
        tools.extend(metadata_pack::tools(self.owner.clone()).expect("tools"));
        let tool = tools
            .iter()
            .find(|known| known.descriptor().name.as_str() == tool)
            .expect("the tool");
        let context = ToolContext::detached(
            RunId(Uuid::now_v7()),
            CallId::new("c1").expect("id"),
            "k".into(),
        );
        tool.call(context, args).await.map(|out| out.content)
    }

    async fn replace(&self, quote: &str, replacement: &str) -> Value {
        self.call(
            docs_pack::TOOL_NAME,
            json!({ "slug": "wal", "quote": quote, "replacement": replacement }),
        )
        .await
        .expect("prepared")
    }

    async fn take_back(&self, change: &Value) -> Undo {
        let id = change["journal"].as_str().expect("journaled");
        let entry = journal::get(&self.pool, id.parse().expect("id"))
            .await
            .expect("read")
            .expect("row");
        undo(&*self.owner, &self.pool, &stores(&self.pool), &entry, None)
            .await
            .expect("answered")
    }

    async fn readers_have(&self) -> String {
        sqlx::query_scalar("select body_markdown from documents where slug = 'wal'")
            .fetch_one(&self.pool)
            .await
            .expect("body")
    }

    async fn opened(&self) -> Value {
        self.get("/api/admin/docs/wal/open").await
    }
}

#[tokio::test]
async fn changes_gather_in_the_pending_changes_while_readers_keep_the_post_they_have() {
    let site = Site::with_a_live_post().await;

    let first = site.replace("Then the page.", "Then the data page.").await;
    site.call(
        docs_pack::APPEND_TOOL_NAME,
        json!({ "slug": "wal", "markdown": "## Why\n\nA crash." }),
    )
    .await
    .expect("prepared");
    site.call(
        metadata_pack::SET,
        json!({ "slug": "wal", "title": "Write-ahead logging" }),
    )
    .await
    .expect("prepared");

    assert_eq!(
        (&first["changed"], &first["pending"]),
        (&json!(true), &json!(true))
    );
    assert_eq!(site.readers_have().await, LIVE);
    let opened = site.opened().await;
    assert_eq!(
        opened["body_markdown"],
        "The log is written first.\n\nThen the data page.\n\n## Why\n\nA crash."
    );
    assert_eq!(opened["title"], "Write-ahead logging");
    assert_eq!(opened["pending"]["by_assistant"], true);
}

#[tokio::test]
async fn taking_the_only_change_back_leaves_nothing_pending_and_it_can_be_put_back() {
    let site = Site::with_a_live_post().await;
    let change = site.replace("Then the page.", "Then the data page.").await;

    let Undo::Done(inverse) = site.take_back(&change).await else {
        panic!("taken back");
    };
    let after_undo = site.opened().await;
    let again = undo(
        &*site.owner,
        &site.pool,
        &stores(&site.pool),
        &inverse,
        None,
    )
    .await
    .expect("answered");

    assert!(after_undo.get("pending").is_none(), "{after_undo}");
    assert!(matches!(again, Undo::Done(_)));
    let after_redo = site.opened().await;
    assert_eq!(
        after_redo["body_markdown"],
        "The log is written first.\n\nThen the data page."
    );
    assert_eq!(site.readers_have().await, LIVE);
}

#[tokio::test]
async fn a_change_is_not_taken_back_once_readers_have_it() {
    let site = Site::with_a_live_post().await;
    let change = site.replace("Then the page.", "Then the data page.").await;
    let opened = site.opened().await;
    let published = site
        .send(
            WriteVerb::Post,
            "/api/admin/docs",
            json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "Why.", "status": "published",
                    "body": opened["body_markdown"], "base_version": opened["version"] }),
        )
        .await;
    assert_eq!(published.0, 200, "{}", published.1);

    let Undo::Refused(reason) = site.take_back(&change).await else {
        panic!("readers have it");
    };

    assert!(reason.contains("live now"), "{reason}");
    assert!(site.readers_have().await.contains("data page"));
}

#[tokio::test]
async fn what_the_owner_typed_into_the_pending_changes_is_kept() {
    let site = Site::with_a_live_post().await;
    let live = site.opened().await;
    let typed = site
        .send(
            WriteVerb::Put,
            "/api/admin/docs/wal/working-copy",
            json!({ "title": "WAL", "summary": "Why.", "body": format!("{LIVE}\n\nMy own words."),
                    "base_version": live["version"], "writer": Uuid::now_v7() }),
        )
        .await;
    assert_eq!(typed.0, 200, "{}", typed.1);

    site.replace("Then the page.", "Then the data page.").await;
    let unseen = site
        .call(
            docs_pack::TOOL_NAME,
            json!({ "slug": "wal", "quote": "not there", "replacement": "x" }),
        )
        .await
        .expect_err("refused");

    assert_eq!(unseen.class, ToolErrorClass::InvalidInput);
    assert_eq!(
        site.opened().await["body_markdown"],
        "The log is written first.\n\nThen the data page.\n\nMy own words."
    );
}

/// The one-time move of edits the old "Stage in editor" left waiting.
#[tokio::test]
async fn edits_left_staged_become_pending_changes_once() {
    let site = Site::with_a_live_post().await;
    for (quote, replacement) in [
        ("written first", "always written first"),
        ("no such words", "x"),
        ("Then the page.", "Then the data page."),
    ] {
        sqlx::query("insert into agent_staged_edits (id, slug, quote, replacement) values (gen_random_uuid(), 'wal', $1, $2)")
            .bind(quote)
            .bind(replacement)
            .execute(&site.pool)
            .await
            .expect("staged");
    }

    sqlx::raw_sql(include_str!(
        "../migrations/20261224141641_staged_edits_become_pending_changes.sql"
    ))
    .execute(&site.pool)
    .await
    .expect("moved");

    let opened = site.opened().await;
    assert_eq!(
        opened["body_markdown"],
        "The log is always written first.\n\nThen the data page."
    );
    assert_eq!(opened["title"], "WAL");
    assert_eq!(
        opened["version"],
        site.get("/api/admin/docs/wal").await["version"],
        "publishing it is not taken for a save on top of someone else's"
    );
    assert_eq!(site.readers_have().await, LIVE);
}

#[tokio::test]
async fn one_name_for_a_thing_reaches_another_part_as_one_change_and_leaves_code_alone() {
    let site = Site::with_a_live_post().await;
    // As long as a real post: the change runs from the first place to the last.
    let between = "Nothing here to change.\n\n".repeat(2_000);
    let text = format!(
        "Retire lists fill up. A retire list is per thread.\n\n{between}`retire list` and a retire list."
    );
    let (status, saved) = site
        .send(
            WriteVerb::Post,
            "/api/admin/docs",
            json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "Why.", "status": "published", "body": text }),
        )
        .await;
    assert_eq!(status, 200, "{saved}");
    let ask = json!({ "slug": "wal", "find": "retire list", "replacement": "limbo list" });

    let (status, made) = site
        .send(WriteVerb::Post, "/api/admin/agent/wording", ask.clone())
        .await;

    assert_eq!(status, 200, "{made}");
    assert_eq!(
        (&made["places"], &made["pending"]),
        (&json!(3), &json!(true))
    );
    assert_eq!(site.readers_have().await, text);
    assert_eq!(
        site.get("/api/admin/docs/wal/open").await["body_markdown"],
        format!(
            "Limbo lists fill up. A limbo list is per thread.\n\n{between}`retire list` and a limbo list."
        )
    );
    let (again, _) = site
        .send(WriteVerb::Post, "/api/admin/agent/wording", ask)
        .await;
    assert_eq!(again, 409);
    site.take_back(&made).await;
    assert_eq!(
        site.get("/api/admin/docs/wal/open").await["body_markdown"],
        text
    );
}
