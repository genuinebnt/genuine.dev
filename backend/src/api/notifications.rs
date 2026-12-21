//! Admin notification feed (JWT-guarded) and WebSocket push.

use axum::Json;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::IntoResponse;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::broadcast;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::{AuthUser, user_id_from_token};
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::{NotificationRepository, NotificationRow};
use crate::infra::notifications::{
    NotificationEvent, NotificationHub, PgNotificationRepository, emit_refresh,
};

#[derive(Serialize)]
pub struct NotificationOut {
    id: String,
    kind: String,
    title: String,
    body: String,
    href: Option<String>,
    document_slug: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    read_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
}

#[derive(Serialize)]
pub struct NotificationListOut {
    items: Vec<NotificationOut>,
    unread: i64,
    scheduled: i64,
    comments_this_week: i64,
    /// Comments held for approval.
    comments_waiting: i64,
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default = "default_limit")]
    limit: i64,
}

fn default_limit() -> i64 {
    20
}

#[derive(Deserialize)]
pub struct MarkReadReq {
    ids: Vec<String>,
}

#[derive(Deserialize)]
pub struct WsQuery {
    token: String,
}

fn map_row(row: NotificationRow) -> NotificationOut {
    NotificationOut {
        id: row.id.to_string(),
        kind: row.kind,
        title: row.title,
        body: row.body,
        href: row.href,
        document_slug: row.document_slug,
        read_at: row.read_at,
        created_at: row.created_at,
    }
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<NotificationListOut>, ApiError> {
    let limit = query.limit.clamp(1, 50);
    let repo = PgNotificationRepository::new(pool);
    let (items, unread, queue) =
        tokio::try_join!(repo.list(limit), repo.count_unread(), repo.owner_queue())?;
    Ok(Json(NotificationListOut {
        items: items.into_iter().map(map_row).collect(),
        unread,
        scheduled: queue.scheduled,
        comments_this_week: queue.comments_this_week,
        comments_waiting: queue.comments_waiting,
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
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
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
