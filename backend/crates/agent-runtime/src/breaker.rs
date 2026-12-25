//! The circuit breaker (plan §56): a model that keeps failing is left alone for a while instead of being asked again by
//! every run at once. After enough failures close together the circuit opens; once it has been open long enough one call
//! goes through to try the model, and its answer closes the circuit or opens it again.

use std::collections::{BTreeMap, VecDeque};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use agent_core::ErrorClass;
use tokio::time::Instant;

/// When a circuit opens and for how long.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BreakerConfig {
    /// Failures within `window`, with no answer between them, that open the circuit.
    pub failures: usize,
    /// How close together they must be.
    pub window: Duration,
    /// How long the circuit stays open before one call tries the model.
    pub open_for: Duration,
}

impl Default for BreakerConfig {
    fn default() -> Self {
        Self {
            failures: 5,
            window: Duration::from_secs(60),
            open_for: Duration::from_secs(30),
        }
    }
}

/// How long a call waits before looking again while another call is trying the model.
const WHILE_PROBING: Duration = Duration::from_secs(1);

/// Whether a failure says the provider itself is in trouble. A refused key, a request it turned down or a request to slow
/// down are all answers from a provider that is up.
fn provider_is_failing(class: ErrorClass) -> bool {
    matches!(
        class,
        ErrorClass::Transient | ErrorClass::Timeout | ErrorClass::Unknown
    )
}

#[derive(Default)]
struct State {
    failed_at: VecDeque<Instant>,
    open_until: Option<Instant>,
    probing: bool,
}

/// One model's circuit.
#[derive(Default)]
pub struct Breaker {
    config: BreakerConfig,
    state: Mutex<State>,
}

/// What a call may do now.
pub enum Gate<'a> {
    /// Make the call and report how it went.
    Go(Ticket<'a>),
    /// The circuit is open: ask again after this long.
    Wait(Duration),
}

fn lock<T>(state: &Mutex<T>) -> MutexGuard<'_, T> {
    // Every edit leaves the state consistent before it can panic, so keep going.
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Breaker {
    /// A closed circuit.
    pub fn new(config: BreakerConfig) -> Self {
        Self {
            config,
            state: Mutex::default(),
        }
    }

    /// Whether a call may be made now.
    pub fn admit(&self) -> Gate<'_> {
        let mut state = lock(&self.state);
        let probe = match state.open_until {
            None => false,
            Some(until) => {
                let left = until.saturating_duration_since(Instant::now());
                if !left.is_zero() {
                    return Gate::Wait(left);
                }
                if state.probing {
                    return Gate::Wait(WHILE_PROBING);
                }
                state.probing = true;
                true
            }
        };
        Gate::Go(Ticket {
            breaker: self,
            probe,
        })
    }

    /// Whether the circuit is open, for a screen or a log.
    pub fn is_open(&self) -> bool {
        lock(&self.state).open_until.is_some()
    }
}

/// Leave to make one call. Dropped without a report (the owner pressed Stop), it says nothing about the model, and if
/// this was the trial call another may take its place.
pub struct Ticket<'a> {
    breaker: &'a Breaker,
    probe: bool,
}

impl Ticket<'_> {
    /// The model answered, so it is there: one that turns away every third call for being busy is worth asking again, and only
    /// failures with no answer between them open the circuit.
    pub fn answered(mut self) {
        let mut state = lock(&self.breaker.state);
        if std::mem::replace(&mut self.probe, false) {
            *state = State::default();
        } else {
            state.failed_at.clear();
        }
    }

    /// The call failed with `class`.
    pub fn failed(mut self, class: ErrorClass) {
        if !provider_is_failing(class) {
            return self.answered();
        }
        let now = Instant::now();
        let config = self.breaker.config;
        let mut state = lock(&self.breaker.state);
        if std::mem::replace(&mut self.probe, false) {
            state.probing = false;
            state.open_until = Some(now + config.open_for);
            return;
        }
        state.failed_at.push_back(now);
        while state
            .failed_at
            .front()
            .is_some_and(|at| now.duration_since(*at) > config.window)
        {
            state.failed_at.pop_front();
        }
        if state.failed_at.len() >= config.failures && state.open_until.is_none() {
            state.open_until = Some(now + config.open_for);
            tracing::warn!(
                failures = state.failed_at.len(),
                open_for_s = config.open_for.as_secs(),
                "a model keeps failing; leaving it alone for a while"
            );
        }
    }
}

