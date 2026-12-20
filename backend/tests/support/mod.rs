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
