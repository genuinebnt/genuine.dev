//! Live runs: how a run in progress receives answers and Stop from other requests, and shows its progress to the one
//! request that is watching it.
//!
//! A host keeps one [`Hub`]. Launching a run registers it, so a later request (the owner's Stop, a client tool's result)
//! can reach it by id; when the watcher goes away the run is cancelled, because nobody is left to answer it.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use agent_core::{CONTRACT_VERSION, Config, Effect, Frame, Message, RunId};
use agent_ports::{Admission, ChunkSink, Clock, Inbound, Inbox, ModelPort, RunStore};
use tokio::sync::mpsc;

use crate::{DriverError, Runtime};

/// How many outside events may wait for one run. Answers and Stop are rare; a full queue means a client is misbehaving.
const INBOX_DEPTH: usize = 32;

/// Why an outside event could not be delivered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum DeliverError {
    /// No such run is live in this process: it ended, or never started here.
    #[error("that run is not live")]
    NotLive,
    /// The run has too many unread events.
    #[error("the run has too many unread events")]
    Full,
}

type Live = Mutex<HashMap<RunId, mpsc::Sender<Inbound>>>;

fn lock(live: &Live) -> MutexGuard<'_, HashMap<RunId, mpsc::Sender<Inbound>>> {
    // A panicking holder cannot leave the map half-edited (every edit is one insert or remove), so keep going.
    live.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The runs live in this process.
#[derive(Clone, Default)]
pub struct Hub {
    live: Arc<Live>,
}

impl Hub {
    /// An empty hub.
    pub fn new() -> Self {
        Self::default()
    }

    /// How many runs are live.
    pub fn live_runs(&self) -> usize {
        lock(&self.live).len()
    }

    /// Delivers an outside event to a live run.
    pub fn deliver(&self, run: RunId, event: Inbound) -> Result<(), DeliverError> {
        let sender = lock(&self.live)
            .get(&run)
            .cloned()
            .ok_or(DeliverError::NotLive)?;
        sender.try_send(event).map_err(|error| match error {
            mpsc::error::TrySendError::Full(_) => DeliverError::Full,
            mpsc::error::TrySendError::Closed(_) => DeliverError::NotLive,
        })
    }

    fn register(&self, run: RunId) -> Option<HubInbox> {
        let (sender, receiver) = mpsc::channel(INBOX_DEPTH);
        let mut live = lock(&self.live);
        if live.contains_key(&run) {
            return None;
        }
        live.insert(run, sender);
        Some(HubInbox {
            receiver,
            run,
            hub: self.clone(),
        })
    }

    /// Starts `runtime` on `opening` in the background and returns what the watcher reads. `None` if a run with this id is
    /// already live. Dropping the returned [`Watch`] cancels the run. `on_fault` receives a fault of the host or store, so
    /// the host can log it; the watcher only sees a plain sentence.
    pub fn launch<M, S, A, C>(
        &self,
        runtime: Arc<Runtime<M, S, A, C>>,
        id: RunId,
        opening: Vec<Message>,
        config: Config,
        on_fault: impl FnOnce(&DriverError) + Send + 'static,
    ) -> Option<Watch>
    where
        M: ModelPort + 'static,
        S: RunStore + 'static,
        A: Admission + 'static,
        C: Clock + 'static,
    {
        let mut inbox = self.register(id)?;
        let (frames, receiver) = mpsc::unbounded_channel();
        let mut sink = FrameSink {
            frames: frames.clone(),
        };
        let _ = frames.send(Frame::Started {
            run: id,
            contract: CONTRACT_VERSION.to_owned(),
        });
        tokio::spawn(async move {
            let last = match runtime
                .start(id, opening, &config, &mut inbox, &mut sink)
                .await
            {
                Ok(finished) => Frame::Finished { run: finished.run },
                Err(error) => {
                    // The cause may name internals: the owner gets a sentence, the host's hook gets the rest.
                    on_fault(&error);
                    Frame::Failed {
                        message: "The assistant stopped because of a fault on the server."
                            .to_owned(),
                    }
                }
            };
            let _ = frames.send(last);
        });
        Some(Watch {
            frames: receiver,
            guard: CancelOnDrop {
                hub: self.clone(),
                run: id,
            },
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
}

impl Drop for HubInbox {
    fn drop(&mut self) {
        lock(&self.hub.live).remove(&self.run);
    }
}

/// Turns what a run produces into frames.
struct FrameSink {
    frames: mpsc::UnboundedSender<Frame>,
}

impl ChunkSink for FrameSink {
    fn text(&mut self, chunk: &str) {
        let _ = self.frames.send(Frame::Text {
            text: chunk.to_owned(),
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
        ) {
            let _ = self.frames.send(Frame::Effect {
                effect: effect.clone(),
            });
        }
    }
}

/// Cancels the run when dropped: the client that was watching has gone.
struct CancelOnDrop {
    hub: Hub,
    run: RunId,
}

impl Drop for CancelOnDrop {
    fn drop(&mut self) {
        let _ = self.hub.deliver(self.run, Inbound::Cancel);
    }
}

/// What one request reads while it watches a run.
pub struct Watch {
    frames: mpsc::UnboundedReceiver<Frame>,
    guard: CancelOnDrop,
}

impl Watch {
    /// The run being watched.
    pub fn run(&self) -> RunId {
        self.guard.run
    }

    /// The next frame, or `None` after the last one.
    pub async fn next(&mut self) -> Option<Frame> {
        self.frames.recv().await
    }
}

#[cfg(test)]
#[path = "hub_tests.rs"]
mod hub_tests;
