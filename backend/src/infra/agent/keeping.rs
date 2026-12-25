//! How long the assistant's data is kept, how much of it there is, and taking all of it away at once (docs/AGENT-PLAN.md
//! §49). The daily job in `retention` reads the keep times from here.

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;

use crate::app::ports::SiteSettingsRepository;
use crate::domain::DomainError;
use crate::error::AppError;
use crate::infra::repo::PgSiteSettingsRepository;

const SETTINGS_KEY: &str = "agent_keeping";

/// The shortest and the longest a run's steps can be kept, in days. Below a week an answer marked wrong could lose its steps
/// before the owner has made a test case of it.
const RUN_DETAIL_DAYS: std::ops::RangeInclusive<i32> = 7..=365;
const CONVERSATION_MONTHS: std::ops::RangeInclusive<i32> = 1..=60;

/// The keep times the owner chose.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Keeping {
    /// Days the steps, tool notes and long results of a finished run are kept. Its summary row stays a year.
    pub run_detail_days: i32,
    /// Months after its last turn that a conversation moves to Deleted, where it waits 30 more days. Pinned ones never do.
    /// None, the default, keeps them all: nothing the owner wrote goes by itself until they say so.
    pub conversation_months: Option<i32>,
}

impl Default for Keeping {
    fn default() -> Self {
        Self {
            run_detail_days: super::retention::KEEP_DAYS,
            conversation_months: None,
        }
    }
}

impl Keeping {
    fn validate(self) -> Result<(), DomainError> {
        if !RUN_DETAIL_DAYS.contains(&self.run_detail_days) {
            return Err(DomainError::Validation(format!(
                "the detail of runs can be kept for between {} and {} days",
                RUN_DETAIL_DAYS.start(),
                RUN_DETAIL_DAYS.end()
            )));
        }
        if self
            .conversation_months
            .is_some_and(|months| !CONVERSATION_MONTHS.contains(&months))
        {
            return Err(DomainError::Validation(format!(
                "conversations can be kept for between {} and {} months, or always",
                CONVERSATION_MONTHS.start(),
                CONVERSATION_MONTHS.end()
            )));
        }
        Ok(())
    }
}

/// The stored keep times, or the defaults. A stored value that cannot be read, or is out of range, gives the defaults too: the
/// job deletes by it, so a broken value must never make it delete more.
pub async fn load(pool: &PgPool) -> Result<Keeping, AppError> {
    let stored = PgSiteSettingsRepository::new(pool.clone())
        .get(SETTINGS_KEY)
        .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value::<Keeping>(value).ok())
        .filter(|keeping| keeping.validate().is_ok())
        .unwrap_or_default())
}

pub async fn save(pool: &PgPool, keeping: Keeping) -> Result<(), AppError> {
    keeping.validate()?;
    let value = serde_json::to_value(keeping).map_err(|error| {
        AppError::Config(format!("the keep times could not be stored: {error}"))
    })?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(SETTINGS_KEY, &value)
        .await
}

/// Moves conversations nobody has added to for `months` to Deleted, and returns how many went.
pub async fn retire_conversations(pool: &PgPool, months: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "update agent_threads set deleted_at = now()
         where deleted_at is null and not pinned and updated_at < now() - make_interval(months => $1)",
    )
    .bind(months)
    .execute(pool)
    .await?
    .rows_affected())
}

/// A batch of conversations moved to Deleted together; its time is what takes the whole batch back.
#[derive(Debug, Serialize)]
pub struct DeletedAll {
    pub conversations: u64,
    #[serde(with = "time::serde::rfc3339")]
    pub deleted_at: OffsetDateTime,
}

/// Moves every conversation, pinned and archived ones too, to Deleted. They can be brought back for 30 days.
pub async fn delete_conversations(pool: &PgPool) -> Result<DeletedAll, AppError> {
    let deleted_at: OffsetDateTime = sqlx::query_scalar("select now()").fetch_one(pool).await?;
    let conversations =
        sqlx::query("update agent_threads set deleted_at = $1 where deleted_at is null")
            .bind(deleted_at)
            .execute(pool)
            .await?
            .rows_affected();
    Ok(DeletedAll {
        conversations,
        deleted_at,
    })
}

/// Brings back the conversations [`delete_conversations`] moved at `deleted_at`, and only those.
pub async fn restore_conversations(
    pool: &PgPool,
    deleted_at: OffsetDateTime,
) -> Result<u64, AppError> {
    Ok(
        sqlx::query("update agent_threads set deleted_at = null where deleted_at = $1")
            .bind(deleted_at)
            .execute(pool)
            .await?
            .rows_affected(),
    )
}

