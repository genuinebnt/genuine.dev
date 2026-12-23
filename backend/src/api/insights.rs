//! The owner's insights (docs/AGENT-PLAN.md §38): the few things the site's detectors think are worth a look.
//! Owner-only: the numbers come from admin data, which the public companion must never read.

use std::collections::HashMap;

use agent_insights::{
    Fact, Severity, State, Subject, acted_on_rate, dismissal_weight, mostly_dismissed, rank,
    snooze_until, top,
};
use axum::Json;
use axum::extract::{Path, Query, State as AxumState};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::cache::SharedContentRepo;
use crate::infra::insights::owner_clock::KeptClock;
use crate::infra::insights::pack::{RHYTHM_MIN_POSTS, detectors};
use crate::infra::insights::run;
use crate::infra::insights::store::{InsightRow, PgInsightStore};
use crate::infra::system_metrics::SystemMetrics;

/// Cards one surface shows at once: quiet by design.
const SHOWN: usize = 3;

/// How many cards a surface may show. Three everywhere, except where the surface is a list by nature: the graph
/// rings every node concerned, the calendar draws a few ghost slots, ⌘K answers "what should I do next?", and the home
/// row shows what fits and counts the rest, so a fifth fault is never silently left out.
fn shown_on(surface: &str) -> usize {
    match surface {
        "graph" => 12,
        "calendar" => 4,
        "palette" => 8,
        "home" => 8,
        _ => SHOWN,
    }
}
/// The window the acted-on rate is read over.
const RATE_WINDOW_DAYS: i64 = 30;
/// Cards shown before a rate is worth reading.
const RATE_MIN_SHOWN: u32 = 8;
/// Below this share of cards acted on, the settings screen offers to switch the detector off.
const DEMOTE_BELOW: f32 = 0.10;
const DEFAULT_SNOOZE_DAYS: i64 = 14;

#[derive(Deserialize)]
pub struct SurfaceQuery {
    #[serde(default = "default_surface")]
    surface: String,
    /// Narrows the list to one thing: the kind (`post`, `day`) and which one. Both or neither.
    subject_kind: Option<String>,
    subject_id: Option<String>,
    /// The browser's zone, which times are written in while Settings names none.
    tz: Option<String>,
}

impl SurfaceQuery {
    fn subject(&self) -> Option<Subject> {
        Some(Subject::new(
            self.subject_kind.clone()?,
            self.subject_id.clone()?,
        ))
    }
}

fn default_surface() -> String {
    "articles".to_owned()
}

#[derive(Serialize)]
pub struct InsightOut {
    key: String,
    detector: String,
    severity: &'static str,
    /// `new` until the screen says it showed the card (`state: seen`), `seen` after.
    state: String,
    headline: String,
    body: String,
    action: Option<ActionOut>,
    /// A question for the assistant, drafted from the facts, when the next step is a proposal.
    ask: Option<AskOut>,
    /// What the card is about, so a surface can ring the node or mark the day it names.
    subject: SubjectOut,
    /// Whether a model wrote the wording, which the "Why" side says so.
    phrased: bool,
    facts: Vec<Fact>,
}

#[derive(Serialize)]
pub struct ActionOut {
    label: String,
    href: String,
}

#[derive(Serialize)]
pub struct AskOut {
    label: String,
    prompt: String,
}

#[derive(Serialize)]
pub struct SubjectOut {
    kind: String,
    id: String,
}

#[derive(Serialize)]
pub struct InsightsOut {
    insights: Vec<InsightOut>,
    /// Why the list is empty, when it is: `not_enough_data` or `nothing`.
    quiet: Option<&'static str>,
    /// The browser's zone the times are written in, so a page drawn on the server can tell whether it is still this
    /// browser's; null while Settings names a zone.
    browser_zone: Option<String>,
}

fn out(row: &InsightRow) -> InsightOut {
    let (headline, body) = row.wording();
    InsightOut {
        key: row.key.clone(),
        detector: row.detector.clone(),
        severity: Severity::from_word(&row.severity).as_str(),
        state: row.state.clone(),
        headline: headline.to_owned(),
        body: body.to_owned(),
        action: row
            .action_label
            .clone()
            .zip(row.action_href.clone())
            .map(|(label, href)| ActionOut { label, href }),
        ask: row
            .ask_label
            .clone()
            .zip(row.ask_prompt.clone())
            .map(|(label, prompt)| AskOut { label, prompt }),
        subject: SubjectOut {
            kind: row.subject_kind.clone(),
            id: row.subject_id.clone(),
        },
        phrased: headline != row.headline,
        facts: row.facts(),
    }
}

/// How much each detector's cards were dismissed over the window, as the factor its rank is multiplied by.
async fn learned_weights(
    store: &PgInsightStore,
    now: OffsetDateTime,
) -> Result<HashMap<String, f32>, ApiError> {
    Ok(store
        .usage_since(now - Duration::days(RATE_WINDOW_DAYS))
        .await?
        .into_iter()
        .map(|row| {
            let weight = dismissal_weight(
                u32::try_from(row.shown).unwrap_or(u32::MAX),
                u32::try_from(row.dismissed).unwrap_or(u32::MAX),
                RATE_MIN_SHOWN,
            );
            (row.detector, weight)
        })
        .collect())
}

