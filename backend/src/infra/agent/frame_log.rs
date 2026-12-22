//! What running tools said, kept in Postgres (docs/AGENT-PLAN.md §53): the host side of `agent_runtime::hub::FrameLog`.

use agent_core::{Frame, RunId};
use agent_runtime::hub::FrameLog;
use serde::Serialize;
use sqlx::PgPool;
use tokio::sync::mpsc;

/// How many frames may wait for the writer. A tool that talks faster than the database listens loses the surplus: the live
/// stream still has every frame, and this is only the trace kept for later.
const WAITING: usize = 512;

/// Writes tool frames to `agent_run_frames` from a task of its own, so the driver never waits for the database.
pub struct PgFrameLog {
    queue: mpsc::Sender<(RunId, Frame)>,
}

impl PgFrameLog {
    /// A log over `pool`. Must be called inside the runtime: it starts the writer.
    pub fn spawn(pool: PgPool) -> Self {
        let (queue, mut waiting) = mpsc::channel::<(RunId, Frame)>(WAITING);
        tokio::spawn(async move {
            while let Some((run, frame)) = waiting.recv().await {
                if let Err(error) = write(&pool, run, &frame).await {
                    tracing::warn!(%error, "a tool frame could not be kept");
                }
            }
        });
        Self { queue }
    }
}

impl FrameLog for PgFrameLog {
    fn record(&self, run: RunId, frame: &Frame) {
        // A full queue drops the frame on purpose; see `WAITING`.
        let _ = self.queue.try_send((run, frame.clone()));
    }
}

async fn write(pool: &PgPool, run: RunId, frame: &Frame) -> Result<(), sqlx::Error> {
    let value = serde_json::to_value(frame).map_err(|error| sqlx::Error::Encode(error.into()))?;
    let kind = value
        .get("t")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("frame")
        .to_owned();
    sqlx::query("insert into agent_run_frames (run_id, kind, frame) values ($1, $2, $3)")
        .bind(run.0)
        .bind(kind)
        .bind(value)
        .execute(pool)
        .await
        .map(|_| ())
}

/// One kept frame, with when it was said.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct KeptFrame {
    /// When it was kept.
    #[serde(with = "time::serde::rfc3339")]
    pub at: time::OffsetDateTime,
    /// `progress`, `partial` or `heartbeat`.
    pub kind: String,
    /// The frame as the stream carried it.
    pub frame: serde_json::Value,
}

/// What a run's tools said, in order.
pub async fn of_run(pool: &PgPool, run: RunId) -> Result<Vec<KeptFrame>, sqlx::Error> {
    sqlx::query_as("select at, kind, frame from agent_run_frames where run_id = $1 order by id")
        .bind(run.0)
        .fetch_all(pool)
        .await
}
