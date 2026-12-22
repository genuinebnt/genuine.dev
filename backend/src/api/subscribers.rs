//! Settings → Newsletter: who is on the list and what was sent (`docs/redesign/AdminTools`, section 1). The routes that
//! carry readers' addresses are never offered to the assistant.

use std::fmt::Write;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{StatusCode, header};
use axum::response::IntoResponse;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SubscriberRepository;
use crate::domain::subscription::csv_field;
use crate::infra::subscriber_list::{self, ListFilter, ListedSubscriber, SentLogEntry};
use crate::infra::subscribers::PgSubscriberRepository;

const PAGE: i64 = 50;
const SENT_SHOWN: i64 = 12;

#[derive(Deserialize, Clone, Copy, Default)]
#[serde(rename_all = "snake_case")]
pub enum Standing {
    #[default]
    All,
    Confirmed,
    Waiting,
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    find: String,
    #[serde(default)]
    standing: Standing,
    #[serde(default)]
    offset: i64,
}

#[derive(Serialize)]
pub struct SubscriberOut {
    id: Uuid,
    email: String,
    confirmed: bool,
    gets: String,
    #[serde(with = "time::serde::rfc3339")]
    since: OffsetDateTime,
}

impl From<ListedSubscriber> for SubscriberOut {
    fn from(found: ListedSubscriber) -> Self {
        Self {
            id: found.id,
            email: found.email,
            confirmed: found.confirmed,
            gets: found.gets,
            since: found.since,
        }
    }
}

#[derive(Serialize)]
pub struct ListOut {
    subscribers: Vec<SubscriberOut>,
    /// How many match in all, of which this is one page.
    matching: i64,
    confirmed: i64,
    waiting: i64,
}

/// `GET /api/admin/newsletter/subscribers`
pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<ListOut>, ApiError> {
    let filter = ListFilter {
        find: query.find,
        confirmed: match query.standing {
            Standing::All => None,
            Standing::Confirmed => Some(true),
            Standing::Waiting => Some(false),
        },
    };
    let (found, matching) =
        subscriber_list::list(&pool, &filter, Some(PAGE), query.offset.max(0)).await?;
    let everyone = PgSubscriberRepository::new(pool);
    Ok(Json(ListOut {
        subscribers: found.into_iter().map(SubscriberOut::from).collect(),
        matching,
        confirmed: everyone.count_confirmed().await?,
        waiting: everyone.count_pending().await?,
    }))
}

/// `DELETE /api/admin/newsletter/subscribers/{id}`
pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if subscriber_list::remove(&pool, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// `GET /api/admin/newsletter/subscribers/export`: the whole list as a CSV file.
pub async fn export(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<impl IntoResponse, ApiError> {
    let (everyone, _) = subscriber_list::list(&pool, &ListFilter::default(), None, 0).await?;
    let mut csv = String::from("address,gets,status,since\r\n");
    for one in everyone {
        let status = if one.confirmed {
            "confirmed"
        } else {
            "waiting"
        };
        let _ = write!(
            csv,
            "{},{},{status},{}\r\n",
            csv_field(&one.email),
            csv_field(&one.gets),
            one.since.date()
        );
    }
    let day = OffsetDateTime::now_utc().date();
    Ok((
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"subscribers-{day}.csv\""),
            ),
        ],
        csv,
    ))
}

#[derive(Serialize)]
pub struct SentOut {
    digest: bool,
    title: Option<String>,
    posts: i32,
    sent: i64,
    failed: i64,
    waiting: i64,
    #[serde(with = "time::serde::rfc3339")]
    queued_at: OffsetDateTime,
}

impl From<SentLogEntry> for SentOut {
    fn from(entry: SentLogEntry) -> Self {
        Self {
            digest: entry.digest,
            title: entry.title,
            posts: entry.posts,
            sent: entry.sent,
            failed: entry.failed,
            waiting: entry.waiting,
            queued_at: entry.queued_at,
        }
    }
}

/// `GET /api/admin/newsletter/sent`
pub async fn sent(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<SentOut>>, ApiError> {
    let log = subscriber_list::sent_log(&pool, SENT_SHOWN).await?;
    Ok(Json(log.into_iter().map(SentOut::from).collect()))
}
