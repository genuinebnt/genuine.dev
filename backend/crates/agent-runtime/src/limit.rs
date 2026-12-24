//! How many model calls may be in flight, found by the provider's own answers (docs/AGENT-PLAN.md §37.2).
//!
//! A fixed number is a guess: too high and the provider answers 429 to every run at once, too low and a quiet provider is
//! left idle. [`ModelLimit`] starts modestly and grows by one after as many good calls as the limit is, and halves when the
//! provider says to slow down (additive increase, multiplicative decrease). Calls of the classes the owner waits on may use
//! every slot; the rest leave some free. A call that cannot get a slot in time is refused as rate limited, which the run
//! already knows how to wait out.
//!
//! Calls that wait stand in one line per class, and freed slots go round the lines by weight (start-time fair queueing): of
//! fifteen slots in a row with every line full, eight go to the chat, four to edits, two to checks and one to background
//! work. So the owner's call goes first, and a line nobody watches still moves.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use agent_core::ErrorClass;
use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};
use tokio::sync::oneshot;
use tokio::time::Instant;

use crate::capacity::{Class, DecisionKind, DecisionLog};

/// What the limit starts from and may reach.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LimitConfig {
    /// The fewest calls in flight, however many 429s arrive.
    pub min: usize,
    /// Where it starts.
    pub initial: usize,
    /// The most it may grow to.
    pub max: usize,
    /// Slots the classes the owner does not wait on leave free.
    pub kept_for_owner: usize,
    /// How long a call waits for a slot before it is refused.
    pub patience: Duration,
    /// After a decrease, the time during which further slow-down answers do not decrease again: the calls already in
    /// flight were sent at the old limit and will mostly say the same thing.
    pub cooldown: Duration,
}

impl Default for LimitConfig {
    fn default() -> Self {
        Self {
            min: 1,
            initial: 4,
            max: 8,
            kept_for_owner: 1,
            patience: Duration::from_secs(30),
            cooldown: Duration::from_secs(5),
        }
    }
}

/// Where the limit stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Level {
    /// Calls allowed in flight now.
    pub limit: usize,
    /// Calls in flight now.
    pub in_flight: usize,
    /// The most the limit may reach.
    pub max: usize,
}

/// What one slot costs a class, in [`Class::ALL`] order: an eighth of the slots' worth for the chat, and twice as much for
/// each class after it. The class whose charge would be the lowest after its next slot goes next.
const COST: [u64; 4] = [1, 2, 4, 8];

struct State {
    limit: usize,
    in_flight: usize,
    lines: [Line; 4],
    /// The charge of the class served last. A class that joins again starts from here, so a quiet hour earns it no burst.
    charged_to: u64,
    next_ticket: u64,
    good_calls: usize,
    last_decrease: Option<Instant>,
}

/// The calls of one class that wait, in the order they came.
#[derive(Default)]
struct Line {
    waiting: VecDeque<Waiting>,
    charged: u64,
}

struct Waiting {
    ticket: u64,
    turn: oneshot::Sender<()>,
}

/// The adaptive limit on model calls in flight, shared by every run of one provider.
pub struct ModelLimit {
    state: Mutex<State>,
    config: LimitConfig,
    decisions: DecisionLog,
}

/// No slot came free within the patience.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Saturated;

/// How a call ended, as far as the limit is concerned.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// An answer came back.
    Answered,
    /// The provider said to slow down, or went quiet.
    Slowed,
    /// The call ended for a reason that says nothing about the provider's capacity.
    Other,
}

fn lock(state: &Mutex<State>) -> MutexGuard<'_, State> {
    // Every edit leaves the counters consistent before it can panic, so keep going.
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

impl ModelLimit {
    /// A limit at `config.initial`.
    pub fn new(config: LimitConfig, decisions: DecisionLog) -> Self {
        Self {
            state: Mutex::new(State {
                limit: config.initial.clamp(config.min.max(1), config.max.max(1)),
                in_flight: 0,
                lines: Default::default(),
                charged_to: 0,
                next_ticket: 0,
                good_calls: 0,
                last_decrease: None,
            }),
            config,
            decisions,
        }
    }

    /// Where the limit stands.
    pub fn level(&self) -> Level {
        let state = lock(&self.state);
        Level {
            limit: state.limit,
            in_flight: state.in_flight,
            max: self.config.max,
        }
    }

