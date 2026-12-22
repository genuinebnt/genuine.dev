//! Admin notification feed (JWT-guarded) and WebSocket push.

use axum::Json;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::IntoResponse;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};
use tokio::sync::broadcast;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::{AuthUser, user_id_from_token};
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::NotificationRepository;
use crate::infra::notifications::{
    NotificationEvent, NotificationHub, NotificationPayload, PgNotificationRepository, emit_refresh,
};

#[derive(Serialize)]
pub struct NextScheduledOut {
    slug: String,
    title: String,
    #[serde(with = "time::serde::rfc3339")]
    scheduled_at: OffsetDateTime,
}

#[derive(Serialize)]
pub struct NotificationListOut {
    items: Vec<NotificationPayload>,
    unread: i64,
    next_scheduled: Option<NextScheduledOut>,
}

#[derive(Serialize)]
pub struct NotificationHistoryOut {
    items: Vec<NotificationPayload>,
    /// Whether an older page exists.
    more: bool,
}

#[derive(Deserialize)]
pub struct ListQuery {
    /// How many read notifications to include with the unread ones.
    #[serde(default = "default_limit")]
    limit: i64,
}

#[derive(Deserialize)]
pub struct HistoryQuery {
    before: Option<Uuid>,
}

const HISTORY_PAGE: i64 = 30;

fn default_limit() -> i64 {
    20
}

#[derive(Deserialize)]
pub struct MarkReadReq {
    ids: Vec<String>,
}

#[derive(Deserialize)]
pub struct SnoozeReq {
    ids: Vec<Uuid>,
    /// When they come back; left out, they come back now.
    #[serde(default, with = "time::serde::rfc3339::option")]
    until: Option<OffsetDateTime>,
}

/// The longest a notification may be put off, so none is hidden for good by a wrong date.
const LONGEST_SNOOZE: Duration = Duration::days(30);

#[derive(Deserialize)]
pub struct WsQuery {
    token: String,
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<NotificationListOut>, ApiError> {
    let limit = query.limit.clamp(1, 50);
    let repo = PgNotificationRepository::new(pool);
    repo.settle().await?;
    let (items, unread, next) =
        tokio::try_join!(repo.list(limit), repo.count_unread(), repo.next_scheduled())?;
    Ok(Json(NotificationListOut {
        items: items.into_iter().map(NotificationPayload::from).collect(),
        unread,
        next_scheduled: next.map(|post| NextScheduledOut {
            slug: post.slug,
            title: post.title,
            scheduled_at: post.scheduled_at,
        }),
    }))
}

/// Older read notifications, a page at a time.
pub async fn history(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<HistoryQuery>,
) -> Result<Json<NotificationHistoryOut>, ApiError> {
    let mut items = PgNotificationRepository::new(pool)
        .history(query.before, HISTORY_PAGE + 1)
        .await?;
    let more = items.len() as i64 > HISTORY_PAGE;
    items.truncate(HISTORY_PAGE as usize);
    Ok(Json(NotificationHistoryOut {
        items: items.into_iter().map(NotificationPayload::from).collect(),
        more,
    }))
}

pub async fn mark_read_handler(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(req): Json<Noted<MarkReadReq>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(req.journal, &headers)?;
    let ids: Vec<Uuid> = req
        .body
        .ids
        .iter()
        .filter_map(|id| Uuid::parse_str(id).ok())
        .collect();
    let repo = PgNotificationRepository::new(pool);
    repo.mark_read(&ids, note.as_ref()).await?;
    emit_refresh(&repo, &hub).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Puts the listed notifications back to unread. The assistant's Undo of marking them read calls this; the page has no
/// button for it.
pub async fn mark_unread_handler(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(req): Json<Noted<MarkReadReq>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(req.journal, &headers)?;
    let ids: Vec<Uuid> = req
        .body
        .ids
        .iter()
        .filter_map(|id| Uuid::parse_str(id).ok())
        .collect();
    let repo = PgNotificationRepository::new(pool);
    repo.mark_unread(&ids, note.as_ref()).await?;
    emit_refresh(&repo, &hub).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// "Remind me tomorrow", and its Undo.
pub async fn snooze_handler(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    Json(req): Json<SnoozeReq>,
) -> Result<StatusCode, ApiError> {
    let now = OffsetDateTime::now_utc();
    if req
        .until
        .is_some_and(|until| until <= now || until > now + LONGEST_SNOOZE)
    {
        return Err(ApiError::BadRequest(
            "a reminder must be within the next 30 days".to_owned(),
        ));
    }
    let repo = PgNotificationRepository::new(pool);
    repo.snooze(&req.ids, req.until).await?;
    emit_refresh(&repo, &hub).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mark_all_read_handler(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
) -> Result<StatusCode, ApiError> {
    let repo = PgNotificationRepository::new(pool);
    repo.mark_all_read().await?;
    emit_refresh(&repo, &hub).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn ws(
    ws: WebSocketUpgrade,
    Query(query): Query<WsQuery>,
    State(hub): State<NotificationHub>,
) -> Result<impl IntoResponse, ApiError> {
    if user_id_from_token(&query.token).is_none() {
        return Err(ApiError::Unauthorized);
    }
    let rx = hub.subscribe();
    Ok(ws.on_upgrade(move |socket| handle_ws(socket, rx)))
}

async fn handle_ws(mut socket: WebSocket, mut rx: broadcast::Receiver<NotificationEvent>) {
    loop {
        tokio::select! {
            event = rx.recv() => {
                match event {
                    Ok(event) => {
                        let Ok(json) = serde_json::to_string(&event) else { break };
                        if socket.send(Message::Text(json.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => {
                        let Ok(json) = serde_json::to_string(&NotificationEvent::Resync) else { break };
                        if socket.send(Message::Text(json.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(Message::Ping(payload))) => {
                        if socket.send(Message::Pong(payload)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
        }
    }
}
