//! Shared by the integration tests that need a migrated Postgres of their own.
//!
//! One server serves a whole test binary: migrations run once into a template database, and every test
//! gets its own database cloned from it (`create database … template`, near-instant). Tests stay fully
//! isolated without paying a container start and the full migration run each.

use std::sync::OnceLock;

use sqlx::{Connection, PgConnection, PgPool};
use testcontainers::core::wait::LogWaitStrategy;
use testcontainers::core::{IntoContainerPort, WaitFor};
use testcontainers::runners::AsyncRunner;
use testcontainers::{ContainerAsync, GenericImage, ImageExt};
use uuid::Uuid;

/// The server tests connect through, and the migrated database every test database is cloned from.
struct SharedServer {
    /// Server URL with no database path.
    url: String,
    template: String,
    // Held only to keep the container (and the runtime its client lives on) alive for the whole test
    // binary; the testcontainers reaper removes it on exit. Both are absent when the environment
    // provides the server.
    _container: Option<ContainerAsync<GenericImage>>,
    _runtime: tokio::runtime::Runtime,
}

/// A migrated database of its own, on `TEST_DATABASE_SERVER_URL` when the environment provides a server
/// (CI does, as a service container) and on a throwaway container otherwise.
pub async fn fresh_database() -> PgPool {
    let server = shared_server();
    let name = format!("test_{}", Uuid::now_v7().simple());
    let mut admin = PgConnection::connect(&format!("{}/postgres", server.url))
        .await
        .expect("connect to the test server");
    // The name is built from a UUID only, so splicing it into the statement is safe;
    // identifiers can't be bind parameters.
    sqlx::query(sqlx::AssertSqlSafe(format!(
        "create database {name} template {}",
        server.template
    )))
    .execute(&mut admin)
    .await
    .expect("clone the template database");
    PgPool::connect(&format!("{}/{name}", server.url))
        .await
        .expect("connect to the test database")
}

/// The version a stored document is at.
#[allow(dead_code)] // Only the tests that store embeddings ask.
pub async fn saved_at(pool: &PgPool, id: Uuid) -> time::OffsetDateTime {
    sqlx::query_scalar("select updated_at from documents where id = $1")
        .bind(id)
        .fetch_one(pool)
        .await
        .expect("a document")
}

fn shared_server() -> &'static SharedServer {
    static SHARED: OnceLock<SharedServer> = OnceLock::new();
    SHARED.get_or_init(|| {
        // Each `#[tokio::test]` has its own runtime, and blocking inside one is not allowed, so the
        // one-time setup gets a thread and a runtime of its own.
        std::thread::spawn(|| {
            let runtime = tokio::runtime::Runtime::new().expect("test setup runtime");
            let (container, url) = runtime.block_on(start_server());
            let template = format!("template_{}", Uuid::now_v7().simple());
            runtime.block_on(migrate_template(&url, &template));
            SharedServer {
                url,
                template,
                _container: container,
                _runtime: runtime,
            }
        })
        .join()
        .expect("shared Postgres setup")
    })
}

async fn start_server() -> (Option<ContainerAsync<GenericImage>>, String) {
    if let Ok(url) = std::env::var("TEST_DATABASE_SERVER_URL") {
        return (None, url);
    }
    // The dev stack runs on `pgvector/pgvector`, and migration `0013_pgvector.sql` does
    // `create extension vector`: a plain `postgres` image would fail it.
    let container = GenericImage::new("pgvector/pgvector", "pg17")
        .with_wait_for(WaitFor::Log(
            // The official postgres entrypoint logs this once for the bootstrap instance used to run
            // init scripts, then again after it restarts into normal serving mode, and it lands on
            // stderr, so this has to check both streams.
            LogWaitStrategy::stdout_or_stderr("database system is ready to accept connections")
                .with_times(2),
        ))
        .with_exposed_port(5432.tcp())
        .with_env_var("POSTGRES_USER", "postgres")
        .with_env_var("POSTGRES_PASSWORD", "postgres")
        .with_env_var("POSTGRES_DB", "postgres")
        .start()
        .await
        .expect("start pgvector container — is Docker running?");
    let port = container
        .get_host_port_ipv4(5432)
        .await
        .expect("mapped Postgres port");
    (
        Some(container),
        format!("postgres://postgres:postgres@127.0.0.1:{port}"),
    )
}

async fn migrate_template(server_url: &str, template: &str) {
    let mut admin = PgConnection::connect(&format!("{server_url}/postgres"))
        .await
        .expect("connect to the test server");
    sqlx::query(sqlx::AssertSqlSafe(format!("create database {template}")))
        .execute(&mut admin)
        .await
        .expect("create the template database");
    let pool = PgPool::connect(&format!("{server_url}/{template}"))
        .await
        .expect("connect to the template database");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations into the template database");
    // A template can't be cloned while anything is connected to it.
    pool.close().await;
}

/// The journal note a request body carries, as the routes read it (`api::journal_note`): the change to write in the same
/// transaction as the request's own, and the id of the row it makes.
#[allow(dead_code)]
pub fn change_note(
    run: &str,
    request: &serde_json::Value,
) -> Option<(genuine_dev::app::ports::ChangeNote, Option<Uuid>)> {
    use genuine_dev::app::ports::{ChangeNote, MadeChange};
    let note = request.get("journal")?;
    let text = |value: &serde_json::Value, key: &str| {
        value
            .get(key)
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_owned()
    };
    let run = Uuid::parse_str(run).expect("the run header names a run");
    Some(if let Some(made) = note.get("made") {
        let id = made
            .get("id")
            .and_then(|v| v.as_str())
            .and_then(|v| Uuid::parse_str(v).ok())
            .unwrap_or_else(Uuid::now_v7);
        let change = ChangeNote::Made(MadeChange {
            id,
            run,
            call: None,
            tool: text(made, "tool"),
            target_kind: text(made, "target_kind"),
            target_id: text(made, "target_id"),
            before: made.get("before").cloned().unwrap_or_default(),
            after: made.get("after").cloned().unwrap_or_default(),
        });
        (change, Some(id))
    } else {
        let undo = note.get("undo").expect("a note is made or undo");
        let entry = Uuid::parse_str(&text(undo, "entry")).expect("entry id");
        let key = undo.get("key").and_then(|v| v.as_str()).map(str::to_owned);
        let target = undo
            .get("target")
            .and_then(|v| v.as_str())
            .map(str::to_owned);
        (ChangeNote::TakenBack { entry, key, target }, None)
    })
}

/// What the document save route does with a journal note, for tests that stand in for the route with a draft held in
/// memory: the note is written the way the route's transaction writes it, and a note that cannot be written is the
/// refusal the route would answer (the caller must then leave its draft as it was).
#[allow(dead_code)]
pub async fn save_note(
    pool: &PgPool,
    run: &str,
    request: &serde_json::Value,
) -> (u16, serde_json::Value) {
    use serde_json::json;
    let Some((change, id)) = change_note(run, request) else {
        return (200, json!({}));
    };
    let mut tx = pool.begin().await.expect("begin");
    match genuine_dev::infra::agent::journal::note_in(&mut tx, &change).await {
        Ok(()) => {
            tx.commit().await.expect("commit");
            (200, json!({ "journal": id }))
        }
        Err(error) => (422, json!({ "error": error.to_string() })),
    }
}
