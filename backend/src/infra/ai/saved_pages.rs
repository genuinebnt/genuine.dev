//! Keeps search by meaning up to date with what the owner saves, as a background job.
//!
//! An open draft saves itself every few seconds of typing. Indexing each of those saves would send the draft to the
//! provider dozens of times an hour, so a page is taken once nobody has saved it for [`SETTLED`], and then only the parts
//! whose words changed are sent. Until then it is found by its words, as every page is.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use sqlx::PgPool;

use super::embeddings;
use super::hold_off::HoldOff;
use super::pipeline::{self, Stored};
use crate::app::ports::ContentRepository;
use crate::domain::{AiFeature, Document, Slug};
use crate::error::AppError;
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::embeddings_repo;
use crate::infra::jobs::{JobOutcome, counted};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::repo::PgContentRepository;

/// How long a page is left alone after a save.
pub const SETTLED: Duration = Duration::from_secs(2 * 60);
/// A failure is told to the owner when it has come back this often: by then it is not a passing one.
const TOLD_AFTER: u32 = 3;

/// The job. It remembers failures, so a provider that refuses is asked less and less often.
pub struct SavedPages {
    pool: PgPool,
    hub: NotificationHub,
    hold_off: Mutex<HoldOff>,
}

impl SavedPages {
    pub fn new(pool: PgPool, hub: NotificationHub) -> Self {
        Self {
            pool,
            hub,
            hold_off: Mutex::default(),
        }
    }

    /// Indexes the pages that are due, unless there is nothing to do it with or a failure is being waited out.
    pub async fn run_due(&self) -> JobOutcome {
        if self.hold_off().waits(Instant::now()) {
            return Ok("waiting before the next try".to_owned());
        }
        let settings = embeddings::load_settings(&self.pool).await;
        if embeddings::resolve_api_key(&settings).is_none() {
            return Ok(String::new());
        }
        // Nothing searches the index while its switch is off; switching it on brings it up to date.
        match ai_usage::admit(&self.pool, AiFeature::Passages).await {
            Err(AppError::AiPaused(reason)) => return Ok(reason),
            Err(error) => return Err(error),
            Ok(_) => {}
        }
        let documents = due(&self.pool, &settings.model, SETTLED).await?;
        if documents.is_empty() {
            return Ok(String::new());
        }
        let call = self.call_for(&documents);
        let outcome = pipeline::reembed_all(
            &self.pool,
            &settings,
            call,
            &documents,
            Stored::Reuse,
            |_| true,
        )
        .await;
        let Some(problem) = outcome.problem else {
            self.hold_off().worked();
            return Ok(format!(
                "{}, {} sent",
                counted(outcome.done, "page", "pages"),
                counted(outcome.chunks, "part", "parts"),
            ));
        };
        let times = self.hold_off().failed(Instant::now());
        if times == TOLD_AFTER {
            self.tell(&documents[0], &problem).await;
        }
        Err(AppError::Ai(problem))
    }

    /// One page is named in the usage log; the parts of several may share a request.
    fn call_for(&self, documents: &[Document]) -> Call {
        let call = |label| Call::by_itself(&self.pool, CallKind::Embeddings, label);
        match documents {
            [page] => call("Saved").about(page.id),
            _ => call("Saved pages"),
        }
    }

    fn hold_off(&self) -> std::sync::MutexGuard<'_, HoldOff> {
        self.hold_off.lock().unwrap_or_else(PoisonError::into_inner)
    }

    async fn tell(&self, page: &Document, problem: &str) {
        let told = insert_notification(
            &PgNotificationRepository::new(self.pool.clone()),
            &self.hub,
            "reembed_failed",
            "Re-embedding failed",
            &format!("{} — {problem}", page.title),
            Some(&format!("/admin/edit/{}", page.slug)),
            Some(&page.slug),
        )
        .await;
        if let Err(error) = told {
            tracing::warn!(%error, "failed to record re-embed-failed notification");
        }
    }
}

/// The saved pages whose index is behind, left alone for `settled`.
pub async fn due(pool: &PgPool, model: &str, settled: Duration) -> Result<Vec<Document>, AppError> {
    let content = PgContentRepository::new(pool.clone());
    let mut documents = Vec::new();
    for slug in embeddings_repo::unindexed_saves(pool, model, settled).await? {
        if let Ok(slug) = Slug::parse(&slug)
            && let Some(document) = content.get_by_slug(&slug).await?
        {
            documents.push(document);
        }
    }
    Ok(documents)
}
