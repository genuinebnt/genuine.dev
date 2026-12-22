//! One run of the detectors: gather what they read, detect, reconcile with the store, write the plan.

use std::time::Duration;

use agent_insights::{Finding, Severity, reconcile};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;

use super::pack::{DocFact, InsightInput, detectors};
use super::shape::shape;
use super::store::PgInsightStore;
use super::{assistant, calendar, community, contradictions, graph, operations, owner_clock};
use crate::app::ports::ContentRepository;
use crate::domain::{Document, Kind};
use crate::error::AppError;
use crate::infra::agent::eval_cases;
use crate::infra::cache::SharedContentRepo;
use crate::infra::health::{PgContentHealth, images_without_alt};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::system_metrics::SystemMetrics;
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
        scheduled_at: document.lifecycle.scheduled_at(),
        notifies: document.emails_subscribers(),
        shape: shape(&document.body_markdown),
    }
}

/// One group of facts, or its empty default when its queries fail: a check that cannot read its numbers must not take
/// the others down with it.
fn or_empty<T: Default>(group: &str, read: Result<T, AppError>) -> T {
    read.unwrap_or_else(|error| {
        tracing::warn!(%error, group, "insight facts could not be read");
        T::default()
    })
}

/// Drafts a test case for each cluster of failed runs big enough to be a pattern. Idempotent: a cause that has a case keeps it.
/// It is a write beside the reads because both callers gather first, and a case that failed to draft is retried next time.
async fn draft_cases_for_clusters(pool: &PgPool, facts: &assistant::AssistantFacts) {
    for cluster in facts
        .failure_clusters
        .iter()
        .filter(|cluster| cluster.runs >= assistant::CLUSTER_MIN_RUNS)
    {
        if let Err(error) = eval_cases::draft_for(pool, &cluster.cause).await {
            tracing::warn!(%error, cause = %cluster.cause, "a test case could not be drafted");
        }
    }
}

/// Reads everything the detectors ask about, once.
pub async fn gather(
    pool: &PgPool,
    content: &SharedContentRepo,
    metrics: &SystemMetrics,
) -> Result<InsightInput, AppError> {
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
    let assistant = or_empty("assistant", assistant::gather(pool, now).await);
    draft_cases_for_clusters(pool, &assistant).await;
    let clock = owner_clock::load(pool).await?;
    Ok(InsightInput {
        documents,
        orphans,
        last_good_backup,
        backup_runs: runs.len(),
        ai_spent_usd: ai_usage::month_spend(pool).await?,
        ai_cap_usd: f64::from(features.monthly_cap_cents) / 100.0,
        analytics: or_empty(
            "analytics",
            super::gather_analytics::analytics(pool, now, &clock).await,
        ),
        links: or_empty("links", graph::gather(pool).await),
        operations: or_empty("operations", operations::gather(pool, metrics, now).await),
        community: or_empty("community", community::gather(pool, now).await),
        assistant,
        calendar: or_empty("calendar", calendar::gather(pool, now).await),
        claims: or_empty("claims", contradictions::gather(pool).await),
        clock,
    })
}

/// What a run found and changed, for the log.
#[derive(Debug, Default)]
pub struct Outcome {
    pub found: usize,
    pub inserted: usize,
    pub resolved: usize,
    /// Headlines of the findings this run raised that are worth a notification: warn or act, never a note.
    pub worth_telling: Vec<String>,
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
    owner_clock::record_written(store.pool(), &input.clock).await?;
    Ok(Outcome {
        found: found.len(),
        inserted: plan.insert.len(),
        resolved: plan.resolve.len(),
        worth_telling: plan
            .insert
            .iter()
            .filter(|finding| finding.severity != Severity::Note)
            .map(|finding| finding.headline.clone())
            .collect(),
    })
}

/// A full run: gather, detect, store.
pub async fn refresh(
    pool: &PgPool,
    content: &SharedContentRepo,
    metrics: &SystemMetrics,
) -> Result<Outcome, AppError> {
    let input = gather(pool, content, metrics).await?;
    detect_and_store(
        &PgInsightStore::new(pool.clone()),
        &input,
        OffsetDateTime::now_utc(),
    )
    .await
}

/// The notification title for `count` newly raised findings.
fn announcement_title(count: usize) -> String {
    match count {
        1 => "1 new thing needs a look".to_owned(),
        _ => format!("{count} new things need a look"),
    }
}

/// How many headlines the notification body names before it says "and N more".
const HEADLINES_NAMED: usize = 2;

/// The body of the grouped notification: the first headlines, then how many more there are.
fn announcement_body(headlines: &[String]) -> String {
    let named: Vec<&str> = headlines
        .iter()
        .take(HEADLINES_NAMED)
        .map(String::as_str)
        .collect();
    let mut body = named.join(" · ");
    let more = headlines.len().saturating_sub(HEADLINES_NAMED);
    if more > 0 {
        body.push_str(&format!(" · and {more} more"));
    }
    body
}

/// Tells the owner once per run about what it raised, routed by Settings → Notifications (`insights`). A grouped
/// notification, never one per finding: the owner opens the Library to see the cards.
async fn announce(pool: &PgPool, hub: &NotificationHub, headlines: &[String]) {
    if headlines.is_empty() {
        return;
    }
    let told = insert_notification(
        &PgNotificationRepository::new(pool.clone()),
        hub,
        "insights_new",
        &announcement_title(headlines.len()),
        &announcement_body(headlines),
        Some("/admin"),
        None,
    )
    .await;
    if let Err(error) = told {
        tracing::warn!(%error, "could not announce new insights");
    }
}

/// Starts the hourly run, and after each one the lazy wording pass.
pub fn spawn(
    pool: PgPool,
    content: SharedContentRepo,
    metrics: SystemMetrics,
    hub: NotificationHub,
) {
    tokio::spawn(async move {
        tokio::time::sleep(FIRST_RUN_DELAY).await;
        let mut interval = tokio::time::interval(RUN_EVERY);
        loop {
            interval.tick().await;
            match refresh(&pool, &content, &metrics).await {
                Ok(outcome) => {
                    tracing::debug!(?outcome, "insights refreshed");
                    announce(&pool, &hub, &outcome.worth_telling).await;
                }
                Err(error) => tracing::warn!(%error, "insights could not be refreshed"),
            }
            super::phrase::phrase_pending(&pool).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_notification_names_two_headlines_and_counts_the_rest() {
        let headlines: Vec<String> = ["Backup is old", "A post is nearly done", "Disk is 91% full"]
            .map(String::from)
            .to_vec();
        assert_eq!(announcement_title(3), "3 new things need a look");
        assert_eq!(
            announcement_body(&headlines),
            "Backup is old · A post is nearly done · and 1 more"
        );
        assert_eq!(announcement_title(1), "1 new thing needs a look");
        assert_eq!(announcement_body(&headlines[..1]), "Backup is old");
    }
}
