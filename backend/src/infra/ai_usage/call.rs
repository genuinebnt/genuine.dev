//! One line of the usage log, written for every request that leaves for a provider: [`Call`] says what it is for,
//! [`Call::sent`] starts the clock, and [`Sent::ended`] writes the row. A request nobody waits for any more (a deadline
//! passed, the browser went away) is written too, because the provider counted it.

use std::time::{Duration, Instant};

use agent_model_rig::Pricing;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use super::{CallKind, limits, truncate_label};
use crate::app::ports::AiUsage;
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai::prices;

/// Who set a request going.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StartedBy {
    Owner,
    Reader,
    /// A job that runs by itself: a saved page being indexed, a routine, a glossary pass.
    Itself,
}

impl StartedBy {
    pub fn key(self) -> &'static str {
        match self {
            StartedBy::Owner => "owner",
            StartedBy::Reader => "reader",
            StartedBy::Itself => "itself",
        }
    }

    pub fn parse(key: &str) -> Option<Self> {
        [StartedBy::Owner, StartedBy::Reader, StartedBy::Itself]
            .into_iter()
            .find(|who| who.key() == key)
    }
}

/// How a request ended. Only [`Outcome::Ok`] is one that worked.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Ok,
    /// The answer reached the most one request may write.
    CutOff,
    /// Too many requests or tokens in one minute.
    RateLimited,
    /// The key's requests for the day are gone.
    DayUsedUp,
    /// The provider did not answer in the time a request may take.
    NoAnswer,
    /// Whoever asked stopped it, or left.
    Stopped,
    Failed,
}

impl Outcome {
    pub fn key(self) -> &'static str {
        match self {
            Outcome::Ok => "ok",
            Outcome::CutOff => "cut_off",
            Outcome::RateLimited => "rate_limited",
            Outcome::DayUsedUp => "day_used_up",
            Outcome::NoAnswer => "no_answer",
            Outcome::Stopped => "stopped",
            Outcome::Failed => "failed",
        }
    }

    /// What a provider's refusal comes to: it asks for a short wait past the limit of a minute, for hours past a day's.
    pub fn of_limit(retry_after: Option<Duration>, words: &str) -> Self {
        let names_the_day = words.contains("PerDay");
        if names_the_day || retry_after.is_some_and(|wait| wait > A_MINUTE_LIMIT_CLEARS) {
            Outcome::DayUsedUp
        } else {
            Outcome::RateLimited
        }
    }

    /// What an error from one of the app's own model calls comes to.
    pub fn of_error(error: &AppError) -> Self {
        match error {
            AppError::AiRateLimited(words) => Outcome::of_limit(None, words),
            _ => Outcome::Failed,
        }
    }
}

/// A provider that asks for a longer wait than this is past a day's quota.
const A_MINUTE_LIMIT_CLEARS: Duration = Duration::from_secs(120);

/// A request dropped after this long was waited out; one dropped sooner was stopped.
const WAITED_OUT: Duration = Duration::from_secs(55);

/// How many characters each part of a request came to, for "What one request held". Shares of the whole, since a provider
/// counts tokens only for all of it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Held {
    pub tools: usize,
    pub instructions: usize,
    pub earlier: usize,
    pub read: usize,
    pub question: usize,
}

#[derive(Debug, Clone)]
enum Post {
    Id(Uuid),
    Slug(String),
}

/// What a request is for. The requests of one thing that happened (an answer, its corrections, its retries) are sent with
/// clones of one `Call`, which is what puts them on one line of the log.
#[derive(Debug, Clone)]
pub struct Call {
    pool: PgPool,
    kind: CallKind,
    /// Says what ran, in the app's own words. Never the owner's, a reader's or a model's.
    label: String,
    started_by: StartedBy,
    /// `None` for a job that repeats, whose requests are put together by how close they are.
    action: Option<Uuid>,
    agent: Option<String>,
    run: Option<Uuid>,
    post: Option<Post>,
    waited_for_until: Option<Instant>,
}

impl Call {
    fn new(pool: &PgPool, kind: CallKind, label: &str, started_by: StartedBy) -> Self {
        Self {
            pool: pool.clone(),
            kind,
            label: label.to_owned(),
            started_by,
            action: (started_by != StartedBy::Itself).then(Uuid::now_v7),
            agent: None,
            run: None,
            post: None,
            waited_for_until: None,
        }
    }

