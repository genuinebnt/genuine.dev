//! The Analytics board's live socket: a snapshot of who is reading and the last half
//! hour of views, then each reader event as it happens. The owner's JWT rides the
//! query string because browsers cannot set headers on a WebSocket.

use std::time::Duration;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::response::IntoResponse;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::broadcast;

use crate::api::ApiError;
use crate::api::analytics::{OPEN_FOR, OpenPageOut, PageIndex, reading_now};
use crate::api::auth::user_id_from_token;
use crate::app::ports::AnalyticsRepository;
use crate::infra::analytics_live::{LiveEvent, LiveHub};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedContentRepo;

/// Minutes of history the live sparkline draws.
const SPARK_MINUTES: i64 = 30;
/// Events trigger a fresh snapshot at most this often; with none, one still goes out every `IDLE_SNAPSHOT`.
const SNAPSHOT_DEBOUNCE: Duration = Duration::from_secs(2);
const IDLE_SNAPSHOT: Duration = Duration::from_secs(15);

#[derive(Deserialize)]
pub struct LiveQuery {
    token: String,
}

/// What the socket sends: the current picture, or one thing that just happened.
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Frame {
    Snapshot {
        reading: Vec<OpenPageOut>,
        /// Views per minute, oldest first, the last entry being the current minute.
        per_minute: Vec<i64>,
    },
    View {
        title: String,
        path: String,
        country: Option<String>,
        referrer: Option<String>,
    },
    Read {
        title: String,
        path: String,
        depth: i16,
    },
    Subscribed,
}

pub async fn live(
    ws: WebSocketUpgrade,
    Query(query): Query<LiveQuery>,
    State(hub): State<LiveHub>,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
) -> Result<impl IntoResponse, ApiError> {
    if user_id_from_token(&query.token).is_none() {
        return Err(ApiError::Unauthorized);
    }
    let events = hub.subscribe();
    Ok(ws.on_upgrade(move |socket| serve(socket, events, pool, content_repo)))
}

async fn serve(
    mut socket: WebSocket,
    mut events: broadcast::Receiver<LiveEvent>,
    pool: PgPool,
    content_repo: SharedContentRepo,
) {
    let mut stale = true;
    let mut ticker = tokio::time::interval(SNAPSHOT_DEBOUNCE);
    let mut since_snapshot = IDLE_SNAPSHOT;
    loop {
        tokio::select! {
            event = events.recv() => match event {
                Ok(event) => {
                    stale = true;
                    let Some(frame) = frame_for(event, &content_repo).await else { continue };
                    if send(&mut socket, &frame).await.is_err() { break }
                }
                Err(broadcast::error::RecvError::Lagged(_)) => stale = true,
                Err(broadcast::error::RecvError::Closed) => break,
            },
            _ = ticker.tick() => {
                since_snapshot += SNAPSHOT_DEBOUNCE;
                if !stale && since_snapshot < IDLE_SNAPSHOT { continue }
                match snapshot(&pool, &content_repo).await {
                    Ok(frame) => {
                        if send(&mut socket, &frame).await.is_err() { break }
                        stale = false;
                        since_snapshot = Duration::ZERO;
                    }
                    Err(err) => tracing::warn!(error = ?err, "live analytics snapshot failed"),
                }
            }
            incoming = socket.recv() => match incoming {
                Some(Ok(Message::Close(_))) | None | Some(Err(_)) => break,
                Some(Ok(Message::Ping(payload))) => {
                    if socket.send(Message::Pong(payload)).await.is_err() { break }
                }
                Some(Ok(_)) => {}
            },
        }
    }
}

async fn send(socket: &mut WebSocket, frame: &Frame) -> Result<(), ()> {
    let json = serde_json::to_string(frame).map_err(|_| ())?;
    socket
        .send(Message::Text(json.into()))
        .await
        .map_err(|_| ())
}

async fn frame_for(event: LiveEvent, content_repo: &SharedContentRepo) -> Option<Frame> {
    let index = PageIndex::load(content_repo).await.ok()?;
    Some(match event {
        LiveEvent::View {
            path,
            country,
            referrer,
        } => Frame::View {
            title: index.title(&path),
            path,
            country,
            referrer,
        },
        LiveEvent::Read { path, depth } => Frame::Read {
            title: index.title(&path),
            path,
            depth,
        },
        LiveEvent::Subscribed => Frame::Subscribed,
    })
}

async fn snapshot(pool: &PgPool, content_repo: &SharedContentRepo) -> Result<Frame, ApiError> {
    let repo = PgAnalyticsRepository::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let current_minute = now.replace_second(0).and_then(|t| t.replace_nanosecond(0));
    let current_minute = current_minute.unwrap_or(now);
    let first_minute = current_minute - time::Duration::minutes(SPARK_MINUTES - 1);
    let (open, minutes, index) = tokio::try_join!(
        async { Ok(repo.open_pages(now - OPEN_FOR).await?) },
        async { Ok(repo.views_per_minute(first_minute).await?) },
        PageIndex::load(content_repo),
    )?;
    let mut per_minute = vec![0; SPARK_MINUTES as usize];
    for (minute, views) in minutes {
        let slot = (minute - first_minute).whole_minutes();
        if let Some(cell) = usize::try_from(slot)
            .ok()
            .and_then(|slot| per_minute.get_mut(slot))
        {
            *cell = views;
        }
    }
    Ok(Frame::Snapshot {
        reading: reading_now(&index, open),
        per_minute,
    })
}
