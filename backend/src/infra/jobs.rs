//! What the server does on its own, and how each of it went (Analytics → Server → Background jobs).
//!
//! A job is a piece of work with a rhythm. [`Jobs::spawn`] runs it, keeps when it last ran and what came of it, and lets the
//! owner run it now when that is harmless. Work that keeps its own schedule and history (backups, the digest) is not a job
//! here; the page reads those from their own tables.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::Notify;

use crate::error::AppError;

/// What a run says about itself in a line, like "412 links, 3 broken". Empty when there is nothing to say.
pub type JobOutcome = Result<String, AppError>;

/// A run is remembered over a restart when its job runs this seldom; a frequent one has run again before anyone looks.
const REMEMBERED_FROM: Duration = Duration::from_secs(60 * 60);

pub const HOUR: Duration = Duration::from_secs(60 * 60);
pub const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[derive(Debug, Clone, Copy)]
pub struct JobSpec {
    /// Names the job in its address and in `job_runs`; never changed once used.
    pub key: &'static str,
    pub title: &'static str,
    pub every: Duration,
    /// How long after a start it may first run: a deploy restarts the server, and the first minute is busy enough.
    pub first_after: Duration,
    /// Whether the owner may run it now: only what is harmless twice in a row and sends nothing to readers.
    pub by_hand: bool,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct LastRun {
    pub started_at: OffsetDateTime,
    pub took_ms: i64,
    pub note: String,
    pub error: Option<String>,
}

/// One line of the page: a job of [`Jobs`], or work that keeps its own schedule and history.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct JobRow {
    pub key: &'static str,
    pub title: &'static str,
    /// "every 30 s", "weekly", "after each change".
    pub runs: String,
    pub note: String,
    pub error: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_at: Option<OffsetDateTime>,
    pub took_ms: Option<i64>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub next_at: Option<OffsetDateTime>,
    pub running: bool,
    pub by_hand: bool,
}

/// How the last run of work that keeps its own history went: its start and end, and why it failed.
pub type OwnRun = (OffsetDateTime, Option<OffsetDateTime>, Option<String>);

impl JobRow {
    /// Work that keeps its own schedule, from the last run in its own table.
    pub fn own(key: &'static str, title: &'static str, runs: &str, last: Option<OwnRun>) -> Self {
        let (last_at, ended_at, error) = match last {
            Some((started, ended, error)) => (Some(started), ended, error),
            None => (None, None, None),
        };
        Self {
            key,
            title,
            runs: runs.to_owned(),
            note: String::new(),
            error,
            last_at,
            took_ms: last_at
                .zip(ended_at)
                .map(|(started, ended)| milliseconds(ended - started)),
            next_at: None,
            running: false,
            by_hand: false,
        }
    }
}

impl From<JobState> for JobRow {
    fn from(job: JobState) -> Self {
        let last = job.last;
        Self {
            key: job.spec.key,
            title: job.spec.title,
            runs: every_in_words(job.spec.every),
            note: last
                .as_ref()
                .map_or_else(String::new, |run| run.note.clone()),
            error: last.as_ref().and_then(|run| run.error.clone()),
            last_at: last.as_ref().map(|run| run.started_at),
            took_ms: last.map(|run| run.took_ms),
            next_at: job.next_at,
            running: job.running,
            by_hand: job.spec.by_hand,
        }
    }
}

fn every_in_words(every: Duration) -> String {
    let seconds = every.as_secs();
    let (number, unit, word) = match seconds {
        s if s >= DAY.as_secs() => (s / DAY.as_secs(), "days", "day"),
        s if s >= HOUR.as_secs() => (s / HOUR.as_secs(), "h", "hour"),
        s if s >= 60 => (s / 60, "min", "minute"),
        s => (s, "s", "second"),
    };
    match number {
        1 => format!("every {word}"),
        _ => format!("every {number} {unit}"),
    }
}

fn milliseconds(took: time::Duration) -> i64 {
    i64::try_from(took.whole_milliseconds()).unwrap_or(i64::MAX)
}

/// A job and where it stands.
#[derive(Debug, Clone)]
pub struct JobState {
    pub spec: JobSpec,
    pub last: Option<LastRun>,
    pub next_at: Option<OffsetDateTime>,
    pub running: bool,
}

struct Job {
    state: JobState,
    asked: Arc<Notify>,
}

/// The jobs of this server. Cheap to clone; every clone is the same list.
#[derive(Clone)]
pub struct Jobs {
    pool: PgPool,
    list: Arc<Mutex<Vec<Job>>>,
}

impl Jobs {
    pub fn new(pool: PgPool) -> Self {
        Self {
            pool,
            list: Arc::default(),
        }
    }

    /// Runs `work` in the background every `spec.every` until the server stops, counting from its last run before the
    /// restart when that is remembered. A run that fails is noted and logged, and the next one comes as planned.
    pub fn spawn<Work, Run>(&self, spec: JobSpec, work: Work)
    where
        Work: Fn() -> Run + Send + 'static,
        Run: Future<Output = JobOutcome> + Send,
    {
        let asked = Arc::new(Notify::new());
        self.lock().push(Job {
            state: JobState {
                spec,
                last: None,
                next_at: None,
                running: false,
            },
            asked: asked.clone(),
        });
        let jobs = self.clone();
        tokio::spawn(async move {
            let last = jobs.remembered(spec).await;
            let mut next_at = first_run(spec, last.as_ref(), OffsetDateTime::now_utc());
            jobs.update(spec.key, |job| job.last = last);
            loop {
                jobs.update(spec.key, |job| job.next_at = Some(next_at));
                let wait = Duration::try_from(next_at - OffsetDateTime::now_utc());
                tokio::select! {
                    () = tokio::time::sleep(wait.unwrap_or_default()) => {}
                    () = asked.notified() => {}
                }
                jobs.update(spec.key, |job| job.running = true);
                let started_at = OffsetDateTime::now_utc();
                let outcome = work().await;
                let run = last_run(started_at, OffsetDateTime::now_utc(), outcome);
                if let Some(error) = &run.error {
                    tracing::warn!(job = spec.key, %error, "a background job failed");
                }
                jobs.remember(spec, &run).await;
                jobs.update(spec.key, |job| {
                    job.running = false;
                    job.last = Some(run);
                });
                next_at = started_at + spec.every;
            }
        });
    }

