//! Live runs: how a run in progress receives answers and Stop from other requests, and shows its progress to whoever is
//! watching it.
//!
//! A host keeps one [`Hub`] per audience. Launching a run registers it, so a later request (the owner's Stop, a client
//! tool's result, a reconnect) can reach it by id. A run belongs to the hub, not to the request that started it: closing
//! the tab or a phone putting the app in the background leaves it running, and only Stop or a limit ends it (plan §62 A1).
//! Every frame a run sends is kept until shortly after it ends, so a watcher can join late and read from any frame on.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use agent_core::{CONTRACT_VERSION, CallId, Config, Effect, Frame, Message, RunId, Site, ToolCall};
use agent_ports::{Admission, ChunkSink, Clock, Inbound, Inbox, ModelPort, RunStore};
use tokio::sync::{Notify, mpsc};

use crate::{DriverError, Runtime};

/// How many outside events may wait for one run. Answers and Stop are rare; a full queue means a client is misbehaving.
const INBOX_DEPTH: usize = 32;

/// How long an ended run's frames stay readable, for a watcher that reconnects just after the end.
const KEEP_ENDED: Duration = Duration::from_secs(120);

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
    /// The hub already has as many live runs as it allows.
    #[error("too many runs are live")]
    Busy,
    /// The process is shutting down and takes no new runs (plan §62 A3).
    #[error("the hub is draining")]
    Draining,
}

/// Every frame a run has sent, in order, whether more can come, and the calls it is waiting for someone to answer.
#[derive(Default)]
struct Feed {
    frames: Vec<Frame>,
    closed: bool,
    waiting: HashSet<CallId>,
}

#[derive(Default)]
struct Shared {
    feed: Mutex<Feed>,
    changed: Notify,
}

impl Shared {
    fn feed(&self) -> MutexGuard<'_, Feed> {
        // Every edit is one push or one flag, so a panicking holder cannot leave the feed half-edited.
        self.feed.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn push(&self, frame: Frame) {
        let mut feed = self.feed();
        if let Frame::Effect {
            effect:
                Effect::RequestOwner { call }
                | Effect::RunTool {
                    call,
                    site: Site::Client,
                },
        } = &frame
        {
            feed.waiting.insert(call.id.clone());
        }
        if !feed.closed {
            feed.frames.push(frame);
        }
        drop(feed);
        self.changed.notify_waiters();
    }

    fn close(&self, last: Frame) {
        let mut feed = self.feed();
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
    /// The latest thing a running tool said, if any.
    pub said: Option<Said>,
    /// The tool call it started last: what it is working on now.
    pub latest_call: Option<ToolCall>,
}

/// The runs of one audience in this process.
#[derive(Clone)]
pub struct Hub {
    runs: Arc<Runs>,
    max_live: usize,
    draining: Arc<AtomicBool>,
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
        Self {
            runs: Arc::default(),
            max_live,
            draining: Arc::default(),
        }
    }

    /// How many runs are live.
    pub fn live_runs(&self) -> usize {
        live_count(&lock(&self.runs))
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
                // The last Hold or Release the run said is whether it is paused now.
                let paused = feed
                    .frames
                    .iter()
                    .rev()
                    .find_map(|frame| match frame {
                        Frame::Effect {
                            effect: Effect::Hold,
                        } => Some(true),
                        Frame::Effect {
                            effect: Effect::Release,
                        } => Some(false),
                        _ => None,
                    })
                    .unwrap_or(false);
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
                    paused,
                    said,
                    latest_call,
                }
            })
            .collect()
    }

    /// Stops taking new runs and waits up to `patience` for the live ones to end. Whatever is still live afterwards is
    /// left to the host's resume on the next boot. Returns how many runs were still live.
    pub async fn drain(&self, patience: Duration) -> usize {
        self.draining.store(true, Ordering::SeqCst);
        let deadline = tokio::time::Instant::now() + patience;
        while self.live_runs() > 0 && tokio::time::Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        self.live_runs()
    }

    /// Delivers an outside event to a live run. An answer is taken once, and only for a call the run asked about.
    pub fn deliver(&self, run: RunId, event: Inbound) -> Result<(), DeliverError> {
        let (sender, shared) = lock(&self.runs)
            .get(&run)
            .and_then(|entry| Some((entry.inbox.clone()?, entry.shared.clone())))
            .ok_or(DeliverError::NotLive)?;
        if let Inbound::OwnerDecision { call, .. } | Inbound::ClientToolResult { call, .. } = &event
            && !shared.feed().waiting.remove(call)
        {
            return Err(DeliverError::NotWaiting);
        }
        sender.try_send(event).map_err(|error| match error {
            mpsc::error::TrySendError::Full(event) => {
                // Not delivered, so the call is still waiting and the client may send it again.
                if let Inbound::OwnerDecision { call, .. }
                | Inbound::ClientToolResult { call, .. } = event
                {
                    shared.feed().waiting.insert(call);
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

    fn register(&self, run: RunId) -> Result<(HubInbox, Arc<Shared>), LaunchError> {
        let (sender, receiver) = mpsc::channel(INBOX_DEPTH);
        if self.draining.load(Ordering::SeqCst) {
            return Err(LaunchError::Draining);
        }
        let mut runs = lock(&self.runs);
        if runs.contains_key(&run) {
            return Err(LaunchError::Duplicate);
        }
        if live_count(&runs) >= self.max_live {
            return Err(LaunchError::Busy);
        }
        let shared = Arc::new(Shared::default());
        runs.insert(
            run,
            Entry {
                inbox: Some(sender),
                shared: shared.clone(),
            },
        );
        let inbox = HubInbox {
            receiver,
            run,
            hub: self.clone(),
        };
        Ok((inbox, shared))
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
        self.spawn(runtime, id, Some(opening), config, on_fault)
    }

    /// Carries on a run from its log, after a restart (plan §62 B3). Its frames begin again here: a watcher that saw the
    /// earlier ones reads the conversation back from the host's record instead.
    pub fn resume<M, S, A, C>(
        &self,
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
        self.spawn(runtime, id, None, config, on_fault)
    }

    fn spawn<M, S, A, C>(
        &self,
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
        let (mut inbox, shared) = self.register(id)?;
        let mut sink = FrameSink {
            shared: shared.clone(),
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

fn live_count(runs: &HashMap<RunId, Entry>) -> usize {
    runs.values().filter(|entry| entry.inbox.is_some()).count()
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
}

impl Drop for HubInbox {
    fn drop(&mut self) {
        self.hub.ended(self.run);
    }
}

/// Turns what a run produces into frames.
struct FrameSink {
    shared: Arc<Shared>,
}

impl ChunkSink for FrameSink {
    fn text(&mut self, chunk: &str) {
        self.shared.push(Frame::Text {
            text: chunk.to_owned(),
        });
    }

    fn progress(&mut self, call: &CallId, note: &str, done: Option<u32>, total: Option<u32>) {
        self.shared.push(Frame::Progress {
            call: call.clone(),
            note: note.to_owned(),
            done,
            total,
        });
    }

    fn partial(&mut self, call: &CallId, content: &serde_json::Value) {
        self.shared.push(Frame::Partial {
            call: call.clone(),
            content: content.clone(),
        });
    }

    fn tool_done(&mut self, call: &CallId, ok: bool, ms: u64) {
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
        self.shared.push(Frame::Heartbeat {
            call: call.clone(),
            note: note.map(str::to_owned),
            done,
            total,
        });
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