/// How many conversations [`delete_conversations`] would move now.
pub async fn conversations_to_delete(pool: &PgPool) -> Result<i64, AppError> {
    Ok(
        sqlx::query_scalar("select count(*) from agent_threads where deleted_at is null")
            .fetch_one(pool)
            .await?,
    )
}

/// Deletes the steps, tool notes and long results of every run that is over, and returns how many steps went. It cannot be
/// taken back. A run still going keeps its own; each run's one-line summary stays, with the answer in its conversation and
/// everything Undo needs.
pub async fn delete_run_details(pool: &PgPool) -> Result<u64, AppError> {
    let steps = super::retention::trim_step_logs(pool, 0).await?;
    super::retention::trim_frames(pool, 0).await?;
    super::retention::trim_artifacts(pool, 0).await?;
    // Deleted rows keep their place on disk until a vacuum, and the page would go on showing the old size.
    let vacuum = sqlx::query("vacuum agent_run_steps, agent_run_frames, agent_artifacts");
    if let Err(error) = vacuum.execute(pool).await {
        tracing::warn!(%error, "the space of deleted run steps will come back later");
    }
    Ok(steps)
}

/// How many runs [`delete_run_details`] would take the steps of now.
pub async fn runs_with_details(pool: &PgPool) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar(
        "select count(*) from agent_runs runs
         where (runs.state <> 'running' or runs.audience is null)
           and exists (select 1 from agent_run_steps steps where steps.run_id = runs.id)",
    )
    .fetch_one(pool)
    .await?)
}

/// One kind of data the assistant keeps.
#[derive(Debug, Serialize, FromRow)]
pub struct Kept {
    /// `conversations`, `files`, `runs`, `memories`, `proposals`, `journal`, `answers` or `tests`.
    pub kind: String,
    pub rows: i64,
    /// What its tables and their indexes take on disk.
    pub bytes: i64,
    #[serde(with = "time::serde::rfc3339::option")]
    pub oldest: Option<OffsetDateTime>,
}

/// How much of each kind there is, the biggest first.
pub async fn kept(pool: &PgPool) -> Result<Vec<Kept>, AppError> {
    Ok(sqlx::query_as(
        "with size (kind, bytes) as (
             select kind, sum(pg_total_relation_size(name::regclass))::bigint
             from (values ('conversations', 'agent_threads'), ('conversations', 'agent_thread_turns'),
                          ('conversations', 'agent_turn_vectors'), ('conversations', 'agent_answer_ratings'),
                          ('files', 'agent_files'),
                          ('runs', 'agent_runs'), ('runs', 'agent_run_steps'), ('runs', 'agent_run_frames'),
                          ('runs', 'agent_artifacts'),
                          ('memories', 'agent_memories'), ('proposals', 'agent_proposals'),
                          ('journal', 'action_journal'), ('answers', 'agent_guest_answers'),
                          ('tests', 'agent_run_tests')) t (kind, name)
             group by kind),
         counted (kind, rows, oldest) as (
             select 'conversations', count(*), min(created_at) from agent_threads
             union all select 'files', count(*), min(created_at) from agent_files
             union all select 'runs', count(*), min(created_at) from agent_runs
             union all select 'memories', count(*), min(created_at) from agent_memories
             union all select 'proposals', count(*), min(created_at) from agent_proposals
             union all select 'journal', count(*), min(created_at) from action_journal
             union all select 'answers', count(*), min(made_at) from agent_guest_answers
             union all select 'tests', count(*), min(created_at) from agent_run_tests)
         select kind, rows, bytes, oldest from counted join size using (kind) order by bytes desc, kind",
    )
    .fetch_all(pool)
    .await?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_the_owner_wrote_goes_by_itself_until_they_choose_it() {
        assert_eq!(Keeping::default().conversation_months, None);
        assert_eq!(Keeping::default().run_detail_days, 30);
    }

    #[test]
    fn keep_times_out_of_range_are_refused() {
        let with = |run_detail_days, conversation_months| Keeping {
            run_detail_days,
            conversation_months,
        };
        assert!(with(7, Some(1)).validate().is_ok());
        assert!(with(6, None).validate().is_err());
        assert!(with(366, None).validate().is_err());
        assert!(with(30, Some(0)).validate().is_err());
        assert!(with(30, Some(61)).validate().is_err());
    }
}
