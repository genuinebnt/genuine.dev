//! Redirect rules: the public list the frontend's gateway answers 301s from, and the owner's
//! manual rules in Settings → Redirects. Renames write their own rules (`api::admin::save`).

use axum::Json;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::domain::{RedirectKind, RedirectRule};
use crate::infra::redirects::{PgRedirectRepository, StoredRedirect};

#[derive(Serialize)]
pub struct PublicRedirect {
    from: String,
    to: String,
}

/// Every rule, as the frontend's gateway needs it: Next can only answer a redirect before a
/// page renders, so it asks for the whole list (a few hundred rows at most) and caches it.
pub async fn list_public(
    State(pool): State<PgPool>,
) -> Result<Json<Vec<PublicRedirect>>, ApiError> {
    let rules = PgRedirectRepository::new(pool).list().await?;
    Ok(Json(
        rules
            .into_iter()
            .map(|stored| PublicRedirect {
                from: stored.rule.from_path,
                to: stored.rule.to_path,
            })
            .collect(),
    ))
}

#[derive(Serialize)]
pub struct RedirectOut {
    from: String,
    to: String,
    kind: &'static str,
    #[serde(with = "time::serde::rfc3339")]
    created_at: time::OffsetDateTime,
}

impl From<StoredRedirect> for RedirectOut {
    fn from(stored: StoredRedirect) -> Self {
        RedirectOut {
            from: stored.rule.from_path,
            to: stored.rule.to_path,
            kind: stored.rule.kind.as_str(),
            created_at: stored.created_at,
        }
    }
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<RedirectOut>>, ApiError> {
    let rules = PgRedirectRepository::new(pool).list().await?;
    Ok(Json(rules.into_iter().map(RedirectOut::from).collect()))
}

#[derive(Deserialize)]
pub struct RedirectIn {
    from: String,
    to: String,
}

/// Adds or replaces the manual rule for `from`.
pub async fn put(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<RedirectIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let rule = RedirectRule::new(&input.from, &input.to, RedirectKind::Manual)?;
    PgRedirectRepository::new(pool)
        .save(&rule, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct RedirectKey {
    from: String,
}

pub async fn delete(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(key): Query<RedirectKey>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if !PgRedirectRepository::new(pool)
        .delete(&key.from, note.as_ref())
        .await?
    {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}
