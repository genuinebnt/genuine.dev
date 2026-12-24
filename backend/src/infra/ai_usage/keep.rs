//! How long the usage log is kept: each request for 90 days, its day's totals for good (docs/redesign/AiUsage.html, "What is
//! kept").

use agent_ports::stores::{StoreFailed, UsageStore};

use crate::infra::agent::threads::in_ms;

/// Days a request keeps its own row.
pub const KEEP_DAYS: i32 = 90;

/// Adds the requests of days that are past their keep time to the days' totals and deletes them, whole days (UTC) at a time.
pub async fn trim(usage: &dyn UsageStore) -> Result<u64, StoreFailed> {
    let oldest = super::day_start() - time::Duration::days(KEEP_DAYS.into());
    usage.forget(in_ms(oldest)).await
}
