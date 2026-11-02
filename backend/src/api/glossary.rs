//! The glossary: a public A–Z list for the page and the hovercards, and the owner's CRUD.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::GlossaryEntry;
use crate::infra::glossary::{PgGlossary, StoredTerm};

#[derive(Serialize)]
pub struct TermOut {
    id: Uuid,
    term: String,
    definition: String,
    used_in: i64,
}

impl From<StoredTerm> for TermOut {
    fn from(stored: StoredTerm) -> Self {
        Self {
            id: stored.id,
            term: stored.term,
            definition: stored.definition,
            used_in: stored.used_in,
        }
    }
}

#[derive(Deserialize)]
pub struct TermIn {
    term: String,
    definition: String,
}

/// Every term A to Z, with how many published posts use it.
pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<TermOut>>, ApiError> {
    let terms = PgGlossary::new(pool).list().await?;
    Ok(Json(terms.into_iter().map(TermOut::from).collect()))
}

pub async fn add(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<TermIn>,
) -> Result<(StatusCode, Json<Uuid>), ApiError> {
    let entry = GlossaryEntry::parse(&req.term, &req.definition)?;
    let id = PgGlossary::new(pool).add(&entry).await?;
    Ok((StatusCode::CREATED, Json(id)))
}

pub async fn update(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(req): Json<TermIn>,
) -> Result<StatusCode, ApiError> {
    let entry = GlossaryEntry::parse(&req.term, &req.definition)?;
    if PgGlossary::new(pool).update(id, &entry).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if PgGlossary::new(pool).remove(id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
