//! One run of the detectors: gather what they read, detect, reconcile with the store, write the plan.

use std::time::Duration;

use agent_insights::{Finding, reconcile};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;

use super::pack::{DocFact, InsightInput, detectors};
use super::store::PgInsightStore;
use crate::app::ports::ContentRepository;
use crate::domain::{Document, Kind};
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::health::{PgContentHealth, images_without_alt};
use crate::infra::{ai_usage, backups};

/// How many backup runs to look back through for the newest good one.
const BACKUP_LOOKBACK: i64 = 30;
/// Findings are cheap to recompute, so an hourly pass keeps the screen fresh without a trigger on every save.
const RUN_EVERY: Duration = Duration::from_secs(3600);
const FIRST_RUN_DELAY: Duration = Duration::from_secs(90);

fn has_cover(document: &Document) -> bool {
    let from_metadata = match document.metadata.get("cover") {
        Some(JsonValue::String(text)) => !text.trim().is_empty(),
        Some(JsonValue::Object(map)) => !map.is_empty(),
        _ => false,
    };
    from_metadata
        || document
            .cover_image
            .as_deref()
            .is_some_and(|image| !image.trim().is_empty())
}

fn fact_of(document: &Document) -> DocFact {
    let published = document.status() == crate::domain::Status::Published;
    DocFact {
        slug: document.slug.clone(),
        title: document.title.clone(),
        is_post: document.kind == Kind::Post,
        status: document.status(),
        updated_at: document.updated_at,
        published_at: document.published_at(),
        words: document.body_markdown.split_whitespace().count(),
        has_cover: has_cover(document),
        has_summary: document
            .summary
            .as_deref()
            .is_some_and(|summary| !summary.trim().is_empty()),
        // Parsing every draft's HTML for a check that only concerns live pages would be wasted work.
        images_without_alt: if published {
            images_without_alt(&document.body_html)
        } else {
            0
        },
    }
}

/// Reads everything the detectors ask about, once.
pub async fn gather(pool: &PgPool, content: &SharedContentRepo) -> Result<InsightInput, AppError> {
    let documents = content.list_all().await?.iter().map(fact_of).collect();
    let orphans = PgContentHealth::new(pool.clone())
        .orphans()
        .await?
        .into_iter()
        .map(|page| page.slug)
        .collect();
    let runs = backups::recent(pool, BACKUP_LOOKBACK).await?;
    let last_good_backup = runs
        .iter()
        .filter(|run| run.ok)
        .map(|run| run.finished_at)
        .max();
    let features = ai_usage::load_features(pool).await;
    let now = OffsetDateTime::now_utc();
    Ok(InsightInput {
        // A reader-number query that fails must not take the site and backup checks down with it.
        analytics: super::gather_analytics::analytics(pool, now)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "insight analytics facts could not be read");
                Default::default()
            }),
        documents,
        orphans,
        last_good_backup,
        backup_runs: runs.len(),
        ai_spent_usd: ai_usage::month_spend(pool).await?,
        ai_cap_usd: f64::from(features.monthly_cap_cents) / 100.0,
    })
}

/// What a run found and changed, for the log.
#[derive(Debug, Default)]
pub struct Outcome {
    pub found: usize,
    pub inserted: usize,
    pub resolved: usize,
}

/// Detects over `input` and writes the difference from what the store holds.
pub async fn detect_and_store(
    store: &PgInsightStore,
    input: &InsightInput,
    now: OffsetDateTime,
) -> Result<Outcome, AppError> {
    let found: Vec<Finding> = detectors()
        .iter()
        .flat_map(|detector| detector.detect(input, now))
        .collect();
    let plan = reconcile(
        &store.stored().await?,
        &found,
        &store.disabled().await?,
        now,
    );
    store.apply(&plan, now).await?;
    Ok(Outcome {
        found: found.len(),
        inserted: plan.insert.len(),
        resolved: plan.resolve.len(),
    })
}

/// A full run: gather, detect, store.
pub async fn refresh(pool: &PgPool, content: &SharedContentRepo) -> Result<Outcome, AppError> {
    let input = gather(pool, content).await?;
    detect_and_store(
        &PgInsightStore::new(pool.clone()),
        &input,
        OffsetDateTime::now_utc(),
    )
    .await
}

/// Starts the hourly run, and after each one the lazy wording pass.
pub fn spawn(pool: PgPool, content: SharedContentRepo) {
    tokio::spawn(async move {
        tokio::time::sleep(FIRST_RUN_DELAY).await;
        let mut interval = tokio::time::interval(RUN_EVERY);
        loop {
            interval.tick().await;
            match refresh(&pool, &content).await {
                Ok(outcome) => tracing::debug!(?outcome, "insights refreshed"),
                Err(error) => tracing::warn!(%error, "insights could not be refreshed"),
            }
            super::phrase::phrase_pending(&pool).await;
        }
    });
}
