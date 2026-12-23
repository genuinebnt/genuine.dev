//! Postgres connection pool + migration runner.

use std::time::Duration;

use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;

use crate::error::AppError;

/// How many connections pages may hold at once, unless `DB_MAX_CONNECTIONS` says otherwise. A single low-traffic instance:
/// a small pool keeps Postgres memory down, each idle server connection costs a few MB.
const PAGE_CONNECTIONS: u32 = 5;
/// How many connections assistant runs may hold at once, unless `AGENT_DB_MAX_CONNECTIONS` says otherwise. A run mostly
/// waits on its model, so a few serve all of them.
const RUN_CONNECTIONS: u32 = 3;
/// How long a run connection may sit unused before it is closed: nothing runs most of the day.
const RUN_IDLE: Duration = Duration::from_secs(60);

pub async fn connect(database_url: &str) -> Result<PgPool, AppError> {
    let pool = PgPoolOptions::new()
        .max_connections(connections("DB_MAX_CONNECTIONS", PAGE_CONNECTIONS))
        .connect(database_url)
        .await?;
    Ok(pool)
}

/// The connections assistant runs use, to the same database as `pages` and apart from them, so runs that hold every
/// connection of theirs leave a page request answering (plan §23). Nothing is opened until a run needs it.
pub fn for_runs(pages: &PgPool) -> PgPool {
    PgPoolOptions::new()
        .max_connections(connections("AGENT_DB_MAX_CONNECTIONS", RUN_CONNECTIONS))
        .idle_timeout(RUN_IDLE)
        .acquire_timeout(pages.options().get_acquire_timeout())
        .connect_lazy_with((*pages.connect_options()).clone())
}

fn connections(variable: &str, default: u32) -> u32 {
    std::env::var(variable)
        .ok()
        .and_then(|value| value.parse().ok())
        .filter(|&count| count > 0)
        .unwrap_or(default)
}

pub async fn migrate(pool: &PgPool) -> Result<(), AppError> {
    sqlx::migrate!("./migrations").run(pool).await?;
    Ok(())
}
