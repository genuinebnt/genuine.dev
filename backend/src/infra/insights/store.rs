//! Where findings live: the `insights`, `insight_events` and `insight_prefs` tables (migration 0097).

use std::collections::HashSet;

use agent_insights::{Fact, Finding, Plan, Severity, State, Stored, Subject, facts_hash, key};
use sqlx::{FromRow, PgPool, Postgres, Transaction};
use time::OffsetDateTime;

use crate::error::AppError;

/// The admin home strip, which lists only operations and site health.
const HEALTH_SURFACE: &str = "home";

/// The columns of an [`InsightRow`].
macro_rules! row_columns {
    () => {
        "key, detector, severity, state, facts, facts_hash, headline, body, action_label, action_href, \
         ask_label, ask_prompt, subject_kind, subject_id, surfaces, value, confidence, first_seen, \
         phrased_headline, phrased_body, phrased_for_hash, phrased_at"
    };
}

/// A stored insight as the owner's screen shows it.
#[derive(Debug, Clone, FromRow)]
pub struct InsightRow {
    pub key: String,
    pub detector: String,
    pub severity: String,
    pub state: String,
    pub facts: serde_json::Value,
    pub facts_hash: String,
    pub headline: String,
    pub body: String,
    pub action_label: Option<String>,
    pub action_href: Option<String>,
    pub ask_label: Option<String>,
    pub ask_prompt: Option<String>,
    pub subject_kind: String,
    pub subject_id: String,
    pub surfaces: Vec<String>,
    pub value: f32,
    pub confidence: f32,
    pub first_seen: OffsetDateTime,
    pub phrased_headline: Option<String>,
    pub phrased_body: Option<String>,
    pub phrased_for_hash: Option<String>,
    /// When a model was last asked to reword it, whatever came of it.
    pub phrased_at: Option<OffsetDateTime>,
}

impl InsightRow {
    /// Whether this says something good to know instead of something to do.
    pub fn is_calm(&self) -> bool {
        Severity::from_word(&self.severity) == Severity::Calm
    }

    /// The facts the sentence rests on; an unreadable column reads as none.
    pub fn facts(&self) -> Vec<Fact> {
        serde_json::from_value(self.facts.clone()).unwrap_or_default()
    }

    /// Whether the detector's own sentence is always shown. A note about the site's health says what is wrong and must not
    /// lose that to a nicer phrase, which the check on numbers and titles cannot notice. A calm one fills a free place, which
    /// is not worth asking a model for.
    pub fn keeps_its_words(&self) -> bool {
        self.is_calm()
            || self
                .surfaces
                .iter()
                .any(|surface| surface == HEALTH_SURFACE)
    }

    /// The model's wording when it was written for the facts as they are now, else the detector's fixed sentence.
    pub fn wording(&self) -> (&str, &str) {
        match (&self.phrased_headline, &self.phrased_body) {
            (Some(headline), Some(body))
                if !self.keeps_its_words()
                    && self.phrased_for_hash.as_deref() == Some(self.facts_hash.as_str()) =>
            {
                (headline, body)
            }
            _ => (&self.headline, &self.body),
        }
    }
}

/// How often a detector's insights were shown and acted on over a window.
#[derive(Debug, Clone, FromRow)]
pub struct DetectorUse {
    pub detector: String,
    pub shown: i64,
    pub acted: i64,
    pub dismissed: i64,
}

/// The insight tables over one pool.
#[derive(Clone)]
pub struct PgInsightStore {
    pool: PgPool,
}

#[derive(FromRow)]
struct StoredRow {
    key: String,
    detector: String,
    state: String,
    snoozed_until: Option<OffsetDateTime>,
    facts_hash: String,
    first_seen: OffsetDateTime,
}

