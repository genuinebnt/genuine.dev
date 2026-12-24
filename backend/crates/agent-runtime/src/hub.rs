//! Live runs: how a run in progress receives answers and Stop from other requests, and shows its progress to whoever is
//! watching it.
//!
//! A host keeps one [`Hub`] per audience. Launching a run registers it, so a later request (the owner's Stop, a client
//! tool's result, a reconnect) can reach it by id. A run belongs to the hub, not to the request that started it: closing
//! the tab or a phone putting the app in the background leaves it running, and only Stop or a limit ends it (plan §62 A1).
//! Every frame a run sends is kept until shortly after it ends, so a watcher can join late and read from any frame on.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use agent_core::{
    CONTRACT_VERSION, CallId, Config, Effect, Frame, Message, RunId, Site, ToolCall, ToolName,
    WaitReason,
};
use agent_ports::{Admission, ChunkSink, Clock, Inbound, Inbox, ModelPort, RunStore};
use tokio::sync::{Notify, Semaphore, mpsc};

use crate::capacity::{Capacity, Class, DecisionKind, DecisionLog, Recent, Refusal};
use crate::line::Line;
use crate::{DriverError, Runtime};

/// How many outside events may wait for one run. Answers and Stop are rare; a full queue means a client is misbehaving.
const INBOX_DEPTH: usize = 32;

/// What a live run is assumed to hold at least: a typical run keeps well under this, so it is a safe sum to budget with.
const RUN_MEMORY_RESERVE: usize = 512 * 1024;

/// How long an ended run's frames stay readable, for a watcher that reconnects just after the end.
const KEEP_ENDED: Duration = Duration::from_secs(120);

/// The longest a background run holds still after giving its place away, and how often it looks for room meanwhile.
const LONGEST_ASIDE: Duration = Duration::from_secs(120);
const LOOK_FOR_ROOM_EVERY: Duration = Duration::from_millis(500);

/// Keeps what running tools said, so the trace of a run is still there after its live stream has gone (plan §53).
pub trait FrameLog: Send + Sync {
    /// Notes a `progress`, `partial` or `heartbeat` frame of `run`. Called from the driver, so it must not wait: a host that
    /// writes to a database hands the frame to a task and drops it when that task is behind.
    fn record(&self, run: RunId, frame: &Frame);
}

/// Why an outside event could not be delivered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum DeliverError {
    /// No such run is live in this process: it ended, or never started here.
    #[error("that run is not live")]
    NotLive,
    /// The run has too many unread events.
    #[error("the run has too many unread events")]
    Full,
    /// The run is not waiting for an answer to that call: it never asked, or it was answered already.
    #[error("the run is not waiting for that answer")]
    NotWaiting,
}

/// Why a run could not be launched.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum LaunchError {
    /// A run with this id is already known to the hub.
    #[error("a run with this id already exists")]
    Duplicate,
    /// The hub did not take the run: its class is at its limit, the hub is full, or the runs hold all the memory they may.
    #[error("the {} runs are not taking more right now", .class.name())]
    Refused {
        /// The class that asked.
        class: Class,
        /// Why it was refused.
        reason: Refusal,
    },
    /// The process is shutting down and takes no new runs (plan §62 A3).
    #[error("the hub is draining")]
    Draining,
}

/// Every frame a run has sent, in order, whether more can come, and the calls it is waiting for someone to answer.
#[derive(Default)]
struct Feed {
    frames: Vec<Frame>,
    closed: bool,
    /// The calls the run asked someone else to answer, and who.
    waiting: HashMap<CallId, Asked>,
    /// What the owner answered, by call: the same answer sent again (the first reply was lost) is not a second one.
    answered: HashMap<CallId, Inbound>,
    /// Why the run holds still, from its last `Hold`, `Suspend` or `Release`.
    held: Option<Held>,
}

/// Who a run is waiting on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Asked {
    Owner,
    Browser,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Held {
    ByOwner,
    ByBudget,
}

impl Feed {
    /// Whether the run stands still for as long as a person or the budget takes. It costs no model or tool then, only the
    /// memory of its frames, so it takes no slot from a run that would work.
    fn parked(&self) -> bool {
        self.held.is_some() || self.waiting.values().any(|asked| *asked == Asked::Owner)
    }
}

struct Shared {
    feed: Mutex<Feed>,
    changed: Notify,
    /// What this run's frames weigh, counted into the hub's `memory` while the run is known.
    bytes: AtomicUsize,
    memory: Arc<AtomicUsize>,
}

