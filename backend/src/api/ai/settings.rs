//! Provider configuration (chat + embeddings) and the corpus-wide reindex
//! endpoint used to backfill embeddings for content that predates RAG.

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
    EmbeddingSettingsView,
};
use crate::infra::ai;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};

#[derive(Serialize)]
pub struct ReindexOut {
    documents: usize,
    failed: usize,
}

/// Re-chunks and re-embeds every document — needed once, for content that
/// existed before RAG shipped (afterwards, `admin::save`'s own hook keeps
/// each document's embeddings current as it's edited). Synchronous, not
/// fire-and-forget: unlike a single save, the caller here is explicitly
/// waiting to know it finished and how many documents failed.
pub async fn reindex(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<ReindexOut>, ApiError> {
    // Re-embeds the whole corpus at real provider cost — a much tighter
    // budget than the per-message endpoints below.
    check_ai_rate_limit(&limiter, &headers, "reindex", 2, Duration::from_secs(3600))?;
    let settings = ai::embeddings::load_settings(&pool).await;
    let docs = PgContentRepository::new(pool.clone()).list_all().await?;
    let failed = ai::pipeline::reembed_all(&pool, &settings, &docs).await;

    // A summary notification, not one per document — the synchronous response
    // already gives the caller the aggregate count; per-document failures stay
    // log-only (see the `tracing::warn!` above) so a bad run doesn't spam the
    // notification panel.
    let summary_body = format!("{} documents, {failed} failed", docs.len());
    let notification_repo = PgNotificationRepository::new(pool.clone());
    if let Err(err) = insert_notification(
        &notification_repo,
        &hub,
        "reindex_complete",
        "Reindex finished",
        &summary_body,
        Some("/admin/settings/ai"),
        None,
    )
    .await
    {
        tracing::warn!(error = %err, "failed to record reindex-complete notification");
    }

    Ok(Json(ReindexOut {
        documents: docs.len(),
        failed,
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
    let slug = crate::domain::Slug::parse(&slug).map_err(|_| ApiError::NotFound)?;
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
    let settings = load(&pool).await?;
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct AiSettingsUpdate {
    provider: AiProviderKind,
    model: String,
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
    let settings = ai::embeddings::load_settings(&pool).await;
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
        None => ai::embeddings::load_settings(&pool).await.api_key,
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