    /// What the model of `settings` is charged at when its list price does not stand.
    pub async fn charged(&self, settings: &AiSettings) -> Option<Pricing> {
        prices::charged(&self.pool, settings).await
    }

    /// Something the owner asked for just now.
    pub fn by_owner(pool: &PgPool, kind: CallKind, label: &str) -> Self {
        Self::new(pool, kind, label, StartedBy::Owner)
    }

    /// The same for one of the switchable features.
    pub fn owners(pool: &PgPool, feature: AiFeature, label: &str) -> Self {
        Self::by_owner(pool, CallKind::Feature(feature), label)
    }

    /// Something a reader asked for.
    pub fn by_reader(pool: &PgPool, kind: CallKind, label: &str) -> Self {
        Self::new(pool, kind, label, StartedBy::Reader)
    }

    /// Something a job does by itself.
    pub fn by_itself(pool: &PgPool, kind: CallKind, label: &str) -> Self {
        Self::new(pool, kind, label, StartedBy::Itself)
    }

    pub fn started_by(mut self, who: StartedBy) -> Self {
        self.started_by = who;
        self
    }

    /// The post it is about.
    pub fn about(mut self, document: Uuid) -> Self {
        self.post = Some(Post::Id(document));
        self
    }

    /// The same by the address the editor knows it under; a post not saved yet has none.
    pub fn about_slug(mut self, slug: &str) -> Self {
        let slug = slug.trim();
        self.post = (!slug.is_empty()).then(|| Post::Slug(slug.to_owned()));
        self
    }

    /// The assistant's run it is a step of. A helper's steps belong to the run that asked for the helper.
    pub fn in_run(mut self, run: Uuid) -> Self {
        self.run = Some(run);
        self
    }

    /// When whoever asks gives up on it, for a wait shorter than most.
    pub fn waited_for_until(mut self, deadline: Instant) -> Self {
        self.waited_for_until = Some(deadline);
        self
    }

    /// Which of the assistant's agents asks, so its spend can be judged against what it proposed.
    pub fn by_agent(mut self, agent: &str) -> Self {
        self.agent = Some(agent.to_owned());
        self
    }

    /// A background job's request that will be judged by [`Call::was_useful`], so it needs a name of its own.
    pub fn judged(mut self) -> Self {
        self.action = Some(Uuid::now_v7());
        self
    }

    /// Notes whether the job got anything out of the requests it sent with this call.
    pub async fn was_useful(&self, useful: bool) {
        let Some(action) = self.action else { return };
        let noted = sqlx::query("update ai_calls set useful = $2 where action_id = $1")
            .bind(action)
            .bind(useful)
            .execute(&self.pool)
            .await;
        if let Err(error) = noted {
            tracing::warn!(%error, "what an AI call was good for could not be noted");
        }
    }

    /// A request is leaving for `model` of `provider`.
    pub fn sent(&self, provider: &'static str, model: &str) -> Sent {
        Sent {
            row: Some(Row {
                call: self.clone(),
                provider,
                model: model.to_owned(),
                sent_hash: None,
                held: None,
            }),
            started: Instant::now(),
        }
    }
}

struct Row {
    call: Call,
    provider: &'static str,
    model: String,
    sent_hash: Option<String>,
    held: Option<Held>,
}

/// A request on its way. Dropping it without [`Sent::ended`] writes it down as one nobody waited for.
pub struct Sent {
    row: Option<Row>,
    started: Instant,
}

