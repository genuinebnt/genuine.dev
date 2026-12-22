//! Background jobs across a restart, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like the other database
//! tests.

mod support;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use genuine_dev::error::AppError;
use genuine_dev::infra::jobs::{DAY, JobSpec, JobState, Jobs};
use sqlx::PgPool;
use support::fresh_database;

const CLEANUP: JobSpec = JobSpec {
    key: "cleanup",
    title: "Clean up",
    every: DAY,
    first_after: Duration::ZERO,
    by_hand: true,
};

/// A server's jobs: one that fails every time it runs, and how often it has.
fn a_server(pool: &PgPool, spec: JobSpec) -> (Jobs, Arc<AtomicUsize>) {
    let jobs = Jobs::new(pool.clone());
    let runs = Arc::new(AtomicUsize::new(0));
    let counter = runs.clone();
    jobs.spawn(spec, move || {
        counter.fetch_add(1, Ordering::SeqCst);
        async { Err(AppError::Validation("the disk is full".to_owned())) }
    });
    (jobs, runs)
}

async fn settled(jobs: &Jobs, ready: impl Fn(&JobState) -> bool) -> JobState {
    for _ in 0..200 {
        let state = jobs.list().remove(0);
        if ready(&state) {
            return state;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the job never got there: {:?}", jobs.list());
}

#[tokio::test]
async fn a_restart_remembers_a_daily_jobs_last_run_and_does_not_run_it_again_until_asked() {
    let pool = fresh_database().await;
    let (first, _) = a_server(&pool, CLEANUP);
    let ran = settled(&first, |job| job.last.is_some() && !job.running).await;
    let run = ran.last.expect("it ran");
    assert_eq!(run.error.as_deref(), Some("the disk is full"));

    let (restarted, runs) = a_server(&pool, CLEANUP);
    let waiting = settled(&restarted, |job| job.next_at.is_some()).await;
    let next_at = waiting.next_at.expect("a next run");
    assert!((next_at - (run.started_at + DAY)).abs() < Duration::from_secs(1));
    assert_eq!(
        waiting.last.expect("remembered").error.as_deref(),
        Some("the disk is full")
    );
    assert_eq!(runs.load(Ordering::SeqCst), 0);

    assert!(restarted.run_now("cleanup"));
    settled(&restarted, |job| !job.running).await;
    assert_eq!(runs.load(Ordering::SeqCst), 1);
    assert!(!restarted.run_now("unknown"));
}

#[tokio::test]
async fn a_job_that_is_not_safe_by_hand_cannot_be_started() {
    let pool = fresh_database().await;
    let (jobs, _) = a_server(
        &pool,
        JobSpec {
            by_hand: false,
            ..CLEANUP
        },
    );
    assert!(!jobs.run_now("cleanup"));
}