impl Drop for Shared {
    fn drop(&mut self) {
        self.memory
            .fetch_sub(self.bytes.load(Ordering::Relaxed), Ordering::Relaxed);
    }
}

impl Shared {
    fn new(memory: Arc<AtomicUsize>) -> Self {
        Self {
            feed: Mutex::default(),
            changed: Notify::new(),
            bytes: AtomicUsize::new(0),
            memory,
        }
    }

    fn account(&self, frame: &Frame) {
        let weight = frame_bytes(frame);
        self.bytes.fetch_add(weight, Ordering::Relaxed);
        self.memory.fetch_add(weight, Ordering::Relaxed);
    }

    fn feed(&self) -> MutexGuard<'_, Feed> {
        // Every edit is one push or one flag, so a panicking holder cannot leave the feed half-edited.
        self.feed.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn push(&self, frame: Frame) {
        let mut feed = self.feed();
        if let Frame::Effect { effect } = &frame {
            match effect {
                Effect::RequestOwner { call } => {
                    feed.waiting.insert(call.id.clone(), Asked::Owner);
                }
                Effect::RunTool {
                    call,
                    site: Site::Client,
                } => {
                    feed.waiting.insert(call.id.clone(), Asked::Browser);
                }
                Effect::Hold => feed.held = Some(Held::ByOwner),
                Effect::Suspend => feed.held = Some(Held::ByBudget),
                Effect::Release => feed.held = None,
                _ => {}
            }
        }
        if !feed.closed {
            self.account(&frame);
            feed.frames.push(frame);
        }
        drop(feed);
        self.changed.notify_waiters();
    }

    fn close(&self, last: Frame) {
        let mut feed = self.feed();
        self.account(&last);
        feed.frames.push(last);
        feed.closed = true;
        drop(feed);
        self.changed.notify_waiters();
    }
}

struct Entry {
    /// `None` once the run has ended; its frames stay readable for [`KEEP_ENDED`].
    inbox: Option<mpsc::Sender<Inbound>>,
    shared: Arc<Shared>,
    class: Class,
    /// Set while the run has given its place to a more urgent one: it holds at its next model call until there is room.
    aside: bool,
}

impl Entry {
    /// Whether the run is live and working: one that ended, stands still or gave its place away takes no slot.
    fn working(&self) -> bool {
        self.inbox.is_some() && !self.aside && !self.shared.feed().parked()
    }
}

/// What a frame holds in memory, close enough to hold a budget to: its own size plus the text it carries.
fn frame_bytes(frame: &Frame) -> usize {
    let carried = match frame {
        Frame::Text { text } => text.len(),
        Frame::Progress { note, .. } => note.len(),
        Frame::Heartbeat { note, .. } => note.as_ref().map_or(0, String::len),
        Frame::Partial { content, .. } => value_bytes(content),
        Frame::Effect {
            effect: Effect::RunTool { call, .. } | Effect::RequestOwner { call },
        } => value_bytes(&call.args),
        Frame::Failed { message } => message.len(),
        _ => 0,
    };
    std::mem::size_of::<Frame>() + carried
}

fn value_bytes(value: &serde_json::Value) -> usize {
    use serde_json::Value;
    std::mem::size_of::<Value>()
        + match value {
            Value::String(text) => text.len(),
            Value::Array(items) => items.iter().map(value_bytes).sum(),
            Value::Object(fields) => fields
                .iter()
                .map(|(key, field)| key.len() + value_bytes(field))
                .sum(),
            _ => 0,
        }
}

type Runs = Mutex<HashMap<RunId, Entry>>;

fn lock(runs: &Runs) -> MutexGuard<'_, HashMap<RunId, Entry>> {
    // A panicking holder cannot leave the map half-edited (every edit is one insert, update or remove), so keep going.
    runs.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What a live run last said about its own progress.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Said {
    /// A short phrase in plain words, when the tool gave one.
    pub note: Option<String>,
    /// How many parts are done.
    pub done: Option<u32>,
    /// How many parts there are.
    pub total: Option<u32>,
}

/// A live run as a list of runs shows it: enough to draw a row without reading every frame.
#[derive(Debug, Clone, PartialEq)]
pub struct LiveRun {
    /// The run.
    pub run: RunId,
    /// How many tool calls it has started.
    pub steps: usize,
    /// True while a call waits for an answer from the owner or from the browser.
    pub waiting: bool,
    /// True while the owner has paused it.
    pub paused: bool,
    /// True while the budget holds it: it goes on by itself once there is budget again.
    pub out_of_budget: bool,
    /// The latest thing a running tool said, if any.
    pub said: Option<Said>,
    /// The tool call it started last: what it is working on now.
    pub latest_call: Option<ToolCall>,
}

