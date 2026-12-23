//! Waiting for a free place among the owner's runs. A start that finds every place taken is refused; the page then listens
//! here, shows where its message stands, and sends it when it is at the front and a run has ended.

use std::convert::Infallible;
use std::time::Duration;

use agent_runtime::capacity::Class;
use agent_runtime::hub::Hub;
use agent_runtime::line::Spot;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{HeaderValue, header};
use axum::response::Response;
use axum::routing::get;
use serde::Serialize;

use super::auth::AuthUser;
use super::{ApiError, AppState};

const LINE: &str = "/admin/agent/line";

/// The most messages that may wait at once: each holds a connection open.
const MOST_WAITING: usize = 8;
/// How often a waiting message looks whether it is its turn.
const LOOK_EVERY: Duration = Duration::from_millis(500);
/// How long the stream stays quiet before a blank line says the server is still there.
const KEEPALIVE_EVERY: Duration = Duration::from_secs(10);

/// The route of the line.
pub fn routes() -> Router<AppState> {
    Router::new().route(LINE, get(wait))
}

/// Where a waiting message stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
struct Standing {
    /// How many messages came before it.
    ahead: usize,
    /// How many requests the assistant is working on.
    working: usize,
    /// It is first and there is room: send it now.
    go: bool,
}

/// Keeps a place in the line for as long as the caller listens, and says each change of it as a line of JSON.
async fn wait(_user: AuthUser, State(hub): State<Hub>) -> Result<Response, ApiError> {
    let Some(spot) = hub.line().join(MOST_WAITING) else {
        return Err(ApiError::AssistantBusy {
            message: format!(
                "{MOST_WAITING} messages are waiting already. Try again when one of them has started."
            ),
            retry_after: LOOK_EVERY * 10,
        });
    };
    let lines = futures_util::stream::unfold((hub, spot, None), |(hub, spot, said)| async move {
        let next = tokio::time::timeout(KEEPALIVE_EVERY, next_standing(&hub, &spot, said));
        let (line, said) = match next.await {
            Ok(standing) => {
                let standing = standing?;
                (line_of(standing), Some(standing))
            }
            Err(_) => (Bytes::from_static(b"\n"), said),
        };
        Some((Ok::<_, Infallible>(line), (hub, spot, said)))
    });
    let mut response = Response::new(Body::from_stream(lines));
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    Ok(response)
}

/// The next standing that differs from the one `said`, or `None` once the server takes no more runs.
async fn next_standing(hub: &Hub, spot: &Spot, said: Option<Standing>) -> Option<Standing> {
    loop {
        if hub.is_draining() {
            return None;
        }
        let ahead = spot.ahead();
        let now = Standing {
            ahead,
            working: hub.working_runs(),
            go: ahead == 0 && hub.no_room(Class::Interactive).is_none(),
        };
        if said != Some(now) {
            return Some(now);
        }
        tokio::time::sleep(LOOK_EVERY).await;
    }
}

fn line_of(standing: Standing) -> Bytes {
    // Two numbers and a flag always serialize.
    let mut line = serde_json::to_vec(&standing).unwrap_or_default();
    line.push(b'\n');
    line.into()
}

#[cfg(test)]
mod tests {
    use agent_runtime::capacity::{Capacity, DecisionLog};

    use super::*;

    #[tokio::test]
    async fn only_the_first_in_line_is_sent_and_only_when_there_is_room() {
        let hub = Hub::with_capacity(Capacity::flat(0), DecisionLog::new());
        let first = hub.line().join(MOST_WAITING).expect("a place");
        let full = next_standing(&hub, &first, None).await.expect("a standing");
        assert!(!full.go, "every place is taken");

        let hub = Hub::with_capacity(Capacity::flat(1), DecisionLog::new());
        let first = hub.line().join(MOST_WAITING).expect("a place");
        let second = hub.line().join(MOST_WAITING).expect("a place");
        let front = next_standing(&hub, &first, None).await.expect("a standing");
        let behind = next_standing(&hub, &second, None)
            .await
            .expect("a standing");
        assert_eq!((front.ahead, front.go), (0, true));
        assert_eq!((behind.ahead, behind.go), (1, false));

        drop(first);
        let moved = next_standing(&hub, &second, Some(behind)).await;
        assert_eq!(moved.map(|standing| standing.go), Some(true));
    }

    #[tokio::test]
    async fn the_line_ends_when_the_server_goes_down() {
        let hub = Hub::with_capacity(Capacity::flat(1), DecisionLog::new());
        let spot = hub.line().join(MOST_WAITING).expect("a place");
        hub.drain(Duration::ZERO).await;
        assert_eq!(next_standing(&hub, &spot, None).await, None);
    }
}