    /// Waits for a slot for a call of `class`. The slot is given back when the permit is dropped; say how the call went
    /// with [`Permit::finish`] first, or the limit learns nothing from it.
    pub async fn acquire(&self, class: Class) -> Result<Permit<'_>, Saturated> {
        let mut place = self.join(class);
        let in_time = tokio::time::timeout(self.config.patience, &mut place.turn)
            .await
            .is_ok();
        // The slot may have come at the very moment the patience ran out.
        if in_time || place.turn.try_recv().is_ok() {
            place.served = true;
            return Ok(Permit {
                limit: self,
                outcome: Outcome::Other,
            });
        }
        Err(Saturated)
    }

    fn join(&self, class: Class) -> Place<'_> {
        let (turn, served) = oneshot::channel();
        let mut state = lock(&self.state);
        let ticket = state.next_ticket;
        state.next_ticket += 1;
        let from = state.charged_to;
        let line = &mut state.lines[class.index()];
        if line.waiting.is_empty() {
            line.charged = line.charged.max(from);
        }
        line.waiting.push_back(Waiting { ticket, turn });
        self.serve(&mut state);
        Place {
            limit: self,
            class,
            ticket,
            turn: served,
            served: false,
        }
    }

    /// The slots `class` may use together with the others: the classes the owner does not wait on leave some free.
    fn usable_by(&self, limit: usize, class: Class) -> usize {
        if class.is_waited_on() {
            limit
        } else {
            limit.saturating_sub(self.config.kept_for_owner).max(1)
        }
    }

    /// Hands out every free slot, each to the class it leaves with the lowest charge; the more urgent one when two are equal.
    fn serve(&self, state: &mut State) {
        loop {
            let next = Class::ALL
                .into_iter()
                .filter(|class| {
                    !state.lines[class.index()].waiting.is_empty()
                        && state.in_flight < self.usable_by(state.limit, *class)
                })
                .min_by_key(|class| {
                    let after = state.lines[class.index()].charged + COST[class.index()];
                    (after, *class)
                });
            let Some(class) = next else { return };
            let line = &mut state.lines[class.index()];
            let Some(first) = line.waiting.pop_front() else {
                return;
            };
            // A call that stopped waiting takes no slot and is charged nothing.
            if first.turn.send(()).is_ok() {
                state.charged_to = line.charged;
                line.charged += COST[class.index()];
                state.in_flight += 1;
            }
        }
    }

    fn release(&self, outcome: Outcome) {
        let mut state = lock(&self.state);
        state.in_flight = state.in_flight.saturating_sub(1);
        let before = state.limit;
        let mut why = "calls are going through";
        match outcome {
            Outcome::Slowed => {
                why = "the provider slowed";
                let settled = state
                    .last_decrease
                    .is_none_or(|at| at.elapsed() >= self.config.cooldown);
                if settled {
                    state.limit = (state.limit / 2).max(self.config.min.max(1));
                    state.last_decrease = Some(Instant::now());
                }
                state.good_calls = 0;
            }
            Outcome::Answered => {
                state.good_calls += 1;
                if state.good_calls >= state.limit && state.limit < self.config.max {
                    state.limit += 1;
                    state.good_calls = 0;
                }
            }
            Outcome::Other => {}
        }
        let after = state.limit;
        self.serve(&mut state);
        drop(state);
        if before != after {
            self.decisions.note(DecisionKind::ModelLimitChanged {
                from: before,
                to: after,
                why,
            });
        }
    }
}

/// A call's place in its line. Leaving, however the wait ended, frees the place, and a slot that was handed over but never
/// used goes to the next.
struct Place<'a> {
    limit: &'a ModelLimit,
    class: Class,
    ticket: u64,
    turn: oneshot::Receiver<()>,
    served: bool,
}

impl Drop for Place<'_> {
    fn drop(&mut self) {
        if self.served {
            return;
        }
        // Closed first, so a slot cannot be handed over between the look and the leaving.
        self.turn.close();
        if self.turn.try_recv().is_ok() {
            self.limit.release(Outcome::Other);
            return;
        }
        lock(&self.limit.state).lines[self.class.index()]
            .waiting
            .retain(|waiting| waiting.ticket != self.ticket);
    }
}

/// One slot. Dropping it, even when the call is cancelled, gives the slot back.
pub struct Permit<'a> {
    limit: &'a ModelLimit,
    outcome: Outcome,
}

impl Permit<'_> {
    /// Says how the call went, for the limit to learn from.
    pub fn finish(&mut self, outcome: Outcome) {
        self.outcome = outcome;
    }
}

impl Drop for Permit<'_> {
    fn drop(&mut self) {
        self.limit.release(self.outcome);
    }
}

/// A model that takes a slot from a [`ModelLimit`] for every call.
pub struct Limited<M> {
    inner: M,
    limit: Arc<ModelLimit>,
    class: Class,
}

impl<M> Limited<M> {
    /// Wraps `inner` so its calls, made for runs of `class`, share `limit`.
    pub fn new(inner: M, limit: Arc<ModelLimit>, class: Class) -> Self {
        Self {
            inner,
            limit,
            class,
        }
    }
}

impl<M: ModelPort> ModelPort for Limited<M> {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            let Ok(mut permit) = self.limit.acquire(self.class).await else {
                return Err(ModelError {
                    class: ErrorClass::RateLimited,
                    retry_after_ms: Some(5_000),
                    message: "too many model calls are in flight".to_owned(),
                });
            };
            let result = self.inner.complete(request, sink).await;
            permit.finish(match &result {
                Ok(_) => Outcome::Answered,
                Err(error)
                    if matches!(error.class, ErrorClass::RateLimited | ErrorClass::Timeout) =>
                {
                    Outcome::Slowed
                }
                Err(_) => Outcome::Other,
            });
            result
        })
    }
}

#[cfg(test)]
#[path = "limit_tests.rs"]
mod limit_tests;