/// The runs of one audience in this process.
#[derive(Clone)]
pub struct Hub {
    runs: Arc<Runs>,
    capacity: Capacity,
    draining: Arc<AtomicBool>,
    decisions: DecisionLog,
    /// What every known run's frames weigh, live or just ended.
    memory: Arc<AtomicUsize>,
    /// How long each class waited from launch to its first model request, newest samples only.
    start_delays: Arc<[Recent; 4]>,
    /// Where a refused launch may wait for room, when the host set one up.
    room: Option<Arc<WaitingRoom>>,
    /// Who waits for room and is shown their place meanwhile.
    line: Line,
    /// Where what tools said is kept, when the host set one up.
    frame_log: Option<Arc<dyn FrameLog>>,
}

/// Where a launch that was refused for lack of room may wait, so a short burst of visitors queues instead of being turned away.
struct WaitingRoom {
    /// The most launches that may be waiting at once, the one at the front included.
    depth: usize,
    /// The longest a launch waits for room before it is refused after all, counted from when it joined the line.
    patience: Duration,
    /// How often the front of the line looks again.
    poll: Duration,
    /// One permit: whoever holds it is at the front, and the semaphore hands it on in the order launches arrived.
    front: Semaphore,
    waiting: AtomicUsize,
}

/// Leaves the line when dropped, however the wait ended.
struct Place<'a>(&'a AtomicUsize);

impl Drop for Place<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

/// What one run's frames hold of the hub's memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Holding {
    /// The run.
    pub run: RunId,
    /// What it was launched as.
    pub class: Class,
    /// What its frames weigh, in bytes.
    pub bytes: usize,
    /// False for a run that has ended and is kept a while for a watcher that comes back.
    pub live: bool,
}

/// What a hub is carrying now, for the Capacity page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Load {
    /// Live runs of each class, in [`Class::ALL`] order.
    pub live: [usize; 4],
    /// What each class may have live, in [`Class::ALL`] order.
    pub limits: [usize; 4],
    /// Runs live, whatever their class.
    pub total_live: usize,
    /// The most runs the hub takes.
    pub total_limit: usize,
    /// What the frames of live and just-ended runs weigh, in bytes.
    pub memory_bytes: usize,
    /// The most they may weigh.
    pub memory_limit_bytes: usize,
    /// Launch to first model request, 99th percentile of the latest runs of each class, in [`Class::ALL`] order.
    pub start_delay_p99: [Option<Duration>; 4],
    /// The runs that make up `memory_bytes`, the heaviest first.
    pub holdings: Vec<Holding>,
}

impl Default for Hub {
    fn default() -> Self {
        Self::new()
    }
}

impl Hub {
    /// A hub with no limit on live runs.
    pub fn new() -> Self {
        Self::with_limit(usize::MAX)
    }

    /// A hub that refuses a launch while `max_live` runs are live, so a small server is never asked for more runs than it
    /// can drive.
    pub fn with_limit(max_live: usize) -> Self {
        Self::with_capacity(Capacity::flat(max_live), DecisionLog::new())
    }

    /// A hub that admits runs by class and memory under `capacity`, and notes every refusal in `decisions`.
    pub fn with_capacity(capacity: Capacity, decisions: DecisionLog) -> Self {
        Self {
            runs: Arc::default(),
            capacity,
            draining: Arc::default(),
            decisions,
            memory: Arc::default(),
            start_delays: Arc::new(std::array::from_fn(|_| Recent::new())),
            room: None,
            line: Line::default(),
            frame_log: None,
        }
    }

    /// The same hub, keeping what running tools say (`progress`, `partial` and changed `heartbeat` frames) in `log`.
    #[must_use]
    pub fn with_frame_log(mut self, log: Arc<dyn FrameLog>) -> Self {
        self.frame_log = Some(log);
        self
    }

    /// The same hub, with a line where a launch refused for lack of room waits its turn: at most `depth` launches wait, each
    /// for up to `patience`, and the one at the front looks again every `poll`. Without it a refused launch is refused at
    /// once. Waiting is first come, first served, and only for [`LaunchError::Refused`].
    #[must_use]
    pub fn with_waiting_room(mut self, depth: usize, patience: Duration, poll: Duration) -> Self {
        self.room = Some(Arc::new(WaitingRoom {
            depth,
            patience,
            poll,
            front: Semaphore::new(1),
            waiting: AtomicUsize::new(0),
        }));
        self
    }

