//! What a host may run at once and what it owes the owner while doing so (docs/AGENT-PLAN.md §23, §37.2, §37.4).
//!
//! Runs belong to a [`Class`]. A [`Capacity`] says how many of each may be live, how many slots stay free for the
//! owner's own questions, and how much memory the runs' frames may hold. A hub that is full refuses at once with a reason
//! and a time to try again, because a queue that grows is a latency nobody asked for: the callers that can wait (a
//! routine) retry, the ones that cannot (a person typing) are told. Everything that is refused or slowed on purpose is
//! written to a [`DecisionLog`], which is what the owner's Capacity page reads.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// What a run is for, which decides how much of the host it may take and whether it waits for the owner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Class {
    /// The owner is waiting for it: a question in the chat, a visitor's question.
    Interactive,
    /// A change the owner asked for and will review: a proposal, a tweak.
    Edit,
    /// A check or an audit of something that already exists.
    Check,
    /// Work nobody is waiting for: routines, suggestions, indexing. It holds still while the owner types.
    Background,
}

impl Class {
    /// Every class, most urgent first.
    pub const ALL: [Class; 4] = [
        Class::Interactive,
        Class::Edit,
        Class::Check,
        Class::Background,
    ];

    /// The name a page or a log line uses.
    pub fn name(self) -> &'static str {
        match self {
            Class::Interactive => "interactive",
            Class::Edit => "edit",
            Class::Check => "check",
            Class::Background => "background",
        }
    }

    /// Whether the owner is waiting on this class right now.
    pub fn is_waited_on(self) -> bool {
        matches!(self, Class::Interactive | Class::Edit)
    }

    /// The class's place in [`Class::ALL`], which is how a [`Load`](crate::hub::Load) is indexed.
    pub fn index(self) -> usize {
        match self {
            Class::Interactive => 0,
            Class::Edit => 1,
            Class::Check => 2,
            Class::Background => 3,
        }
    }
}

/// How much one hub may carry.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Capacity {
    /// Most runs live at once, whatever their class.
    pub total: usize,
    /// Most live runs of each class, in [`Class::ALL`] order.
    pub per_class: [usize; 4],
    /// Slots only [`Class::Interactive`] may take, so the owner's question never waits behind work nobody is waiting for.
    pub reserved_for_interactive: usize,
    /// Most bytes the frames of live and just-ended runs may hold together.
    pub memory_bytes: usize,
}

impl Capacity {
    /// `total` runs of any class and no memory limit: a hub whose runs are all alike.
    pub fn flat(total: usize) -> Self {
        Self {
            total,
            per_class: [total; 4],
            reserved_for_interactive: 0,
            memory_bytes: usize::MAX,
        }
    }

    /// Most live runs of `class`.
    pub fn limit(&self, class: Class) -> usize {
        self.per_class[class.index()]
    }

    /// The slots `class` may use together with every other class of its kind: a class below interactive leaves the
    /// reserved slots free.
    pub fn usable_by(&self, class: Class) -> usize {
        if class == Class::Interactive {
            self.total
        } else {
            self.total.saturating_sub(self.reserved_for_interactive)
        }
    }
}

/// Why a run was not started.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    /// The class, or the whole hub, is at its limit.
    Full,
    /// The runs already hold the memory they are allowed.
    Memory,
}

impl Refusal {
    /// How long a caller should wait before trying again, in seconds. A full class frees up when a run ends, which is
    /// seconds to a minute; memory frees when an ended run's frames expire.
    pub fn retry_after_secs(self) -> u64 {
        match self {
            Refusal::Full => 5,
            Refusal::Memory => 30,
        }
    }
}

/// Something the host did on purpose to protect the owner or the server.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DecisionKind {
    /// A run was not started.
    Refused {
        /// Which class asked.
        class: Class,
        /// Why not.
        reason: Refusal,
    },
    /// A background run waits because the owner is typing.
    BackgroundPaused,
    /// A background run went on after the owner stopped, or after it had waited as long as it may.
    BackgroundResumed {
        /// How long it waited.
        waited: Duration,
        /// True when it went on because it had waited as long as it may, not because the owner stopped.
        aged: bool,
    },
    /// A background run gave its place to a question of the owner's, and holds at its next model call.
    BackgroundSteppedAside,
    /// A background run that had given its place went on, because there was room or because it had waited as long as it may.
    BackgroundSteppedBack {
        /// How long it held still.
        waited: Duration,
        /// True when it went on without room, having waited as long as it may.
        aged: bool,
    },
    /// The limit on model calls in flight moved.
    ModelLimitChanged {
        /// Before.
        from: usize,
        /// After.
        to: usize,
        /// In plain words.
        why: &'static str,
    },
}

