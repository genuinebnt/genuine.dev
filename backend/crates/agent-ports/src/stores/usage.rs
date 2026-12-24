//! What an assistant's requests to models cost: a line for each request, and what they come to over a day or a month, which
//! is what a budget is held against.

use std::collections::BTreeMap;

use agent_core::RunId;
use serde_json::Value;
use uuid::Uuid;

use super::{StoreFailed, Subject};
use crate::BoxFuture;

/// How a request ended. Only [`CallOutcome::Ok`] is one that worked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CallOutcome {
    /// It was answered.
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
    /// Anything else went wrong.
    Failed,
}

impl CallOutcome {
    /// The word a store keeps.
    pub fn key(self) -> &'static str {
        match self {
            Self::Ok => "ok",
            Self::CutOff => "cut_off",
            Self::RateLimited => "rate_limited",
            Self::DayUsedUp => "day_used_up",
            Self::NoAnswer => "no_answer",
            Self::Stopped => "stopped",
            Self::Failed => "failed",
        }
    }
}

/// One request to a model, or to anything else that is counted, such as a search. It holds no words of anyone: `label` is
/// the host's own.
#[derive(Debug, Clone, PartialEq)]
pub struct ModelCall {
    /// What it was for, in the host's words. Budgets are counted by it.
    pub purpose: String,
    /// What to show a person for it.
    pub label: String,
    /// Who set it going, in the host's words.
    pub started_by: Option<String>,
    /// Shared by the requests of one thing that happened, such as an answer and its corrections.
    pub action: Option<Uuid>,
    /// The agent that asked.
    pub agent: Option<String>,
    /// The run it was a step of.
    pub run: Option<RunId>,
    /// What it was about.
    pub about: Option<Subject>,
    /// Who answered; nothing for what goes to no model.
    pub provider: Option<String>,
    /// The model.
    pub model: Option<String>,
    /// How it ended.
    pub outcome: CallOutcome,
    /// How long it took.
    pub took_ms: Option<u64>,
    /// Tokens sent, those from the provider's cache among them.
    pub input_tokens: u64,
    /// Tokens the model wrote.
    pub output_tokens: u64,
    /// The part of `input_tokens` that was read from the provider's cache.
    pub cache_read_tokens: u64,
    /// The part of `input_tokens` that was written to it.
    pub cache_write_tokens: u64,
    /// Dollars; nothing when nobody knows its price.
    pub cost_usd: Option<f64>,
    /// A hash of what was sent, to see the same go out twice.
    pub sent_hash: Option<String>,
    /// The tools the answer asked for, by name.
    pub asked_for: Vec<String>,
    /// What the host adds; null when it adds nothing.
    pub detail: Value,
}

impl ModelCall {
    /// A call for `purpose` that used nothing yet.
    pub fn new(purpose: impl Into<String>, label: impl Into<String>, outcome: CallOutcome) -> Self {
        Self {
            purpose: purpose.into(),
            label: label.into(),
            started_by: None,
            action: None,
            agent: None,
            run: None,
            about: None,
            provider: None,
            model: None,
            outcome,
            took_ms: None,
            input_tokens: 0,
            output_tokens: 0,
            cache_read_tokens: 0,
            cache_write_tokens: 0,
            cost_usd: None,
            sent_hash: None,
            asked_for: Vec::new(),
            detail: Value::Null,
        }
    }
}

/// What a number of requests came to.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Spending {
    /// How many there were, whatever became of them.
    pub calls: u64,
    /// How many of them worked.
    pub answered: u64,
    /// Tokens sent.
    pub input_tokens: u64,
    /// Tokens written.
    pub output_tokens: u64,
    /// Dollars, as far as prices were known.
    pub cost_usd: f64,
}

impl std::iter::Sum for Spending {
    fn sum<I: Iterator<Item = Self>>(all: I) -> Self {
        all.fold(Self::default(), |sum, one| Self {
            calls: sum.calls + one.calls,
            answered: sum.answered + one.answered,
            input_tokens: sum.input_tokens + one.input_tokens,
            output_tokens: sum.output_tokens + one.output_tokens,
            cost_usd: sum.cost_usd + one.cost_usd,
        })
    }
}

/// Where requests to models are written down.
pub trait UsageStore: Send + Sync {
    /// Writes one down.
    fn record(&self, call: ModelCall) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Notes whether anything came of the requests of `action`.
    fn judge(&self, action: Uuid, useful: bool) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// What the requests since this time came to, by what they were for. A purpose nothing was asked for is left out.
    fn since(&self, from_ms: u64)
    -> BoxFuture<'_, Result<BTreeMap<String, Spending>, StoreFailed>>;

    /// Forgets the single requests made before this time and says how many went. A store may keep what they came to for its
    /// host's reports.
    fn forget(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>>;
}
