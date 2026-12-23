//! Work that keeps a core busy (linting, diffing, rendering or parsing a whole document), kept off the async workers that
//! answer pages and carry the runs' words (docs/AGENT-PLAN.md §37.1). A long article takes 20 to 70 ms of it.
//!
//! [`run`] is for work a visitor or a run can ask for many times over. The production machine has two cores for everything
//! on it, so one such job runs at a time and the rest wait in line. A caller that goes away while it waits leaves the line,
//! and a line that is full refuses at once. [`in_place`] is for work the owner does once (a save) and work that borrows what
//! it reads: it starts at once and refuses nothing.

use std::sync::atomic::{AtomicUsize, Ordering};

use tokio::sync::Semaphore;

use crate::error::AppError;

/// How many jobs may use a core at once.
const AT_ONCE: usize = 1;
/// How many may wait. A run asks for one at a time, so more than this is a pile-up, not a busy minute.
const MOST_WAITING: usize = 32;

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum CpuError {
    #[error("the server is busy checking other documents; try again in a moment")]
    Full,
    #[error("the check broke off")]
    Broken,
}

impl From<CpuError> for AppError {
    fn from(error: CpuError) -> Self {
        Self::Busy(error.to_string())
    }
}

/// The line in front of the core. The process has one, because it has one set of cores.
struct Line {
    free: Semaphore,
    waiting: AtomicUsize,
    most_waiting: usize,
}

static LINE: Line = Line::new(AT_ONCE, MOST_WAITING);

/// A place in the line, given up when the wait ends, however it ends.
struct Place<'a>(&'a AtomicUsize);

impl Drop for Place<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

impl Line {
    const fn new(at_once: usize, most_waiting: usize) -> Self {
        Self {
            free: Semaphore::const_new(at_once),
            waiting: AtomicUsize::new(0),
            most_waiting,
        }
    }

    async fn run<T: Send + 'static>(
        &'static self,
        job: impl FnOnce() -> T + Send + 'static,
    ) -> Result<T, CpuError> {
        let place = Place(&self.waiting);
        if self.waiting.fetch_add(1, Ordering::Relaxed) >= self.most_waiting {
            return Err(CpuError::Full);
        }
        let turn = self.free.acquire().await.map_err(|_| CpuError::Broken)?;
        drop(place);
        // The turn goes with the job: a caller that leaves now cannot stop it, and the core is still in use.
        tokio::task::spawn_blocking(move || {
            let _turn = turn;
            job()
        })
        .await
        .map_err(|_| CpuError::Broken)
    }
}

/// Runs `job` when a core is free and gives back what it made.
pub async fn run<T: Send + 'static>(
    job: impl FnOnce() -> T + Send + 'static,
) -> Result<T, CpuError> {
    LINE.run(job).await
}

/// Runs `job` here and now, after handing this worker's other tasks to another thread, so only the caller waits for it.
pub fn in_place<T>(job: impl FnOnce() -> T) -> T {
    // A runtime with one thread (the tests) has no other worker to hand its tasks to, and a command has no runtime at all.
    match tokio::runtime::Handle::try_current().map(|handle| handle.runtime_flavor()) {
        Ok(tokio::runtime::RuntimeFlavor::MultiThread) => tokio::task::block_in_place(job),
        _ => job(),
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc;
    use std::time::Duration;

    use super::*;

    fn line(most_waiting: usize) -> &'static Line {
        Box::leak(Box::new(Line::new(1, most_waiting)))
    }

    /// Takes the core until the sender is dropped.
    fn hold(line: &'static Line) -> mpsc::Sender<()> {
        let (let_go, held) = mpsc::channel::<()>();
        tokio::spawn(line.run(move || {
            let _ = held.recv();
        }));
        let_go
    }

    #[tokio::test]
    async fn the_workers_keep_going_while_a_job_holds_the_core() {
        let line = line(4);
        let let_go = hold(line);

        // On a runtime with one thread this timer could not fire if the job were on it.
        tokio::time::sleep(Duration::from_millis(5)).await;
        drop(let_go);

        assert_eq!(line.run(|| 2 + 2).await, Ok(4));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 1)]
    async fn the_only_worker_answers_others_while_a_job_runs_in_place() {
        let (answered, heard) = mpsc::channel();
        let job = tokio::spawn(async move {
            tokio::spawn(async move {
                let _ = answered.send(());
            });
            // The task just spawned sits in this worker's queue: without the hand-over it could only run after the job.
            in_place(|| heard.recv_timeout(Duration::from_secs(5)))
        });
        assert_eq!(job.await.expect("joined"), Ok(()));
    }

    #[tokio::test]
    async fn a_full_line_refuses_and_a_caller_that_leaves_makes_room() {
        let line = line(1);
        let let_go = hold(line);
        tokio::time::sleep(Duration::from_millis(5)).await;

        let waiting = tokio::spawn(line.run(|| ()));
        tokio::task::yield_now().await;
        assert_eq!(line.run(|| ()).await, Err(CpuError::Full));

        waiting.abort();
        let _ = waiting.await;
        let next = tokio::spawn(line.run(|| "ran"));
        tokio::task::yield_now().await;
        drop(let_go);
        assert_eq!(next.await.expect("joined"), Ok("ran"));
    }

    #[tokio::test]
    async fn a_job_that_panics_gives_the_core_back() {
        let line = line(1);
        let broken: Result<(), CpuError> = line.run(|| panic!("malformed")).await;
        assert_eq!(broken, Err(CpuError::Broken));
        assert_eq!(line.run(|| 1).await, Ok(1));
    }
}