impl PgInsightStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub(crate) fn pool(&self) -> &PgPool {
        &self.pool
    }

    /// Every row's identity and state, which is all [`agent_insights::reconcile`] needs.
    pub async fn stored(&self) -> Result<Vec<Stored>, AppError> {
        let rows = sqlx::query_as::<_, StoredRow>(
            "select key, detector, state, snoozed_until, facts_hash, first_seen from insights",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|row| Stored {
                key: row.key,
                detector: row.detector,
                state: State::from_word(&row.state),
                snoozed_until: row.snoozed_until,
                facts_hash: row.facts_hash,
                first_seen: row.first_seen,
            })
            .collect())
    }

    /// Detectors the owner switched off.
    pub async fn disabled(&self) -> Result<HashSet<String>, AppError> {
        let names: Vec<String> =
            sqlx::query_scalar("select detector from insight_prefs where not enabled")
                .fetch_all(&self.pool)
                .await?;
        Ok(names.into_iter().collect())
    }

    pub async fn set_enabled(&self, detector: &str, enabled: bool) -> Result<(), AppError> {
        sqlx::query(
            "insert into insight_prefs (detector, enabled) values ($1, $2) \
             on conflict (detector) do update set enabled = $2, updated_at = now()",
        )
        .bind(detector)
        .bind(enabled)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Writes one run's [`Plan`] in a single transaction, so a half-applied run never shows.
    pub async fn apply(&self, plan: &Plan, now: OffsetDateTime) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        for finding in &plan.insert {
            insert(&mut tx, finding, now).await?;
            event(
                &mut tx,
                &key(&finding.detector, &finding.subject),
                &finding.detector,
                "raised",
            )
            .await?;
        }
        for id in &plan.reopen {
            sqlx::query("update insights set state = 'new', snoozed_until = null, resolved_at = null where key = $1")
                .bind(id)
                .execute(&mut *tx)
                .await?;
        }
        for finding in &plan.update {
            update(&mut tx, finding, now).await?;
        }
        for id in &plan.resolve {
            let detector: Option<String> = sqlx::query_scalar(
                "update insights set state = 'done', resolved_at = $2 where key = $1 returning detector",
            )
            .bind(id)
            .bind(now)
            .fetch_optional(&mut *tx)
            .await?;
            if let Some(detector) = detector {
                event(&mut tx, id, &detector, "resolved").await?;
            }
        }
        tx.commit().await?;
        Ok(())
    }

    /// The live insights for a surface: new or seen, or a snooze whose date has passed. `subject` narrows them to
    /// one thing (a post, a day), which is how the editor lists the insights about its own document.
    pub async fn live(
        &self,
        surface: &str,
        subject: Option<&Subject>,
        now: OffsetDateTime,
    ) -> Result<Vec<InsightRow>, AppError> {
        Ok(sqlx::query_as::<_, InsightRow>(concat!(
            "select ",
            row_columns!(),
            " from insights \
             where $1 = any(surfaces) \
               and ($3::text is null or (subject_kind = $3 and subject_id = $4)) \
               and (state in ('new', 'seen') or (state = 'snoozed' and snoozed_until <= $2))"
        ))
        .bind(surface)
        .bind(now)
        .bind(subject.map(|subject| subject.kind.as_str()))
        .bind(subject.map(|subject| subject.id.as_str()))
        .fetch_all(&self.pool)
        .await?)
    }

    /// The calm cards of a surface that the owner set aside and that are still true, the one due back soonest first: what
    /// takes a place when no live card is left for it.
    pub async fn calm_set_aside(
        &self,
        surface: &str,
        now: OffsetDateTime,
        limit: usize,
    ) -> Result<Vec<InsightRow>, AppError> {
        Ok(sqlx::query_as::<_, InsightRow>(concat!(
            "select ",
            row_columns!(),
            " from insights \
             where $1 = any(surfaces) and severity = $2 and state = 'snoozed' and snoozed_until > $3 \
             order by snoozed_until limit $4"
        ))
        .bind(surface)
        .bind(Severity::Calm.as_str())
        .bind(now)
        .bind(i64::try_from(limit).unwrap_or(i64::MAX))
        .fetch_all(&self.pool)
        .await?)
    }

    /// Dismisses an insight: a finding for as long as it stays true, a calm card until `calm_until`. What is only good to
    /// know would otherwise run out one by one and leave the same three for good. Returns false when no such insight exists.
    pub async fn dismiss(&self, id: &str, calm_until: OffsetDateTime) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let detector: Option<String> = sqlx::query_scalar(
            "update insights set resolved_at = null, \
                    state = case when severity = $2 then 'snoozed' else 'dismissed' end, \
                    snoozed_until = case when severity = $2 then $3 end \
             where key = $1 returning detector",
        )
        .bind(id)
        .bind(Severity::Calm.as_str())
        .bind(calm_until)
        .fetch_optional(&mut *tx)
        .await?;
        let Some(detector) = detector else {
            return Ok(false);
        };
        event(&mut tx, id, &detector, "dismissed").await?;
        tx.commit().await?;
        Ok(true)
    }

    /// Records that the owner was shown an insight, once: a new row becomes seen. The denominator of the acted-on
    /// rate. Returns false when no such insight exists.
    pub async fn mark_seen(&self, id: &str) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let detector: Option<String> =
            sqlx::query_scalar("select detector from insights where key = $1")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await?;
        let Some(detector) = detector else {
            return Ok(false);
        };
        let was_new =
            sqlx::query("update insights set state = 'seen' where key = $1 and state = 'new'")
                .bind(id)
                .execute(&mut *tx)
                .await?
                .rows_affected();
        if was_new > 0 {
            event(&mut tx, id, &detector, "shown").await?;
        }
        tx.commit().await?;
        Ok(true)
    }

    /// Moves one insight to a state the owner chose, or only records that its action was taken.
    /// Returns false when no such insight exists.
    pub async fn set_state(
        &self,
        id: &str,
        state: State,
        snoozed_until: Option<OffsetDateTime>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let detector: Option<String> = sqlx::query_scalar(
            "update insights set state = $2, snoozed_until = $3, \
                    resolved_at = case when $2 = 'done' then now() else null end \
             where key = $1 returning detector",
        )
        .bind(id)
        .bind(state.as_str())
        .bind(snoozed_until)
        .fetch_optional(&mut *tx)
        .await?;
        let Some(detector) = detector else {
            return Ok(false);
        };
        event(&mut tx, id, &detector, state.as_str()).await?;
        tx.commit().await?;
        Ok(true)
    }

    /// Records that the owner took an insight's action, without changing its state.
    pub async fn record_acted(&self, id: &str) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let detector: Option<String> =
            sqlx::query_scalar("select detector from insights where key = $1")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await?;
        let Some(detector) = detector else {
            return Ok(false);
        };
        event(&mut tx, id, &detector, "acted").await?;
        tx.commit().await?;
        Ok(true)
    }

    /// Shown and acted-on counts per detector since `since`.
    pub async fn usage_since(&self, since: OffsetDateTime) -> Result<Vec<DetectorUse>, AppError> {
        Ok(sqlx::query_as::<_, DetectorUse>(
            "select detector, \
                    count(*) filter (where event = 'shown') as shown, \
                    count(*) filter (where event in ('acted', 'done')) as acted, \
                    count(*) filter (where event = 'dismissed') as dismissed \
             from insight_events where at >= $1 group by detector",
        )
        .bind(since)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Keeps what a model made of a row's facts: its headline and body, or `None` when they were refused, which is
    /// remembered too so that the same facts are not sent again. Only for the facts it was written from.
    pub async fn save_phrasing(
        &self,
        id: &str,
        hash: &str,
        wording: Option<(&str, &str)>,
    ) -> Result<(), AppError> {
        sqlx::query(
            "update insights set phrased_headline = $2, phrased_body = $3, phrased_for_hash = $4, phrased_at = now() \
             where key = $1 and facts_hash = $4",
        )
        .bind(id)
        .bind(wording.map(|(headline, _)| headline))
        .bind(wording.map(|(_, body)| body))
        .bind(hash)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

async fn insert(
    tx: &mut Transaction<'_, Postgres>,
    finding: &Finding,
    now: OffsetDateTime,
) -> Result<(), AppError> {
    sqlx::query(
        "insert into insights (key, detector, subject_kind, subject_id, severity, facts, facts_hash, headline, body, \
                               action_label, action_href, surfaces, value, confidence, first_seen, last_seen, valid_until, \
                               ask_label, ask_prompt) \
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15, $16, $17, $18) \
         on conflict (key) do nothing",
    )
    .bind(key(&finding.detector, &finding.subject))
    .bind(&finding.detector)
    .bind(&finding.subject.kind)
    .bind(&finding.subject.id)
    .bind(finding.severity.as_str())
    .bind(facts_json(finding))
    .bind(facts_hash(&finding.facts))
    .bind(&finding.headline)
    .bind(&finding.body)
    .bind(finding.action.as_ref().map(|action| action.label.as_str()))
    .bind(finding.action.as_ref().map(|action| action.href.as_str()))
    .bind(&finding.surfaces)
    .bind(finding.value)
    .bind(finding.confidence)
    .bind(now)
    .bind(finding.valid_until)
    .bind(finding.ask.as_ref().map(|ask| ask.label.as_str()))
    .bind(finding.ask.as_ref().map(|ask| ask.prompt.as_str()))
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Rewrites the numbers and sentence of a row that stays live; its state is the owner's and is kept.
async fn update(
    tx: &mut Transaction<'_, Postgres>,
    finding: &Finding,
    now: OffsetDateTime,
) -> Result<(), AppError> {
    sqlx::query(
        "update insights set severity = $2, facts = $3, facts_hash = $4, headline = $5, body = $6, action_label = $7, \
                action_href = $8, surfaces = $9, value = $10, confidence = $11, last_seen = $12, valid_until = $13, \
                ask_label = $14, ask_prompt = $15 \
         where key = $1",
    )
    .bind(key(&finding.detector, &finding.subject))
    .bind(finding.severity.as_str())
    .bind(facts_json(finding))
    .bind(facts_hash(&finding.facts))
    .bind(&finding.headline)
    .bind(&finding.body)
    .bind(finding.action.as_ref().map(|action| action.label.as_str()))
    .bind(finding.action.as_ref().map(|action| action.href.as_str()))
    .bind(&finding.surfaces)
    .bind(finding.value)
    .bind(finding.confidence)
    .bind(now)
    .bind(finding.valid_until)
    .bind(finding.ask.as_ref().map(|ask| ask.label.as_str()))
    .bind(finding.ask.as_ref().map(|ask| ask.prompt.as_str()))
    .execute(&mut **tx)
    .await?;
    Ok(())
}

async fn event(
    tx: &mut Transaction<'_, Postgres>,
    id: &str,
    detector: &str,
    what: &str,
) -> Result<(), AppError> {
    sqlx::query("insert into insight_events (key, detector, event) values ($1, $2, $3)")
        .bind(id)
        .bind(detector)
        .bind(what)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

fn facts_json(finding: &Finding) -> serde_json::Value {
    serde_json::to_value(&finding.facts).unwrap_or_else(|_| serde_json::Value::Array(Vec::new()))
}