    /// Runs `attempt` (a call to [`Hub::launch`] or [`Hub::resume`]) and, when it is refused for lack of room and the hub has
    /// a waiting room, tries again at the front of the line until it is admitted or the patience runs out. The last refusal
    /// is returned when the line is full, the patience is spent or the hub is draining.
    pub async fn when_room<T>(
        &self,
        mut attempt: impl FnMut() -> Result<T, LaunchError>,
    ) -> Result<T, LaunchError> {
        let refused = match attempt() {
            Err(error @ LaunchError::Refused { .. }) => error,
            other => return other,
        };
        let Some(room) = &self.room else {
            return Err(refused);
        };
        if room.waiting.fetch_add(1, Ordering::SeqCst) >= room.depth {
            room.waiting.fetch_sub(1, Ordering::SeqCst);
            return Err(refused);
        }
        let _place = Place(&room.waiting);
        let deadline = tokio::time::Instant::now() + room.patience;
        let Ok(Ok(_front)) = tokio::time::timeout_at(deadline, room.front.acquire()).await else {
            return Err(refused);
        };
        let mut last = refused;
        loop {
            if tokio::time::Instant::now() >= deadline {
                return Err(last);
            }
            tokio::time::sleep(room.poll.min(deadline - tokio::time::Instant::now())).await;
            match attempt() {
                Err(error @ LaunchError::Refused { .. }) => last = error,
                other => return other,
            }
        }
    }

    /// The line of those who wait for room and want to see their place. The hub never starts anything for them: whoever is at
    /// the front launches once [`Hub::no_room`] says nothing.
    pub fn line(&self) -> &Line {
        &self.line
    }

    /// Why a launch of `class` would be refused now, or `None` when there is room. Asking is not a refusal, so it is not noted.
    pub fn no_room(&self, class: Class) -> Option<Refusal> {
        self.room_for(&lock(&self.runs), class).err()
    }

    /// Whether the hub has stopped taking runs because the server is going down.
    pub fn is_draining(&self) -> bool {
        self.draining.load(Ordering::SeqCst)
    }

    /// What the hub carries now.
    pub fn load(&self) -> Load {
        let mut live = [0; 4];
        let mut holdings = Vec::new();
        for (run, entry) in lock(&self.runs).iter() {
            if entry.working() {
                live[entry.class.index()] += 1;
            }
            holdings.push(Holding {
                run: *run,
                class: entry.class,
                bytes: entry.shared.bytes.load(Ordering::Relaxed),
                live: entry.inbox.is_some(),
            });
        }
        holdings.sort_by_key(|holding| std::cmp::Reverse(holding.bytes));
        Load {
            live,
            limits: Class::ALL.map(|class| self.capacity.limit(class)),
            total_live: live.iter().sum(),
            total_limit: self.capacity.total,
            memory_bytes: self.memory.load(Ordering::Relaxed),
            memory_limit_bytes: self.capacity.memory_bytes,
            start_delay_p99: std::array::from_fn(|n| self.start_delays[n].p99()),
            holdings,
        }
    }

    /// How many runs are working. A run that waits for the owner, or for budget, is not one of them.
    pub fn working_runs(&self) -> usize {
        lock(&self.runs).values().filter(|e| e.working()).count()
    }

    /// Every run that has not ended, with what it last reported. Runs that ended within the last two minutes are left out:
    /// a list of live work is not a list of recent work.
    pub fn live(&self) -> Vec<LiveRun> {
        lock(&self.runs)
            .iter()
            .filter(|(_, entry)| entry.inbox.is_some())
            .map(|(run, entry)| {
                let feed = entry.shared.feed();
                let steps = feed
                    .frames
                    .iter()
                    .filter(|frame| {
                        matches!(
                            frame,
                            Frame::Effect {
                                effect: Effect::RunTool { .. }
                            }
                        )
                    })
                    .count();
                let said = feed.frames.iter().rev().find_map(|frame| match frame {
                    Frame::Progress {
                        note, done, total, ..
                    } => Some(Said {
                        note: Some(note.clone()),
                        done: *done,
                        total: *total,
                    }),
                    Frame::Heartbeat {
                        note, done, total, ..
                    } => Some(Said {
                        note: note.clone(),
                        done: *done,
                        total: *total,
                    }),
                    _ => None,
                });
                let latest_call = feed.frames.iter().rev().find_map(|frame| match frame {
                    Frame::Effect {
                        effect: Effect::RunTool { call, .. },
                    } => Some(call.clone()),
                    _ => None,
                });
                LiveRun {
                    run: *run,
                    steps,
                    waiting: !feed.waiting.is_empty(),
                    paused: feed.held == Some(Held::ByOwner),
                    out_of_budget: feed.held == Some(Held::ByBudget),
                    said,
                    latest_call,
                }
            })
            .collect()
    }

