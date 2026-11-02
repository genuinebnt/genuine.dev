//! Live feed of what readers do right now: the beacon and the newsletter confirm
//! publish into the hub, and each open Analytics tab listens through its WebSocket.

use serde::Serialize;
use tokio::sync::broadcast;

/// A lagging tab skips old events rather than slowing the beacon.
const HUB_CAPACITY: usize = 128;

/// Something a reader just did, with nothing that identifies them.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum LiveEvent {
    View {
        path: String,
        country: Option<String>,
        referrer: Option<String>,
    },
    /// A view closed with a measured depth (percent).
    Read {
        path: String,
        depth: i16,
    },
    Subscribed,
}

/// In-process fan-out of [`LiveEvent`]s.
#[derive(Clone)]
pub struct LiveHub {
    tx: broadcast::Sender<LiveEvent>,
}

impl LiveHub {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(HUB_CAPACITY);
        Self { tx }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<LiveEvent> {
        self.tx.subscribe()
    }

    /// Sending with no listener is the normal case, not an error.
    pub fn emit(&self, event: LiveEvent) {
        let _ = self.tx.send(event);
    }
}

impl Default for LiveHub {
    fn default() -> Self {
        Self::new()
    }
}