    pub fn list(&self) -> Vec<JobState> {
        self.lock().iter().map(|job| job.state.clone()).collect()
    }

    /// Starts a job at once instead of at its time. `false` when no job the owner may start has that key. One that is
    /// running already runs once more after.
    pub fn run_now(&self, key: &str) -> bool {
        let mut list = self.lock();
        let Some(job) = list
            .iter_mut()
            .find(|job| job.state.spec.key == key && job.state.spec.by_hand)
        else {
            return false;
        };
        job.state.running = true;
        job.asked.notify_one();
        true
    }

    /// Starts `key` without waiting for its next turn, because work for it has just arrived. Asked during a run, it runs
    /// once more when that one ends.
    pub fn wake(&self, key: &str) {
        if let Some(job) = self.lock().iter().find(|job| job.state.spec.key == key) {
            job.asked.notify_one();
        }
    }

    fn update(&self, key: &str, change: impl FnOnce(&mut JobState)) {
        if let Some(job) = self.lock().iter_mut().find(|job| job.state.spec.key == key) {
            change(&mut job.state);
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Vec<Job>> {
        self.list.lock().unwrap_or_else(|held| held.into_inner())
    }

    async fn remembered(&self, spec: JobSpec) -> Option<LastRun> {
        if spec.every < REMEMBERED_FROM {
            return None;
        }
        sqlx::query_as("select started_at, took_ms, note, error from job_runs where key = $1")
            .bind(spec.key)
            .fetch_optional(&self.pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(job = spec.key, %error, "a job's last run could not be read");
                None
            })
    }

    async fn remember(&self, spec: JobSpec, run: &LastRun) {
        if spec.every < REMEMBERED_FROM {
            return;
        }
        let saved = sqlx::query(
            "insert into job_runs (key, started_at, took_ms, note, error) values ($1, $2, $3, $4, $5)
             on conflict (key) do update set started_at = excluded.started_at, took_ms = excluded.took_ms,
                 note = excluded.note, error = excluded.error",
        )
        .bind(spec.key)
        .bind(run.started_at)
        .bind(run.took_ms)
        .bind(&run.note)
        .bind(&run.error)
        .execute(&self.pool)
        .await;
        if let Err(error) = saved {
            tracing::warn!(job = spec.key, %error, "a job's run could not be saved");
        }
    }
}

/// When a job runs first after a start: at its usual time, but never in the first moments.
fn first_run(spec: JobSpec, last: Option<&LastRun>, now: OffsetDateTime) -> OffsetDateTime {
    let earliest = now + spec.first_after;
    last.map_or(earliest, |run| (run.started_at + spec.every).max(earliest))
}

fn last_run(started_at: OffsetDateTime, ended_at: OffsetDateTime, outcome: JobOutcome) -> LastRun {
    let (note, error) = match outcome {
        Ok(note) => (note, None),
        Err(error) => (String::new(), Some(error.reason())),
    };
    LastRun {
        started_at,
        took_ms: milliseconds(ended_at - started_at),
        note,
        error,
    }
}

/// "1 link", "3 links": the counts jobs report. `many` is the word for any other number.
pub fn counted(number: usize, one: &str, many: &str) -> String {
    format!("{number} {}", if number == 1 { one } else { many })
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    const DAILY: JobSpec = JobSpec {
        key: "daily",
        title: "Daily",
        every: DAY,
        first_after: Duration::from_secs(60),
        by_hand: true,
    };

    fn ran_at(started_at: OffsetDateTime) -> LastRun {
        last_run(started_at, started_at, Ok(String::new()))
    }

    #[test]
    fn a_restart_keeps_a_jobs_hour_and_an_overdue_job_waits_out_the_first_minute() {
        let now = datetime!(2026-12-22 10:00 UTC);
        let this_morning = ran_at(datetime!(2026-12-22 03:10 UTC));
        assert_eq!(
            first_run(DAILY, Some(&this_morning), now),
            datetime!(2026-12-23 03:10 UTC)
        );
        let last_week = ran_at(datetime!(2026-12-15 03:10 UTC));
        assert_eq!(
            first_run(DAILY, Some(&last_week), now),
            datetime!(2026-12-22 10:01 UTC)
        );
        assert_eq!(first_run(DAILY, None, now), datetime!(2026-12-22 10:01 UTC));
    }

    #[test]
    fn says_how_often_a_job_runs() {
        let said = [30, 60, 900, 3600, 6 * 3600, 24 * 3600]
            .map(|seconds| every_in_words(Duration::from_secs(seconds)));
        assert_eq!(
            said,
            [
                "every 30 s",
                "every minute",
                "every 15 min",
                "every hour",
                "every 6 h",
                "every day"
            ]
        );
    }

    #[test]
    fn a_failed_run_says_why() {
        let at = datetime!(2026-12-22 03:10 UTC);
        let run = last_run(at, at, Err(AppError::Validation("no answer".to_owned())));
        assert_eq!(run.error.as_deref(), Some("no answer"));
    }
}