    /// Stops taking new runs and waits up to `patience` for the working ones to end or stand still. Whatever has not ended
    /// afterwards is left to the host's resume on the next boot. Returns how many runs were still working.
    pub async fn drain(&self, patience: Duration) -> usize {
        self.draining.store(true, Ordering::SeqCst);
        let deadline = tokio::time::Instant::now() + patience;
        while self.working_runs() > 0 && tokio::time::Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        self.working_runs()
    }

    /// The call a run asked the owner about, by its id: what an answer that changes the call starts from. It is still known
    /// once answered, so the same answer sent again can be read the same way.
    pub fn asked(&self, run: RunId, call: &CallId) -> Option<ToolCall> {
        let shared = lock(&self.runs).get(&run)?.shared.clone();
        let feed = shared.feed();
        if feed.waiting.get(call) != Some(&Asked::Owner) && !feed.answered.contains_key(call) {
            return None;
        }
        feed.frames.iter().rev().find_map(|frame| match frame {
            Frame::Effect {
                effect: Effect::RequestOwner { call: asked },
            } if asked.id == *call => Some(asked.clone()),
            _ => None,
        })
    }

    /// Delivers an outside event to a live run. An answer is taken once, and only for a call the run asked about. The
    /// owner's answer sent again is accepted and does nothing, also when the run has ended since; a different answer to the
    /// same call is refused.
    pub fn deliver(&self, run: RunId, event: Inbound) -> Result<(), DeliverError> {
        let (inbox, shared) = lock(&self.runs)
            .get(&run)
            .map(|entry| (entry.inbox.clone(), entry.shared.clone()))
            .ok_or(DeliverError::NotLive)?;
        let answered = match &event {
            Inbound::OwnerDecision { call, .. }
            | Inbound::TurnedBack { call, .. }
            | Inbound::ClientToolResult { call, .. } => {
                let mut feed = shared.feed();
                if let Some(earlier) = feed.answered.get(call) {
                    return (*earlier == event)
                        .then_some(())
                        .ok_or(DeliverError::NotWaiting);
                }
                if inbox.is_none() {
                    return Err(DeliverError::NotLive);
                }
                let asked = feed.waiting.remove(call).ok_or(DeliverError::NotWaiting)?;
                if asked == Asked::Owner {
                    feed.answered.insert(call.clone(), event.clone());
                }
                Some((call.clone(), asked))
            }
            _ => None,
        };
        let sender = inbox.ok_or(DeliverError::NotLive)?;
        sender.try_send(event).map_err(|error| match error {
            mpsc::error::TrySendError::Full(_) => {
                // Not delivered, so the call is still waiting and the client may send it again.
                if let Some((call, asked)) = answered {
                    let mut feed = shared.feed();
                    feed.answered.remove(&call);
                    feed.waiting.insert(call, asked);
                }
                DeliverError::Full
            }
            mpsc::error::TrySendError::Closed(_) => DeliverError::NotLive,
        })
    }

    /// Watches a run from frame `after` on (0 for all of it): live, or ended within the last two minutes.
    pub fn watch(&self, run: RunId, after: usize) -> Option<Watch> {
        let shared = lock(&self.runs).get(&run)?.shared.clone();
        Some(Watch {
            run,
            shared,
            at: after,
        })
    }

    fn register(&self, class: Class, run: RunId) -> Result<(HubInbox, Arc<Shared>), LaunchError> {
        let (sender, receiver) = mpsc::channel(INBOX_DEPTH);
        if self.draining.load(Ordering::SeqCst) {
            return Err(LaunchError::Draining);
        }
        let mut runs = lock(&self.runs);
        if runs.contains_key(&run) {
            return Err(LaunchError::Duplicate);
        }
        let gives_way = match self.room_for(&runs, class) {
            Ok(gives_way) => gives_way,
            Err(reason) => {
                drop(runs);
                self.decisions.note(DecisionKind::Refused { class, reason });
                return Err(LaunchError::Refused { class, reason });
            }
        };
        if let Some(entry) = gives_way.and_then(|run| runs.get_mut(&run)) {
            entry.aside = true;
            self.decisions.note(DecisionKind::BackgroundSteppedAside);
        }
        let shared = Arc::new(Shared::new(self.memory.clone()));
        runs.insert(
            run,
            Entry {
                inbox: Some(sender),
                shared: shared.clone(),
                class,
                aside: false,
            },
        );
        let inbox = HubInbox {
            receiver,
            run,
            hub: self.clone(),
        };
        Ok((inbox, shared))
    }

