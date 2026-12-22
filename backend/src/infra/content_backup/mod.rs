//! Content backup to the owner's private GitHub repository (Settings → Backup).
//!
//! Postgres holds every word the owner wrote; this keeps a second copy as plain Markdown so
//! losing the database does not lose the writing. [`run`] exports the content and pushes one
//! commit when anything changed; [`import_from_repository`] reads it back into any database
//! without overwriting what is already there. It copies content, never database dumps, and never
//! copies credentials.

pub mod archive;
pub mod collections;
pub mod export;
pub mod format;
pub mod images;
pub mod import;
pub mod pending;

use std::collections::BTreeMap;
use std::sync::{Arc, LazyLock};

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use time::{Date, Duration, OffsetDateTime, Time};
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::github_repo::{
    CommittedSync, GithubRepoClient, RepositoryAccess, parse_owner_and_repo,
};
use crate::infra::jobs::{JobRow, counted};
use crate::infra::secret_box;
use crate::infra::storage::LocalDiskStorage;

use self::format::CONTENT_DIR;
use self::import::ImportReport;

const SETTINGS_KEY: &str = "content_backup";
/// Names the backup among the background jobs.
pub const JOB_KEY: &str = "backup";
/// Scheduled runs happen at this hour, UTC, when the site is quietest.
const SCHEDULED_HOUR_UTC: u8 = 3;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Schedule {
    #[default]
    Off,
    Daily,
    Weekly,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct StoredSettings {
    repo: String,
    /// The token, sealed by [`secret_box`]. Never leaves the server.
    sealed_token: Option<String>,
    /// The last characters of the token, so Settings can show which one is stored.
    token_hint: Option<String>,
    schedule: Schedule,
    /// Whether a run also sends the uploads themselves, not only their list.
    #[serde(default)]
    copy_images: bool,
}

/// How much an export holds, for the choice between one with images and one without.
#[derive(Debug, Serialize, FromRow)]
pub struct ExportSizes {
    pub images: i64,
    pub image_bytes: i64,
    pub writing_bytes: i64,
}

/// What Settings shows: everything except the token.
#[derive(Debug, Serialize)]
pub struct BackupSettings {
    pub repo: String,
    pub has_token: bool,
    pub token_hint: Option<String>,
    pub schedule: Schedule,
    pub copy_images: bool,
    /// A backup, or the image copy that follows one, is going on now.
    pub running: bool,
    pub sizes: ExportSizes,
    pub runs: Vec<BackupRun>,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct BackupRun {
    pub id: Uuid,
    pub trigger: String,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub finished_at: Option<OffsetDateTime>,
    pub ok: Option<bool>,
    pub files: Option<i32>,
    pub files_changed: Option<i32>,
    pub commit_sha: Option<String>,
    pub commit_url: Option<String>,
    pub error: Option<String>,
    /// The image copy that follows the writing; all empty when the run did not copy images.
    pub images_total: Option<i32>,
    pub images_new: Option<i32>,
    pub images_there: Option<i32>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub images_done_at: Option<OffsetDateTime>,
    pub images_error: Option<String>,
}

const RUN_COLUMNS: &str = "id, trigger, started_at, finished_at, ok, files, files_changed, commit_sha, commit_url, error, \
     images_total, images_new, images_there, images_done_at, images_error";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Trigger {
    Manual,
    Schedule,
}

impl Trigger {
    fn as_str(self) -> &'static str {
        match self {
            Trigger::Manual => "manual",
            Trigger::Schedule => "schedule",
        }
    }
}

async fn stored_settings(pool: &PgPool) -> Result<StoredSettings, AppError> {
    let value: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(SETTINGS_KEY)
            .fetch_optional(pool)
            .await?;
    Ok(value
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

pub async fn settings(pool: &PgPool) -> Result<BackupSettings, AppError> {
    let stored = stored_settings(pool).await?;
    Ok(BackupSettings {
        repo: stored.repo,
        has_token: stored.sealed_token.is_some(),
        token_hint: stored.token_hint,
        schedule: stored.schedule,
        copy_images: stored.copy_images,
        running: is_running(),
        sizes: sqlx::query_as(
            "select count(*) as images, coalesce(sum(byte_size), 0)::bigint as image_bytes, \
                    (select coalesce(sum(octet_length(body_markdown)), 0)::bigint from documents where origin = 'owner') as writing_bytes \
             from media",
        )
        .fetch_one(pool)
        .await?,
        runs: recent_runs(pool, 10).await?,
    })
}

/// Saves the repository, schedule and (when given) a new token and whether to copy images. A blank token keeps the stored
/// one.
pub async fn save_settings(
    pool: &PgPool,
    repo: &str,
    new_token: Option<&str>,
    schedule: Schedule,
    copy_images: Option<bool>,
) -> Result<(), AppError> {
    if !repo.trim().is_empty() {
        parse_owner_and_repo(repo)?;
    }
    let mut stored = stored_settings(pool).await?;
    stored.repo = repo.trim().to_owned();
    stored.schedule = schedule;
    stored.copy_images = copy_images.unwrap_or(stored.copy_images);
    if let Some(token) = new_token.map(str::trim).filter(|token| !token.is_empty()) {
        stored.sealed_token = Some(secret_box::seal(token)?);
        stored.token_hint = Some(secret_box::hint(token));
    }
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(SETTINGS_KEY)
    .bind(serde_json::to_value(&stored).unwrap_or_default())
    .execute(pool)
    .await?;
    Ok(())
}

fn client_from(stored: &StoredSettings) -> Result<GithubRepoClient, AppError> {
    let sealed = stored.sealed_token.as_deref();
    if stored.repo.is_empty() || sealed.is_none() {
        return Err(AppError::Validation(
            "add a backup repository and an access token first".to_owned(),
        ));
    }
    GithubRepoClient::new(&stored.repo, &secret_box::open(sealed.unwrap_or_default())?)
}

/// Checks the stored repository and token without changing anything.
pub async fn test_connection(pool: &PgPool) -> Result<RepositoryAccess, AppError> {
    client_from(&stored_settings(pool).await?)?.inspect().await
}

/// Held while a backup runs, the image copy included; two at once would race to move the branch.
static RUNNING: LazyLock<Arc<tokio::sync::Mutex<()>>> = LazyLock::new(Arc::default);

pub fn is_running() -> bool {
    RUNNING.try_lock().is_err()
}

/// A backup whose writing is pushed, and the image copy still going on after it when images are copied. Dropping the
/// handle leaves the copy running; its outcome is on the run's row either way.
pub struct StartedBackup {
    pub run: BackupRun,
    pub images: Option<tokio::task::JoinHandle<Option<String>>>,
}

/// Exports the content and pushes it, recording the outcome. A failed push is a recorded run,
/// not an error: the caller shows it. Errors are only for a run that could not start. Images take a second each, so they
/// follow on their own.
pub async fn run(pool: &PgPool, trigger: Trigger) -> Result<StartedBackup, AppError> {
    let running = RUNNING
        .clone()
        .try_lock_owned()
        .map_err(|_| AppError::Validation("a backup is already running".to_owned()))?;
    let stored = stored_settings(pool).await?;
    let client = client_from(&stored)?;
    let run_id: Uuid =
        sqlx::query_scalar("insert into content_backup_runs (trigger) values ($1) returning id")
            .bind(trigger.as_str())
            .fetch_one(pool)
            .await?;
    let outcome = push(pool, &client).await;
    let (ok, files, changed, commit, error) = match &outcome {
        Ok(Pushed { files, commit, .. }) => (
            true,
            Some(*files as i32),
            Some(commit.as_ref().map_or(0, |c| c.files_changed as i32)),
            commit.clone(),
            None,
        ),
        Err(err) => {
            tracing::warn!("content backup failed: {err}");
            (false, None, None, None, Some(err.reason()))
        }
    };
    let run = sqlx::query_as::<_, BackupRun>(sqlx::AssertSqlSafe(format!(
        "update content_backup_runs set finished_at = now(), ok = $2, files = $3, \
         files_changed = $4, commit_sha = $5, commit_url = $6, error = $7 where id = $1 \
         returning {RUN_COLUMNS}",
    )))
    .bind(run_id)
    .bind(ok)
    .bind(files)
    .bind(changed)
    .bind(commit.as_ref().map(|c| c.sha.clone()))
    .bind(commit.as_ref().map(|c| c.url.clone()))
    .bind(error)
    .fetch_one(pool)
    .await?;
    let images = outcome.ok().filter(|_| stored.copy_images).map(|pushed| {
        let pool = pool.clone();
        tokio::spawn(async move {
            let _running = running;
            copy_images(&pool, &client, &pushed.branch, run_id).await
        })
    });
    Ok(StartedBackup { run, images })
}

/// The image half of a run, its outcome noted on the run's row. Returns what went wrong.
async fn copy_images(
    pool: &PgPool,
    client: &GithubRepoClient,
    branch: &str,
    run_id: Uuid,
) -> Option<String> {
    let copied = images::copy(pool, client, branch, &uploads(), run_id, images::PACE).await;
    let error = copied.err().map(|err| {
        tracing::warn!("image backup failed: {err}");
        err.reason()
    });
    let noted = sqlx::query(
        "update content_backup_runs set images_done_at = now(), images_error = $2 where id = $1",
    )
    .bind(run_id)
    .bind(&error)
    .execute(pool)
    .await;
    if let Err(err) = noted {
        tracing::warn!("the image backup's outcome was not recorded: {err}");
    }
    error
}

fn uploads() -> LocalDiskStorage {
    LocalDiskStorage::new(crate::config::upload_dir())
}

struct Pushed {
    branch: String,
    files: usize,
    commit: Option<CommittedSync>,
}

async fn push(pool: &PgPool, client: &GithubRepoClient) -> Result<Pushed, AppError> {
    let access = client.inspect().await?;
    if !access.private {
        return Err(AppError::Validation(
            "the backup repository is public; drafts and unpublished writing would be exposed, so backups only go to private repositories".to_owned(),
        ));
    }
    if !access.can_push {
        return Err(AppError::Validation(
            "the token cannot write to this repository (it needs Contents: read and write)"
                .to_owned(),
        ));
    }
    let files = export::snapshot(pool).await?;
    let message = format!("Back up content {}", OffsetDateTime::now_utc().date());
    let commit = client
        .sync_directory(&access.default_branch, CONTENT_DIR, &files, &message)
        .await?;
    Ok(Pushed {
        branch: access.default_branch,
        files: files.len(),
        commit,
    })
}

pub async fn recent_runs(pool: &PgPool, limit: i64) -> Result<Vec<BackupRun>, AppError> {
    Ok(sqlx::query_as::<_, BackupRun>(sqlx::AssertSqlSafe(format!(
        "select {RUN_COLUMNS} from content_backup_runs order by started_at desc limit $1",
    )))
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// The backup's files from the repository's default branch.
pub async fn fetch_backup_files(pool: &PgPool) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let client = client_from(&stored_settings(pool).await?)?;
    let branch = client.inspect().await?.default_branch;
    content_files(&client, &branch).await
}

async fn content_files(
    client: &GithubRepoClient,
    branch: &str,
) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let files = client.read_files_under(branch, CONTENT_DIR).await?;
    if files.is_empty() {
        return Err(AppError::Validation(
            "the repository has no backup under content/ yet".to_owned(),
        ));
    }
    Ok(files)
}

/// Reads the repository's backup and previews (`apply = false`) or applies it. The images it holds that this server lacks
/// are counted in the report and come back after it, since each has to be fetched and resized.
pub async fn import_from_repository(pool: &PgPool, apply: bool) -> Result<ImportReport, AppError> {
    let client = client_from(&stored_settings(pool).await?)?;
    let branch = client.inspect().await?.default_branch;
    let files = content_files(&client, &branch).await?;
    let missing = images::missing_here(pool, &client, &branch, &uploads(), &files).await?;
    let mut report = import::import(pool, &files, apply).await?;
    report.new_images = missing.len();
    if apply && !missing.is_empty() {
        let pool = pool.clone();
        tokio::spawn(async move {
            if let Err(err) = images::bring_back(&pool, &client, &uploads(), &missing).await {
                tracing::error!("bringing images back from the backup stopped: {err}");
            }
        });
    }
    Ok(report)
}

/// Whether a repository and token are saved, so a backup (or a restore drill) can run.
pub async fn is_configured(pool: &PgPool) -> Result<bool, AppError> {
    let stored = stored_settings(pool).await?;
    Ok(!stored.repo.is_empty() && stored.sealed_token.is_some())
}

pub async fn schedule(pool: &PgPool) -> Result<Schedule, AppError> {
    Ok(stored_settings(pool).await?.schedule)
}

/// The newest backup that finished: the commit it made (`None` when nothing had changed) and when it ran.
pub async fn newest_good_run(
    pool: &PgPool,
) -> Result<Option<(Option<String>, OffsetDateTime)>, AppError> {
    Ok(sqlx::query_as(
        "select (select commit_sha from content_backup_runs where ok and commit_sha is not null \
                 order by started_at desc limit 1), finished_at \
         from content_backup_runs where ok order by started_at desc limit 1",
    )
    .fetch_optional(pool)
    .await?)
}

/// The most recent scheduled slot at or before `now`: today at 03:00 UTC for daily, the latest
/// Sunday 03:00 UTC for weekly.
fn latest_slot(now: OffsetDateTime, schedule: Schedule) -> Option<OffsetDateTime> {
    let at_hour = |date: Date| {
        date.with_time(Time::from_hms(SCHEDULED_HOUR_UTC, 0, 0).ok()?)
            .assume_utc()
            .into()
    };
    let today: Option<OffsetDateTime> = at_hour(now.date());
    let today = today?;
    match schedule {
        Schedule::Off => None,
        Schedule::Daily => Some(if today <= now {
            today
        } else {
            today - Duration::days(1)
        }),
        Schedule::Weekly => {
            let days_since_sunday = i64::from(now.weekday().number_days_from_sunday());
            let this_sunday = today - Duration::days(days_since_sunday);
            Some(if this_sunday <= now {
                this_sunday
            } else {
                this_sunday - Duration::days(7)
            })
        }
    }
}

/// The first scheduled slot after `now`.
fn next_slot(now: OffsetDateTime, schedule: Schedule) -> Option<OffsetDateTime> {
    let every = match schedule {
        Schedule::Off => return None,
        Schedule::Daily => Duration::days(1),
        Schedule::Weekly => Duration::days(7),
    };
    latest_slot(now, schedule).map(|slot| slot + every)
}

/// The backup among the background jobs. `None` until a repository and token are saved.
pub async fn as_job(pool: &PgPool, now: OffsetDateTime) -> Result<Option<JobRow>, AppError> {
    let stored = stored_settings(pool).await?;
    if stored.repo.is_empty() || stored.sealed_token.is_none() {
        return Ok(None);
    }
    let last = recent_runs(pool, 1).await?.into_iter().next();
    let note = match last.as_ref().and_then(|run| run.files_changed) {
        None => String::new(),
        Some(0) => "nothing had changed".to_owned(),
        Some(changed) => format!("{} changed", counted(changed as usize, "file", "files")),
    };
    let runs = match stored.schedule {
        Schedule::Off => "only by hand",
        Schedule::Daily => "every day",
        Schedule::Weekly => "weekly",
    };
    let last = last.map(|run| {
        (
            run.started_at,
            run.finished_at,
            run.error.or(run.images_error),
        )
    });
    Ok(Some(JobRow {
        note,
        next_at: next_slot(now, stored.schedule),
        running: is_running(),
        by_hand: true,
        ..JobRow::own(JOB_KEY, "Copy writing to GitHub", runs, last)
    }))
}

/// Whether a scheduled run is owed: the latest slot has passed with no scheduled run since.
fn is_due(
    schedule: Schedule,
    last_scheduled_run: Option<OffsetDateTime>,
    now: OffsetDateTime,
) -> bool {
    let Some(slot) = latest_slot(now, schedule) else {
        return false;
    };
    last_scheduled_run.is_none_or(|last| last < slot)
}

const TICK: std::time::Duration = std::time::Duration::from_secs(600);

/// Checks every ten minutes whether the schedule owes a run. A failed run counts as the slot's
/// run, so a broken token is reported once per slot, not hammered.
pub fn spawn_scheduled_worker(pool: PgPool, hub: crate::infra::notifications::NotificationHub) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(TICK);
        loop {
            interval.tick().await;
            if let Err(err) = run_if_due(&pool, &hub).await {
                tracing::warn!("scheduled content backup check failed: {err}");
            }
        }
    });
}