/// The best card of each detector first, so one noisy detector cannot fill the slot, then the best of the rest.
/// `weights` lowers the rank of kinds the owner keeps dismissing (a detector missing from it counts as 1).
fn pick(
    rows: Vec<InsightRow>,
    limit: usize,
    now: OffsetDateTime,
    weights: &HashMap<String, f32>,
) -> Vec<InsightRow> {
    let mut scored: Vec<(f32, InsightRow)> = rows
        .into_iter()
        .map(|row| {
            let learned = weights.get(&row.detector).copied().unwrap_or(1.0);
            (
                learned
                    * rank(
                        Severity::from_word(&row.severity),
                        row.value,
                        row.confidence,
                        row.first_seen,
                        now,
                    ),
                row,
            )
        })
        .collect();
    scored.sort_by(|a, b| b.0.total_cmp(&a.0));
    let mut seen = std::collections::HashSet::new();
    let (firsts, rest): (Vec<_>, Vec<_>) = scored
        .into_iter()
        .partition(|(_, row)| seen.insert(row.detector.clone()));
    // Choose first, then order what was chosen: `top` sorts by score, which would undo the choice.
    let chosen: Vec<_> = firsts.into_iter().chain(rest).take(limit).collect();
    top(chosen, limit)
}

/// The cards `query` asks for, best first. What the owner dismisses and what is live are read side by side.
async fn shown_for(
    store: &PgInsightStore,
    query: &SurfaceQuery,
) -> Result<Vec<InsightRow>, ApiError> {
    let now = OffsetDateTime::now_utc();
    let subject = query.subject();
    let (weights, live) = tokio::try_join!(learned_weights(store, now), async {
        Ok(store.live(&query.surface, subject.as_ref(), now).await?)
    })?;
    Ok(pick(live, shown_on(&query.surface), now, &weights))
}

/// What is stored about the owner's clock, with the zone this request's browser reports taken in.
async fn clock_for(pool: &PgPool, query: &SurfaceQuery) -> Result<KeptClock, ApiError> {
    let mut clock = KeptClock::read(pool).await?;
    if let Some(zone) = &query.tz {
        clock.hear_browser(pool, zone).await?;
    }
    Ok(clock)
}

pub async fn list(
    _user: AuthUser,
    AxumState(pool): AxumState<PgPool>,
    AxumState(content): AxumState<SharedContentRepo>,
    AxumState(metrics): AxumState<SystemMetrics>,
    Query(query): Query<SurfaceQuery>,
) -> Result<Json<InsightsOut>, ApiError> {
    let clock = clock_for(&pool, &query).await?;
    if clock.is_outdated() {
        run::refresh(&pool, &content, &metrics).await?;
    }
    let shown = shown_for(&PgInsightStore::new(pool), &query).await?;
    let quiet = if shown.is_empty() {
        Some("nothing")
    } else {
        None
    };
    Ok(Json(InsightsOut {
        insights: shown.iter().map(out).collect(),
        quiet,
        browser_zone: clock.browser_zone_in_use().map(str::to_owned),
    }))
}

/// Runs the detectors now and returns the fresh list, with "not enough data" when the site is too young to judge.
pub async fn refresh(
    _user: AuthUser,
    AxumState(pool): AxumState<PgPool>,
    AxumState(content): AxumState<SharedContentRepo>,
    AxumState(metrics): AxumState<SystemMetrics>,
    Query(query): Query<SurfaceQuery>,
) -> Result<Json<InsightsOut>, ApiError> {
    let clock = clock_for(&pool, &query).await?;
    let input = run::gather(&pool, &content, &metrics).await?;
    let store = PgInsightStore::new(pool.clone());
    run::detect_and_store(&store, &input, OffsetDateTime::now_utc()).await?;
    let shown = shown_for(&store, &query).await?;
    let published = input
        .documents
        .iter()
        .filter(|doc| doc.is_post && doc.status == crate::domain::Status::Published)
        .count();
    let quiet = match (shown.is_empty(), published < RHYTHM_MIN_POSTS) {
        (false, _) => None,
        (true, true) => Some("not_enough_data"),
        (true, false) => Some("nothing"),
    };
    tokio::spawn({
        let pool = pool.clone();
        async move { crate::infra::insights::phrase::phrase_pending(&pool).await }
    });
    Ok(Json(InsightsOut {
        insights: shown.iter().map(out).collect(),
        quiet,
        browser_zone: clock.browser_zone_in_use().map(str::to_owned),
    }))
}

#[derive(Deserialize)]
pub struct StateBody {
    /// `seen` (the card was shown), `snoozed`, `dismissed`, or `acted` (the action was taken; the card stays until
    /// the condition clears).
    state: String,
    snooze_days: Option<i64>,
}