impl Sent {
    /// Notes a hash of what is sent, to see the same text go out again.
    pub fn with_text<'a>(mut self, parts: impl IntoIterator<Item = &'a str>) -> Self {
        let mut hash = Sha256::new();
        for part in parts {
            hash.update(part.as_bytes());
            hash.update([0]);
        }
        if let Some(row) = &mut self.row {
            let digest = hash.finalize();
            row.sent_hash = Some(digest.iter().take(8).map(|b| format!("{b:02x}")).collect());
        }
        self
    }

    pub fn holding(mut self, held: Held) -> Self {
        if let Some(row) = &mut self.row {
            row.held = Some(held);
        }
        self
    }

    /// Writes the row. `asked_for` names the tools the answer asked for.
    pub async fn ended(mut self, outcome: Outcome, usage: &AiUsage, asked_for: &[String]) {
        let took = self.started.elapsed();
        if let Some(row) = self.row.take() {
            row.write(outcome, took, usage, asked_for).await;
        }
    }

    /// Nothing was sent after all.
    pub fn never_left(mut self) {
        self.row = None;
    }

    /// The provider said no. `words` is its answer, read for the limit it names and then forgotten.
    pub async fn refused(mut self, outcome: Outcome, words: &str) {
        let took = self.started.elapsed();
        let Some(row) = self.row.take() else { return };
        if matches!(outcome, Outcome::RateLimited | Outcome::DayUsedUp) {
            limits::learn(&row.call.pool, &row.model, words).await;
        }
        row.write(outcome, took, &AiUsage::default(), &[]).await;
    }
}

impl Drop for Sent {
    fn drop(&mut self) {
        let Some(row) = self.row.take() else { return };
        let took = self.started.elapsed();
        let waited_out = match row.call.waited_for_until {
            Some(deadline) => Instant::now() >= deadline,
            None => took >= WAITED_OUT,
        };
        let outcome = if waited_out {
            Outcome::NoAnswer
        } else {
            Outcome::Stopped
        };
        // Dropped with the process there is no runtime left to write on, and nothing to write for.
        if let Ok(runtime) = tokio::runtime::Handle::try_current() {
            runtime.spawn(async move { row.write(outcome, took, &AiUsage::default(), &[]).await });
        }
    }
}

impl Row {
    /// A failed write is logged, never surfaced: the caller's result is already paid for and must still reach them.
    async fn write(self, outcome: Outcome, took: Duration, usage: &AiUsage, asked_for: &[String]) {
        let (document, slug) = match self.call.post {
            Some(Post::Id(id)) => (Some(id), None),
            Some(Post::Slug(slug)) => (None, Some(slug)),
            None => (None, None),
        };
        let written = sqlx::query(
            "insert into ai_calls (feature, label, input_tokens, output_tokens, cost_usd, cache_read_tokens, \
             cache_write_tokens, agent, provider, model, took_ms, outcome, started_by, action_id, run_id, document_id, \
             sent_hash, asked_for, held) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, \
             coalesce($16, (select id from documents where slug = $17 limit 1)), $18, $19, $20)",
        )
        .bind(self.call.kind.key())
        .bind(truncate_label(&self.call.label))
        .bind(whole(usage.input_tokens))
        .bind(whole(usage.output_tokens))
        .bind(usage.cost_usd)
        .bind(whole(usage.cache_read_tokens))
        .bind(whole(usage.cache_write_tokens))
        .bind(self.call.agent)
        .bind(self.provider)
        .bind(self.model)
        .bind(i64::try_from(took.as_millis()).unwrap_or(i64::MAX))
        .bind(outcome.key())
        .bind(self.call.started_by.key())
        .bind(self.call.action)
        .bind(self.call.run)
        .bind(document)
        .bind(slug)
        .bind(self.sent_hash)
        .bind((!asked_for.is_empty()).then_some(asked_for))
        .bind(self.held.map(sqlx::types::Json))
        .execute(&self.call.pool)
        .await;
        if let Err(error) = written {
            tracing::warn!(%error, "an AI call could not be written down");
        }
    }
}

fn whole(tokens: u64) -> i64 {
    i64::try_from(tokens).unwrap_or(i64::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_limit_of_the_day_is_told_from_one_of_the_minute() {
        let day = r#"{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}"#;
        let minute = r#"{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}"#;
        assert_eq!(Outcome::of_limit(None, day), Outcome::DayUsedUp);
        assert_eq!(
            Outcome::of_limit(Some(Duration::from_secs(40)), minute),
            Outcome::RateLimited
        );
        assert_eq!(
            Outcome::of_limit(Some(Duration::from_secs(9_000)), "status 429"),
            Outcome::DayUsedUp
        );
        assert_eq!(Outcome::of_limit(None, "status 429"), Outcome::RateLimited);
    }
}
