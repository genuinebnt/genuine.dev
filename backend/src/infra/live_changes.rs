//! Passes what the assistant changed on to open admin pages: Postgres announces each change on [`CHANNEL`] (the triggers of
//! migration `announce_assistant_changes`), and each announcement goes out on the admin WebSocket.

use std::time::Duration;

use serde::Deserialize;
use sqlx::postgres::PgListener;

use crate::infra::notifications::{NotificationEvent, NotificationHub};

/// The Postgres channel the triggers announce on.
const CHANNEL: &str = "assistant_changes";
/// The wait before listening again after the connection was lost.
const RETRY: Duration = Duration::from_secs(5);

#[derive(Deserialize)]
struct Announcement {
    tool: String,
    kind: String,
    id: String,
}

/// A connection of its own: a listener holds its connection for good, and the request pool is small.
async fn listen(database_url: &str) -> Result<PgListener, sqlx::Error> {
    let mut listener = PgListener::connect(database_url).await?;
    listener.listen(CHANNEL).await?;
    Ok(listener)
}

/// Forwards announcements to `hub` until the process ends. After a lost connection it listens again and tells every page to
/// read everything, since what was announced in between is gone.
pub fn spawn(database_url: String, hub: NotificationHub) {
    tokio::spawn(async move {
        let mut missed = false;
        loop {
            match listen(&database_url).await {
                Ok(mut listener) => {
                    if missed {
                        hub.emit(NotificationEvent::Resync);
                    }
                    // `Ok(None)` is a dropped connection; the outer loop reconnects so the gap is known.
                    while let Ok(Some(notice)) = listener.try_recv().await {
                        match serde_json::from_str::<Announcement>(notice.payload()) {
                            Ok(Announcement { tool, kind, id }) => {
                                hub.emit(NotificationEvent::Changed { tool, kind, id });
                            }
                            Err(error) => {
                                tracing::warn!(%error, "an announced change could not be read");
                            }
                        }
                    }
                    tracing::warn!(
                        "stopped hearing about the assistant's changes, listening again"
                    );
                }
                Err(error) => {
                    tracing::warn!(%error, "could not listen for the assistant's changes");
                }
            }
            missed = true;
            tokio::time::sleep(RETRY).await;
        }
    });
}
