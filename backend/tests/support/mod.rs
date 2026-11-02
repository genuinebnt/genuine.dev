//! Shared by the integration tests that need a migrated Postgres of their own.

use sqlx::{Connection, PgConnection, PgPool};
use uuid::Uuid;

/// A migrated database of its own, on whichever server the environment provides.
pub async fn fresh_database() -> (PgPool, Option<Box<dyn std::any::Any>>) {
    let (server_url, keep_alive): (String, Option<Box<dyn std::any::Any>>) =
        match std::env::var("TEST_DATABASE_SERVER_URL") {
            Ok(url) => (url, None),
            Err(_) => {
                use testcontainers::core::IntoContainerPort;
                use testcontainers::core::WaitFor;
                use testcontainers::core::wait::LogWaitStrategy;
                use testcontainers::runners::AsyncRunner;
                use testcontainers::{GenericImage, ImageExt};
                let container = GenericImage::new("pgvector/pgvector", "pg17")
                    .with_wait_for(WaitFor::Log(
                        LogWaitStrategy::stdout_or_stderr(
                            "database system is ready to accept connections",
                        )
                        .with_times(2),
                    ))
                    .with_exposed_port(5432.tcp())
                    .with_env_var("POSTGRES_USER", "postgres")
                    .with_env_var("POSTGRES_PASSWORD", "postgres")
                    .start()
                    .await
                    .expect("start pgvector container — is Docker running?");
                let port = container.get_host_port_ipv4(5432).await.expect("port");
                (
                    format!("postgres://postgres:postgres@127.0.0.1:{port}"),
                    Some(Box::new(container)),
                )
            }
        };
    let name = format!("test_{}", Uuid::now_v7().simple());
    let mut admin = PgConnection::connect(&format!("{server_url}/postgres"))
        .await
        .expect("connect to the test server");
    sqlx::query(sqlx::AssertSqlSafe(format!("create database {name}")))
        .execute(&mut admin)
        .await
        .expect("create the test database");
    let pool = PgPool::connect(&format!("{server_url}/{name}"))
        .await
        .expect("connect to the test database");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");
    (pool, keep_alive)
}