pub async fn change_state(
    _user: AuthUser,
    AxumState(pool): AxumState<PgPool>,
    Path(key): Path<String>,
    Json(body): Json<StateBody>,
) -> Result<(), ApiError> {
    let store = PgInsightStore::new(pool);
    let found = match body.state.as_str() {
        "snoozed" => {
            let until = snooze_until(
                OffsetDateTime::now_utc(),
                body.snooze_days.unwrap_or(DEFAULT_SNOOZE_DAYS),
            );
            store.set_state(&key, State::Snoozed, Some(until)).await?
        }
        "dismissed" => store.set_state(&key, State::Dismissed, None).await?,
        "acted" => store.record_acted(&key).await?,
        "seen" => store.mark_seen(&key).await?,
        _ => {
            return Err(ApiError::BadRequest(
                "state is seen, snoozed, dismissed or acted".to_owned(),
            ));
        }
    };
    if found {
        Ok(())
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Serialize)]
pub struct DetectorOut {
    id: &'static str,
    describes: &'static str,
    enabled: bool,
    shown: i64,
    acted: i64,
    dismissed: i64,
    /// The share acted on, once enough cards were shown to say.
    acted_on_rate: Option<f32>,
    /// True when the rate is low enough that switching the detector off is worth offering.
    suggest_off: bool,
}

pub async fn prefs(
    _user: AuthUser,
    AxumState(pool): AxumState<PgPool>,
) -> Result<Json<Vec<DetectorOut>>, ApiError> {
    let store = PgInsightStore::new(pool);
    let off = store.disabled().await?;
    let usage: HashMap<String, (i64, i64, i64)> = store
        .usage_since(OffsetDateTime::now_utc() - Duration::days(RATE_WINDOW_DAYS))
        .await?
        .into_iter()
        .map(|row| (row.detector, (row.shown, row.acted, row.dismissed)))
        .collect();
    let list = detectors()
        .iter()
        .map(|detector| {
            let (shown, acted, dismissed) = usage.get(detector.id()).copied().unwrap_or((0, 0, 0));
            let shown_count = u32::try_from(shown).unwrap_or(u32::MAX);
            let rate = acted_on_rate(
                shown_count,
                u32::try_from(acted).unwrap_or(u32::MAX),
                RATE_MIN_SHOWN,
            );
            DetectorOut {
                id: detector.id(),
                describes: detector.describes(),
                enabled: !off.contains(detector.id()),
                shown,
                acted,
                dismissed,
                acted_on_rate: rate,
                suggest_off: rate.is_some_and(|rate| rate < DEMOTE_BELOW)
                    || mostly_dismissed(
                        shown_count,
                        u32::try_from(dismissed).unwrap_or(u32::MAX),
                        RATE_MIN_SHOWN,
                    ),
            }
        })
        .collect();
    Ok(Json(list))
}

#[derive(Deserialize)]
pub struct PrefBody {
    enabled: bool,
}

pub async fn set_pref(
    _user: AuthUser,
    AxumState(pool): AxumState<PgPool>,
    Path(detector): Path<String>,
    Json(body): Json<PrefBody>,
) -> Result<(), ApiError> {
    if !detectors().iter().any(|known| known.id() == detector) {
        return Err(ApiError::NotFound);
    }
    PgInsightStore::new(pool)
        .set_enabled(&detector, body.enabled)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn row(key: &str, detector: &str, value: f32) -> InsightRow {
        InsightRow {
            key: key.to_owned(),
            detector: detector.to_owned(),
            severity: "note".to_owned(),
            state: "new".to_owned(),
            facts: serde_json::Value::Array(Vec::new()),
            facts_hash: String::new(),
            headline: String::new(),
            body: String::new(),
            action_label: None,
            action_href: None,
            ask_label: None,
            ask_prompt: None,
            subject_kind: "post".to_owned(),
            subject_id: key.to_owned(),
            surfaces: vec!["library".to_owned()],
            value,
            confidence: 1.0,
            first_seen: NOW,
            phrased_headline: None,
            phrased_body: None,
            phrased_for_hash: None,
            phrased_at: None,
        }
    }

    #[test]
    fn one_noisy_check_cannot_fill_the_slot() {
        let rows = vec![
            row("a1", "stale_draft", 0.9),
            row("a2", "stale_draft", 0.8),
            row("a3", "stale_draft", 0.7),
            row("b1", "backup_age", 0.4),
            row("c1", "orphan_post", 0.3),
        ];
        let keys: Vec<String> = pick(rows, SHOWN, NOW, &HashMap::new())
            .into_iter()
            .map(|row| row.key)
            .collect();
        assert_eq!(keys, ["a1", "b1", "c1"]);
    }

    #[test]
    fn a_kind_the_owner_keeps_dismissing_ranks_below_one_they_do_not() {
        let rows = vec![row("a1", "stale_draft", 0.6), row("b1", "orphan_post", 0.5)];
        let weights = HashMap::from([("stale_draft".to_owned(), 0.5)]);
        let keys: Vec<String> = pick(rows, SHOWN, NOW, &weights)
            .into_iter()
            .map(|row| row.key)
            .collect();
        assert_eq!(keys, ["b1", "a1"]);
    }
}
