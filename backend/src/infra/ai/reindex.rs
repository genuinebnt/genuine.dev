//! The corpus reindex as a background job the Settings page can watch and pause.
//!
//! One run at a time. It reports progress after every group of documents, and a
//! pause takes effect at the next group boundary, so everything finished so far
//! stays stored; "changed only" then picks up what's left.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use sqlx::PgPool;

use super::pipeline::{self, ReindexOutcome, Stored};
use crate::app::ports::ContentRepository;
use crate::error::AppError;
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::embeddings_repo;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::repo::PgContentRepository;

/// What the Embeddings panel shows while a reindex runs, and after.
#[derive(Debug, Clone, Default, Serialize)]
pub struct ReindexProgress {
    pub running: bool,
    pub pausing: bool,
    pub done: usize,
    pub total: usize,
    pub failed: usize,
}

/// Which documents a run re-embeds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReindexScope {
    Everything,
    ChangedOnly,
}

impl ReindexScope {
    /// The run's line in the usage log.
    fn label(self) -> &'static str {
        match self {
            ReindexScope::Everything => "Indexed every page again",
            ReindexScope::ChangedOnly => "Indexed the changed pages",
        }
    }
}

#[derive(Clone, Default)]
pub struct Reindexer {
    progress: Arc<Mutex<ReindexProgress>>,
    pause: Arc<AtomicBool>,
}

impl Reindexer {
    pub fn progress(&self) -> ReindexProgress {
        self.progress
            .lock()
            .expect("reindex progress poisoned")
            .clone()
    }

    /// Asks a running reindex to stop after the group it's on.
    pub fn pause(&self) {
        let mut progress = self.progress.lock().expect("reindex progress poisoned");
        if progress.running {
            progress.pausing = true;
            self.pause.store(true, Ordering::SeqCst);
        }
    }

    /// Starts a run in the background, or reports the one already running.
    pub async fn start(
        &self,
        pool: PgPool,
        hub: NotificationHub,
        scope: ReindexScope,
    ) -> Result<ReindexProgress, AppError> {
        if self.progress().running {
            return Ok(self.progress());
        }
        ai_usage::admit_upkeep(&pool).await?;
        let settings = super::embeddings::load_settings(&pool).await;
        let mut documents = PgContentRepository::new(pool.clone()).list_all().await?;
        let stored = match scope {
            ReindexScope::Everything => Stored::Replace,
            ReindexScope::ChangedOnly => Stored::Reuse,
        };
        if scope == ReindexScope::ChangedOnly {
            let stale = embeddings_repo::stale_document_ids(&pool, &settings.model).await?;
            documents.retain(|doc| stale.contains(&doc.id));
        }

        {
            let mut progress = self.progress.lock().expect("reindex progress poisoned");
            // Another request may have started a run while this one was loading.
            if progress.running {
                return Ok(progress.clone());
            }
            *progress = ReindexProgress {
                running: true,
                total: documents.len(),
                ..ReindexProgress::default()
            };
        }
        self.pause.store(false, Ordering::SeqCst);

        let job = self.clone();
        tokio::spawn(async move {
            let call = Call::by_owner(&pool, CallKind::Embeddings, scope.label());
            let on_group = |so_far: &ReindexOutcome| {
                job.report(so_far);
                !job.pause.load(Ordering::SeqCst)
            };
            let outcome =
                pipeline::reembed_all(&pool, &settings, call, &documents, stored, on_group).await;
            job.finish(&pool, &hub, &outcome).await;
        });
        Ok(self.progress())
    }

    fn report(&self, so_far: &ReindexOutcome) {
        let mut progress = self.progress.lock().expect("reindex progress poisoned");
        progress.done = so_far.done;
        progress.failed = so_far.failed;
    }

    async fn finish(&self, pool: &PgPool, hub: &NotificationHub, outcome: &ReindexOutcome) {
        let (total, paused) = {
            let mut progress = self.progress.lock().expect("reindex progress poisoned");
            progress.running = false;
            progress.done = outcome.done;
            progress.failed = outcome.failed;
            let paused = progress.pausing;
            progress.pausing = false;
            (progress.total, paused)
        };
        // One summary notification, not one per document; per-document failures stay
        // in the log so a bad run doesn't flood the notification panel.
        // A run that left pages out is a failure to act on; only a clean one may clear earlier failures.
        let (kind, title, body) = if paused {
            (
                "reindex_complete",
                "Reindex paused",
                format!("{} of {total} pages", outcome.done),
            )
        } else if outcome.failed > 0 {
            (
                "reindex_failed",
                "Reindex left pages out",
                format!("{} of {total} pages failed", outcome.failed),
            )
        } else {
            (
                "reindex_complete",
                "Reindex finished",
                format!("{total} pages"),
            )
        };
        let repo = PgNotificationRepository::new(pool.clone());
        if let Err(err) = insert_notification(
            &repo,
            hub,
            kind,
            title,
            &body,
            Some("/admin/settings/ai?tab=models"),
            None,
        )
        .await
        {
            tracing::warn!(error = %err, "failed to record the reindex notification");
        }
    }
}