    /// Whether a run of `class` may start now, and which run gives its place for it when every slot is taken.
    fn room_for(
        &self,
        runs: &HashMap<RunId, Entry>,
        class: Class,
    ) -> Result<Option<RunId>, Refusal> {
        let gives_way = if self.has_a_slot(runs, class) {
            None
        } else {
            Some(self.may_step_aside(runs, class).ok_or(Refusal::Full)?)
        };
        // A run's frames grow after it starts, so a live run is counted at no less than the room a run usually needs: without
        // that, a burst of launches would all see an empty hub and together outgrow the budget.
        let committed: usize = runs
            .values()
            .map(|entry| {
                let held = entry.shared.bytes.load(Ordering::Relaxed);
                if entry.inbox.is_some() {
                    held.max(RUN_MEMORY_RESERVE)
                } else {
                    held
                }
            })
            .sum();
        if committed + RUN_MEMORY_RESERVE > self.capacity.memory_bytes {
            return Err(Refusal::Memory);
        }
        Ok(gives_way)
    }

    /// A background run whose place a full hub can give to the owner's question. It is not stopped: what it is doing
    /// finishes, and it holds at its next model call.
    fn may_step_aside(&self, runs: &HashMap<RunId, Entry>, class: Class) -> Option<RunId> {
        let of_class = runs
            .values()
            .filter(|entry| entry.working() && entry.class == class)
            .count();
        if class != Class::Interactive || of_class >= self.capacity.limit(class) {
            return None;
        }
        runs.iter()
            .find(|(_, entry)| entry.working() && entry.class == Class::Background)
            .map(|(run, _)| *run)
    }

    /// Holds a run that gave its place away until there is room for it again, for at most [`LONGEST_ASIDE`].
    async fn until_there_is_room(self, run: RunId) {
        if !lock(&self.runs).get(&run).is_some_and(|entry| entry.aside) {
            return;
        }
        let began = tokio::time::Instant::now();
        loop {
            tokio::time::sleep(LOOK_FOR_ROOM_EVERY).await;
            let aged = began.elapsed() >= LONGEST_ASIDE;
            let mut runs = lock(&self.runs);
            let room = self.has_a_slot(&runs, Class::Background);
            let Some(entry) = runs.get_mut(&run) else {
                return;
            };
            if room || aged {
                entry.aside = false;
                drop(runs);
                self.decisions.note(DecisionKind::BackgroundSteppedBack {
                    waited: began.elapsed(),
                    aged: !room,
                });
                return;
            }
        }
    }

    fn has_a_slot(&self, runs: &HashMap<RunId, Entry>, class: Class) -> bool {
        let (mut of_class, mut all) = (0, 0);
        for entry in runs.values().filter(|entry| entry.working()) {
            all += 1;
            of_class += usize::from(entry.class == class);
        }
        all < self.capacity.usable_by(class) && of_class < self.capacity.limit(class)
    }