/// One entry of the [`DecisionLog`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Decision {
    /// When it happened, in milliseconds since the Unix epoch.
    pub at_ms: u64,
    /// What happened.
    pub kind: DecisionKind,
}

/// How many decisions are kept: the page shows a handful, and a burst of refusals must not grow the log.
const KEPT_DECISIONS: usize = 64;

/// The last decisions, newest last. Shared by every part of a host that makes one.
#[derive(Debug, Clone, Default)]
pub struct DecisionLog {
    kept: Arc<Mutex<VecDeque<Decision>>>,
}

impl DecisionLog {
    /// An empty log.
    pub fn new() -> Self {
        Self::default()
    }

    /// Notes a decision made now.
    pub fn note(&self, kind: DecisionKind) {
        let at_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| u64::try_from(since.as_millis()).unwrap_or(0));
        let mut kept = lock(&self.kept);
        if kept.len() == KEPT_DECISIONS {
            kept.pop_front();
        }
        kept.push_back(Decision { at_ms, kind });
    }

    /// The most recent `count` decisions, newest first.
    pub fn recent(&self, count: usize) -> Vec<Decision> {
        lock(&self.kept).iter().rev().take(count).cloned().collect()
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    // Every edit is one push or one pop, so a panicking holder cannot leave the data half-edited.
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The most recent samples of how long something took, for a percentile that follows the present rather than the
/// whole life of the process.
#[derive(Debug)]
pub(crate) struct Recent {
    samples: Mutex<VecDeque<Duration>>,
}

/// How many samples a percentile is taken over.
const KEPT_SAMPLES: usize = 256;

impl Recent {
    pub(crate) fn new() -> Self {
        Self {
            samples: Mutex::new(VecDeque::with_capacity(KEPT_SAMPLES)),
        }
    }

    pub(crate) fn add(&self, sample: Duration) {
        let mut samples = lock(&self.samples);
        if samples.len() == KEPT_SAMPLES {
            samples.pop_front();
        }
        samples.push_back(sample);
    }

    /// The 99th percentile of the kept samples; `None` when there are none.
    pub(crate) fn p99(&self) -> Option<Duration> {
        let mut sorted: Vec<Duration> = lock(&self.samples).iter().copied().collect();
        if sorted.is_empty() {
            return None;
        }
        sorted.sort_unstable();
        let rank = (sorted.len() * 99).div_ceil(100).max(1);
        sorted.get(rank - 1).copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_log_keeps_the_newest_decisions_and_drops_the_oldest() {
        let log = DecisionLog::new();
        for n in 0..(KEPT_DECISIONS + 10) {
            log.note(DecisionKind::ModelLimitChanged {
                from: n,
                to: n + 1,
                why: "test",
            });
        }
        let recent = log.recent(1_000);
        assert_eq!(recent.len(), KEPT_DECISIONS);
        assert!(matches!(
            recent[0].kind,
            DecisionKind::ModelLimitChanged { from, .. } if from == KEPT_DECISIONS + 9
        ));
    }

    #[test]
    fn p99_is_the_slow_tail_not_the_average() {
        let samples = Recent::new();
        assert_eq!(samples.p99(), None);
        for _ in 0..99 {
            samples.add(Duration::from_millis(2));
        }
        samples.add(Duration::from_millis(80));
        assert_eq!(samples.p99(), Some(Duration::from_millis(2)));
        samples.add(Duration::from_millis(90));
        assert_eq!(samples.p99(), Some(Duration::from_millis(80)));
    }

    #[test]
    fn a_class_below_interactive_leaves_the_reserved_slots_free() {
        let capacity = Capacity {
            total: 4,
            per_class: [4, 3, 2, 1],
            reserved_for_interactive: 1,
            memory_bytes: usize::MAX,
        };
        assert_eq!(capacity.usable_by(Class::Interactive), 4);
        assert_eq!(capacity.usable_by(Class::Background), 3);
    }
}