async fn run_if_due(
    pool: &PgPool,
    hub: &crate::infra::notifications::NotificationHub,
) -> Result<(), AppError> {
    let stored = stored_settings(pool).await?;
    if stored.schedule == Schedule::Off || stored.sealed_token.is_none() {
        return Ok(());
    }
    let last: Option<OffsetDateTime> = sqlx::query_scalar(
        "select max(started_at) from content_backup_runs where trigger = 'schedule'",
    )
    .fetch_one(pool)
    .await?;
    if !is_due(stored.schedule, last, OffsetDateTime::now_utc()) {
        return Ok(());
    }
    let StartedBackup { run, images } = run(pool, Trigger::Schedule).await?;
    crate::infra::audit::record_system_event(
        pool,
        "scheduled content backup",
        "/api/admin/backup",
        serde_json::json!({ "ok": run.ok, "files_changed": run.files_changed, "commit": run.commit_url, "error": run.error }),
    )
    .await;
    let images_error = match images {
        Some(copying) => copying.await.unwrap_or_else(|err| Some(err.to_string())),
        None => None,
    };
    let failed = if run.ok == Some(false) {
        Some((
            "Content backup failed",
            run.error
                .unwrap_or_else(|| "The backup could not be pushed.".to_owned()),
        ))
    } else {
        images_error.map(|error| ("Image backup failed", error))
    };
    if let Some((title, reason)) = failed {
        let repo = crate::infra::notifications::PgNotificationRepository::new(pool.clone());
        crate::infra::notifications::insert_notification(
            &repo,
            hub,
            "backup",
            title,
            &reason,
            Some("/admin/settings/backup"),
            None,
        )
        .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn the_next_slot_is_always_ahead() {
        let at_slot = datetime!(2026-11-02 03:00 UTC);
        assert_eq!(
            next_slot(at_slot, Schedule::Daily),
            Some(datetime!(2026-11-03 03:00 UTC))
        );
        assert_eq!(next_slot(at_slot, Schedule::Off), None);
    }

    #[test]
    fn daily_slot_is_this_mornings_once_it_has_passed_and_yesterdays_before() {
        let after = datetime!(2026-11-02 09:00 UTC);
        let before = datetime!(2026-11-02 02:00 UTC);
        assert_eq!(
            latest_slot(after, Schedule::Daily),
            Some(datetime!(2026-11-02 03:00 UTC))
        );
        assert_eq!(
            latest_slot(before, Schedule::Daily),
            Some(datetime!(2026-11-01 03:00 UTC))
        );
    }

    #[test]
    fn weekly_slot_is_the_latest_sunday_morning() {
        let monday = datetime!(2026-11-02 09:00 UTC);
        let sunday_early = datetime!(2026-11-01 01:00 UTC);
        assert_eq!(
            latest_slot(monday, Schedule::Weekly),
            Some(datetime!(2026-11-01 03:00 UTC))
        );
        assert_eq!(
            latest_slot(sunday_early, Schedule::Weekly),
            Some(datetime!(2026-10-25 03:00 UTC))
        );
    }

    #[test]
    fn a_run_is_owed_until_one_starts_after_the_slot() {
        let now = datetime!(2026-11-02 09:00 UTC);
        assert!(is_due(Schedule::Daily, None, now));
        assert!(is_due(
            Schedule::Daily,
            Some(datetime!(2026-11-01 03:00:30 UTC)),
            now
        ));
        assert!(!is_due(
            Schedule::Daily,
            Some(datetime!(2026-11-02 03:00:30 UTC)),
            now
        ));
        assert!(!is_due(Schedule::Off, None, now));
    }
}