    fn ended(&self, run: RunId) {
        if let Some(entry) = lock(&self.runs).get_mut(&run) {
            entry.inbox = None;
        }
        let hub = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(KEEP_ENDED).await;
            lock(&hub.runs).remove(&run);
        });
    }

    /// Starts `runtime` on `opening` in the background and returns a watch from its first frame. The run keeps going when
    /// the watch is dropped. `on_fault` receives a fault of the host or store, so the host can log it; watchers only see a
    /// plain sentence.
    pub fn launch<M, S, A, C>(
        &self,
        class: Class,
        runtime: Arc<Runtime<M, S, A, C>>,
        id: RunId,
        opening: Vec<Message>,
        config: Config,
        on_fault: impl FnOnce(&DriverError) + Send + 'static,
    ) -> Result<Watch, LaunchError>
    where
        M: ModelPort + 'static,
        S: RunStore + 'static,
        A: Admission + 'static,
        C: Clock + 'static,
    {
        self.spawn(class, runtime, id, Some(opening), config, on_fault)
    }

    /// Carries on a run from its log, after a restart (plan §62 B3). Its frames begin again here: a watcher that saw the
    /// earlier ones reads the conversation back from the host's record instead.
    pub fn resume<M, S, A, C>(
        &self,
        class: Class,
        runtime: Arc<Runtime<M, S, A, C>>,
        id: RunId,
        config: Config,
        on_fault: impl FnOnce(&DriverError) + Send + 'static,
    ) -> Result<Watch, LaunchError>
    where
        M: ModelPort + 'static,
        S: RunStore + 'static,
        A: Admission + 'static,
        C: Clock + 'static,
    {
        self.spawn(class, runtime, id, None, config, on_fault)
    }

    fn spawn<M, S, A, C>(
        &self,
        class: Class,
        runtime: Arc<Runtime<M, S, A, C>>,
        id: RunId,
        opening: Option<Vec<Message>>,
        config: Config,
        on_fault: impl FnOnce(&DriverError) + Send + 'static,
    ) -> Result<Watch, LaunchError>
    where
        M: ModelPort + 'static,
        S: RunStore + 'static,
        A: Admission + 'static,
        C: Clock + 'static,
    {
        let launched = Instant::now();
        let (mut inbox, shared) = self.register(class, id)?;
        let mut sink = FrameSink {
            shared: shared.clone(),
            launched: Some(launched),
            start_delays: self.start_delays.clone(),
            class,
            log: self.frame_log.clone().map(|log| (log, id)),
            last_said: HashMap::new(),
            mid_line: false,
            new_step: false,
        };
        shared.push(Frame::Started {
            run: id,
            contract: CONTRACT_VERSION.to_owned(),
        });
        tokio::spawn(async move {
            let driven = match opening {
                Some(opening) => {
                    runtime
                        .start(id, opening, &config, &mut inbox, &mut sink)
                        .await
                }
                None => runtime.resume(id, &config, &mut inbox, &mut sink).await,
            };
            let last = match driven {
                Ok(finished) => Frame::Finished {
                    run: Box::new(finished.run),
                },
                Err(error) => {
                    // The cause may name internals: the owner gets a sentence, the host's hook gets the rest.
                    on_fault(&error);
                    Frame::Failed {
                        message: "The assistant stopped because of a fault on the server."
                            .to_owned(),
                    }
                }
            };
            sink.shared.close(last);
        });
        Ok(Watch {
            run: id,
            shared,
            at: 0,
        })
    }
}

/// A run's receiving end of [`Hub::deliver`].
pub struct HubInbox {
    receiver: mpsc::Receiver<Inbound>,
    run: RunId,
    hub: Hub,
}

impl Inbox for HubInbox {
    async fn next(&mut self) -> Option<Inbound> {
        self.receiver.recv().await
    }

    fn turn(&self) -> agent_ports::BoxFuture<'static, ()> {
        Box::pin(self.hub.clone().until_there_is_room(self.run))
    }
}

impl Drop for HubInbox {
    fn drop(&mut self) {
        self.hub.ended(self.run);
    }
}

/// Turns what a run produces into frames.
struct FrameSink {
    shared: Arc<Shared>,
    /// When the run was launched, until its first model request leaves.
    launched: Option<Instant>,
    start_delays: Arc<[Recent; 4]>,
    class: Class,
    /// Where tool frames are kept, and whose run this is.
    log: Option<(Arc<dyn FrameLog>, RunId)>,
    /// What each running call last said, so a heartbeat that only repeats it is not kept again.
    last_said: HashMap<CallId, Heard>,
    /// Whether the answer so far stops in the middle of a line, and whether a later step is about to go on from there.
    mid_line: bool,
    new_step: bool,
}

/// What a call said: its note and how far along it is.
type Heard = (Option<String>, Option<u32>, Option<u32>);

impl FrameSink {
    /// Keeps a tool frame in the log, unless it is a heartbeat that repeats the last thing the call said.
    fn keep(&mut self, frame: &Frame) {
        let Some((log, run)) = &self.log else {
            return;
        };
        match frame {
            Frame::Progress {
                call,
                note,
                done,
                total,
            } => {
                self.last_said
                    .insert(call.clone(), (Some(note.clone()), *done, *total));
            }
            Frame::Heartbeat {
                call,
                note,
                done,
                total,
            } => {
                let said = (note.clone(), *done, *total);
                if self.last_said.get(call) == Some(&said) {
                    return;
                }
                self.last_said.insert(call.clone(), said);
            }
            _ => {}
        }
        log.record(*run, frame);
    }
}