impl Drop for Ticket<'_> {
    fn drop(&mut self) {
        if self.probe {
            lock(&self.breaker.state).probing = false;
        }
    }
}

/// The circuits of one process, one per route name, shared by every run.
#[derive(Default)]
pub struct Breakers {
    config: BreakerConfig,
    by_name: Mutex<BTreeMap<String, Arc<Breaker>>>,
}

impl Breakers {
    /// No circuits yet; each is made when first asked for.
    pub fn new(config: BreakerConfig) -> Self {
        Self {
            config,
            by_name: Mutex::default(),
        }
    }

    /// The circuit of a route.
    pub fn named(&self, name: &str) -> Arc<Breaker> {
        lock(&self.by_name)
            .entry(name.to_owned())
            .or_insert_with(|| Arc::new(Breaker::new(self.config)))
            .clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn breaker() -> Breaker {
        Breaker::new(BreakerConfig::default())
    }

    fn fail(breaker: &Breaker, class: ErrorClass) {
        match breaker.admit() {
            Gate::Go(ticket) => ticket.failed(class),
            Gate::Wait(_) => panic!("the circuit is open"),
        }
    }

    async fn wait(seconds: u64) {
        tokio::time::advance(Duration::from_secs(seconds)).await;
    }

    #[tokio::test(start_paused = true)]
    async fn five_failures_within_a_minute_open_the_circuit() {
        let breaker = breaker();
        for _ in 0..4 {
            fail(&breaker, ErrorClass::Transient);
            wait(10).await;
        }
        assert!(!breaker.is_open());
        fail(&breaker, ErrorClass::Transient);
        assert!(matches!(
            breaker.admit(),
            Gate::Wait(left) if left == Duration::from_secs(30)
        ));
    }

    #[tokio::test(start_paused = true)]
    async fn failures_spread_over_more_than_a_minute_do_not_open_it() {
        let breaker = breaker();
        for _ in 0..10 {
            fail(&breaker, ErrorClass::Transient);
            wait(16).await;
        }
        assert!(!breaker.is_open());
    }

    #[tokio::test(start_paused = true)]
    async fn a_busy_model_that_answers_now_and_then_is_not_left_alone() {
        let breaker = breaker();
        for _ in 0..4 {
            fail(&breaker, ErrorClass::Transient);
            fail(&breaker, ErrorClass::Transient);
            match breaker.admit() {
                Gate::Go(ticket) => ticket.answered(),
                Gate::Wait(_) => panic!("the circuit is open"),
            }
        }
        assert!(!breaker.is_open());
    }

    #[tokio::test(start_paused = true)]
    async fn an_answer_that_refuses_is_not_a_provider_failing() {
        let breaker = breaker();
        for class in [
            ErrorClass::Auth,
            ErrorClass::Refused,
            ErrorClass::ContextTooLong,
            ErrorClass::RateLimited,
        ] {
            for _ in 0..5 {
                fail(&breaker, class);
            }
        }
        assert!(!breaker.is_open());
    }

    #[tokio::test(start_paused = true)]
    async fn after_the_wait_one_call_tries_the_model_and_the_others_wait_for_its_answer() {
        let breaker = breaker();
        for _ in 0..5 {
            fail(&breaker, ErrorClass::Transient);
        }
        wait(30).await;
        let Gate::Go(trial) = breaker.admit() else {
            panic!("the trial call may go");
        };
        assert!(matches!(breaker.admit(), Gate::Wait(_)));
        trial.answered();
        assert!(!breaker.is_open());
    }

    #[tokio::test(start_paused = true)]
    async fn a_trial_call_that_fails_opens_the_circuit_again_and_a_dropped_one_frees_its_place() {
        let breaker = breaker();
        for _ in 0..5 {
            fail(&breaker, ErrorClass::Transient);
        }
        wait(30).await;
        let Gate::Go(stopped) = breaker.admit() else {
            panic!("the trial call may go");
        };
        drop(stopped);
        fail(&breaker, ErrorClass::Transient);
        assert!(matches!(
            breaker.admit(),
            Gate::Wait(left) if left == Duration::from_secs(30)
        ));
    }
}
