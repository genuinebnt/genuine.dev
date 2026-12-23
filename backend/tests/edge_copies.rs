//! Copies of public pages kept near the readers are cleared when something a reader could see changes, and only then: the
//! triggers of `announce-public-changes` against a real Postgres, and a stand-in for Cloudflare. Uses
//! `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::time::Duration;

use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use genuine_dev::config::CloudflareZone;
use genuine_dev::infra::edge_copies::EdgeCopies;
use serde_json::{Value, json};
use sqlx::postgres::PgListener;
use sqlx::{ConnectOptions, PgPool};
use support::fresh_database;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

async fn hear(pool: &PgPool) -> PgListener {
    let mut listener = PgListener::connect_with(pool).await.expect("a listener");
    listener.listen("public_changes").await.expect("listening");
    listener
}

/// Whether what `sql` did was announced.
async fn announced(pool: &PgPool, listener: &mut PgListener, sql: &'static str) -> bool {
    sqlx::query(sql).execute(pool).await.expect(sql);
    let heard = tokio::time::timeout(Duration::from_millis(300), listener.recv())
        .await
        .is_ok();
    // What else the statement announced is about the same change.
    while tokio::time::timeout(Duration::from_millis(50), listener.recv())
        .await
        .is_ok()
    {}
    heard
}

#[tokio::test]
async fn only_what_a_reader_could_see_is_announced() {
    let pool = fresh_database().await;
    let mut listener = hear(&pool).await;

    for (sql, seen) in [
        (
            "insert into documents (id, slug, kind, title, body_markdown, body_html, status) values (gen_random_uuid(), 'wal', 'post', 'WAL', '', '', 'draft')",
            false,
        ),
        (
            "update documents set body_markdown = 'more' where slug = 'wal'",
            false,
        ),
        (
            "insert into tags (id, slug, name) values (gen_random_uuid(), 'storage', 'Storage')",
            false,
        ),
        (
            "insert into document_tags select d.id, t.id from documents d, tags t where d.slug = 'wal' and t.slug = 'storage'",
            false,
        ),
        (
            "update documents set status = 'published', published_at = now() where slug = 'wal'",
            true,
        ),
        (
            "update documents set title = 'The WAL' where slug = 'wal'",
            true,
        ),
        ("delete from document_tags", true),
        (
            "update documents set status = 'draft' where slug = 'wal'",
            true,
        ),
        ("delete from documents where slug = 'wal'", false),
        (
            "insert into guestbook_notes (id, name, body) values (gen_random_uuid(), 'Ada', 'Hello')",
            false,
        ),
        ("update guestbook_notes set approved_at = now()", true),
        (
            "insert into site_settings (key, value) values ('test', '{}')",
            true,
        ),
    ] {
        assert_eq!(announced(&pool, &mut listener, sql).await, seen, "{sql}");
    }
}

type Asked = (String, String, Value);

async fn note_purge(
    State(asked): State<UnboundedSender<Asked>>,
    Path(zone): Path<String>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> StatusCode {
    let token = headers["authorization"].to_str().expect("text").to_owned();
    asked.send((zone, token, body)).expect("the test listens");
    StatusCode::OK
}

/// Something that answers like Cloudflare, and what it was asked.
async fn stand_in() -> (String, UnboundedReceiver<Asked>) {
    let (sender, asked) = unbounded_channel();
    let router = Router::new()
        .route("/zones/{zone}/purge_cache", post(note_purge))
        .with_state(sender);
    let socket = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("a port");
    let address = format!("http://{}", socket.local_addr().expect("an address"));
    tokio::spawn(async move { axum::serve(socket, router).await });
    (address, asked)
}

#[tokio::test]
async fn publishing_clears_the_copies_of_this_site_alone() {
    let pool = fresh_database().await;
    let (api_url, mut asked) = stand_in().await;
    let zone = CloudflareZone {
        id: "zone-1".to_owned(),
        purge_token: "may-purge".to_owned(),
        api_url,
    };
    let database = pool.connect_options().to_url_lossy().to_string();
    let copies = EdgeCopies::spawn(Some(zone), "https://blog.example", database);
    assert!(copies.kept());

    let expected: Asked = (
        "zone-1".to_owned(),
        "Bearer may-purge".to_owned(),
        json!({ "hosts": ["blog.example"] }),
    );
    let mut next = async || {
        tokio::time::timeout(Duration::from_secs(15), asked.recv())
            .await
            .expect("cleared in time")
            .expect("the stand-in runs")
    };
    // What was kept before this process started is of an unknown age.
    assert_eq!(next().await, expected);

    sqlx::query("insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at) values (gen_random_uuid(), 'wal', 'post', 'WAL', '', '', 'published', now())")
        .execute(&pool)
        .await
        .expect("publish");
    assert_eq!(next().await, expected);
}