impl ChunkSink for FrameSink {
    fn model_requested(&mut self, _step: u32) {
        self.new_step = true;
        if let Some(launched) = self.launched.take() {
            self.start_delays[self.class.index()].add(launched.elapsed());
        }
    }

    fn text(&mut self, chunk: &str) {
        // What the model says after a tool call is a paragraph of its own; joined to the line before, a heading or a list in
        // it would show as its raw marks.
        let text = if std::mem::take(&mut self.new_step) && self.mid_line {
            format!("\n\n{}", chunk.trim_start())
        } else {
            chunk.to_owned()
        };
        self.mid_line = !text.ends_with('\n');
        self.shared.push(Frame::Text { text });
    }

    fn arguments(&mut self, tool: &ToolName, call: u32, json: &str, first: bool) {
        self.shared.push(Frame::Composing {
            tool: tool.clone(),
            call,
            json: json.to_owned(),
            first,
        });
    }

    fn waiting(&mut self, why: WaitReason, ms: u64) {
        let frame = Frame::Waiting { why, ms };
        self.keep(&frame);
        self.shared.push(frame);
    }

    fn progress(&mut self, call: &CallId, note: &str, done: Option<u32>, total: Option<u32>) {
        let frame = Frame::Progress {
            call: call.clone(),
            note: note.to_owned(),
            done,
            total,
        };
        self.keep(&frame);
        self.shared.push(frame);
    }

    fn partial(&mut self, call: &CallId, content: &serde_json::Value) {
        let frame = Frame::Partial {
            call: call.clone(),
            content: content.clone(),
        };
        self.keep(&frame);
        self.shared.push(frame);
    }

    fn checking(&mut self, call: &CallId) {
        self.shared.push(Frame::Checking { call: call.clone() });
    }

    fn checked(&mut self, call: &CallId, findings: &[agent_core::Finding]) {
        self.shared.push(Frame::Checked {
            call: call.clone(),
            findings: findings.to_vec(),
        });
    }

    fn tool_done(&mut self, call: &CallId, ok: bool, ms: u64) {
        self.last_said.remove(call);
        self.shared.push(Frame::ToolDone {
            call: call.clone(),
            ok,
            ms,
        });
    }

    fn heartbeat(
        &mut self,
        call: &CallId,
        note: Option<&str>,
        done: Option<u32>,
        total: Option<u32>,
    ) {
        let frame = Frame::Heartbeat {
            call: call.clone(),
            note: note.map(str::to_owned),
            done,
            total,
        };
        self.keep(&frame);
        self.shared.push(frame);
    }

    fn effect(&mut self, effect: &Effect) {
        // Only effects a client acts on or shows are worth a frame.
        if matches!(
            effect,
            Effect::RunTool { .. }
                | Effect::RequestOwner { .. }
                | Effect::ReportDenied { .. }
                | Effect::Suspend
                | Effect::Hold
                | Effect::Release
        ) {
            self.shared.push(Frame::Effect {
                effect: effect.clone(),
            });
        }
    }
}

/// One reader of a run's frames. Readers never hold each other up: each keeps its own place in the run's one list, so a
/// slow client costs no memory beyond the run's own frames.
pub struct Watch {
    run: RunId,
    shared: Arc<Shared>,
    at: usize,
}

impl Watch {
    /// The run being watched.
    pub fn run(&self) -> RunId {
        self.run
    }

    /// How many frames this watch has read, counting from the run's first; a reconnect passes it as `after`.
    pub fn position(&self) -> usize {
        self.at
    }

    /// How many frames the run has already sent that this watch has not read yet: what it is about to read of the past.
    pub fn behind(&self) -> usize {
        self.shared.feed().frames.len().saturating_sub(self.at)
    }

    /// The next frame, or `None` after the last one.
    pub async fn next(&mut self) -> Option<Frame> {
        loop {
            let changed = self.shared.changed.notified();
            tokio::pin!(changed);
            // Registered before looking, so a frame pushed between the look and the wait still wakes this watch.
            changed.as_mut().enable();
            {
                let feed = self.shared.feed();
                if let Some(frame) = feed.frames.get(self.at) {
                    self.at += 1;
                    return Some(frame.clone());
                }
                if feed.closed {
                    return None;
                }
            }
            changed.await;
        }
    }
}

#[cfg(test)]
#[path = "hub_tests.rs"]
mod hub_tests;
