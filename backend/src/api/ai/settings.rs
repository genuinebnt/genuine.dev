//! Provider configuration (chat + embeddings) and the corpus reindex the
//! Embeddings panel starts, watches and pauses.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{KEY, check_ai_rate_limit, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{ContentRepository, SiteSettingsRepository};
use crate::domain::{
    AiProviderKind, AiSettings, AiSettingsView, EmbeddingProviderKind, EmbeddingSettings,
    EmbeddingSettingsView, ModelSharing,
};
use crate::infra::ai;
use crate::infra::ai::reindex::{ReindexProgress, ReindexScope, Reindexer};
use crate::infra::embeddings_repo;
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};

/// Which documents a reindex re-embeds; omitted means everything.
#[derive(Deserialize, Default)]
pub struct ReindexReq {
    #[serde(default)]
    changed_only: bool,
}

/// The Embeddings panel's state: how much is indexed, and the run in progress.
#[derive(Serialize)]
pub struct IndexStatus {
    pages: i64,
    passages: i64,
    reindex: ReindexProgress,
}

/// Starts re-chunking and re-embedding the corpus in the background: everything
/// (after switching provider or model) or only pages edited since they were last
/// embedded. Answers at once with the run's progress; `index_status` follows it.
pub async fn reindex(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    State(reindexer): State<Reindexer>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<ReindexReq>,
) -> Result<Json<ReindexProgress>, ApiError> {
    // Re-embeds the corpus at real provider cost, so a much tighter budget than
    // the per-message endpoints.
    check_ai_rate_limit(&limiter, &headers, "reindex", 6, Duration::from_secs(3600))?;
    let scope = if req.changed_only {
        ReindexScope::ChangedOnly
    } else {
        ReindexScope::Everything
    };
    Ok(Json(reindexer.start(pool, hub, scope).await?))
}

/// Stops a running reindex after the group of pages it's on.
pub async fn pause_reindex(_user: AuthUser, State(reindexer): State<Reindexer>) -> StatusCode {
    reindexer.pause();
    StatusCode::NO_CONTENT
}

pub async fn index_status(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(reindexer): State<Reindexer>,
) -> Result<Json<IndexStatus>, ApiError> {
    let settings = ai::embeddings::load_settings(&pool).await;
    let (pages, passages) = embeddings_repo::index_counts(&pool, &settings.model).await?;
    Ok(Json(IndexStatus {
        pages,
        passages,
        reindex: reindexer.progress(),
    }))
}

/// Re-embeds a single document on demand — the "retry" action on a
/// `reembed_failed` notification, so a transient failure (rate limit, a bad
/// key at the time) doesn't require re-saving the whole document just to
/// trigger another attempt. Synchronous, unlike the save-hook's fire-and-
/// forget version: the caller here is a person watching for the result.
pub async fn reembed_document(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "reembed_document",
        20,
        Duration::from_secs(3600),
    )?;
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let doc = PgContentRepository::new(pool.clone())
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    let settings = ai::embeddings::load_settings(&pool).await;
    ai::pipeline::reembed_document(&pool, &settings, &doc).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<AiSettingsView>, ApiError> {
    let mut settings = ai::load_settings_as_saved(&pool).await?;
    // A key supplied by the environment is the one in use, so the form shows it (masked)
    // instead of claiming there is none.
    settings.api_key = ai::resolve_api_key(&settings);
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct AiSettingsUpdate {
    provider: AiProviderKind,
    model: String,
    #[serde(default)]
    fast_model: Option<String>,
    #[serde(default)]
    sharing: ModelSharing,
    /// `None`/omitted → keep the currently stored key untouched. `Some("")` →
    /// clear it. `Some(key)` → set it. A save that only changes `provider`/`model`
    /// never has to resend the real key, so it never has to leave the client again.
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    base_url: Option<String>,
}

pub async fn put_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AiSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let api_key = match req.api_key {
        Some(key) if !key.trim().is_empty() => Some(key),
        Some(_) => None,
        None => load(&pool).await?.api_key,
    };

    let settings = AiSettings {
        provider: req.provider,
        model: req.model,
        fast_model: req.fast_model,
        sharing: req.sharing,
        api_key,
        base_url: req.base_url,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode AI settings".to_owned()))?;
    PgSiteSettingsRepository::new(pool).put(KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_embedding_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<EmbeddingSettingsView>, ApiError> {
    let settings = ai::embeddings::load_stored_settings(&pool).await;
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct EmbeddingSettingsUpdate {
    provider: EmbeddingProviderKind,
    model: String,
    /// Same "omit to keep, empty to clear, value to set" contract as
    /// `AiSettingsUpdate::api_key`.
    #[serde(default)]
    api_key: Option<String>,
}

pub async fn put_embedding_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<EmbeddingSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let api_key = match req.api_key {
        Some(key) if !key.trim().is_empty() => Some(key),
        Some(_) => None,
        None => ai::embeddings::load_stored_settings(&pool).await.api_key,
    };

    let settings = EmbeddingSettings {
        provider: req.provider,
        model: req.model,
        api_key,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode embedding settings".to_owned()))?;
    PgSiteSettingsRepository::new(pool)
        .put(ai::embeddings::SETTINGS_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
