//! Provider configuration (chat + embeddings) and the corpus reindex the
//! Embeddings panel starts, watches and pauses.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use futures_util::future::join_all;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{KEY, check_ai_rate_limit, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::state::AppState;
use crate::app::ports::{ContentRepository, SiteSettingsRepository};
use crate::domain::{
    AiProviderKind, AiSettings, AiSettingsView, EmbeddingProviderKind, EmbeddingSettings,
    EmbeddingSettingsView, ModelSharing, Thinking,
};
use crate::infra::ai;
use crate::infra::ai::model_check;
use crate::infra::ai::model_list::{self, Account, Offered};
use crate::infra::ai::reindex::{ReindexProgress, ReindexScope, Reindexer};
use crate::infra::embeddings_repo;
use crate::infra::insights;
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
    for provider in AiProviderKind::ALL {
        let key = ai::resolve_key(&settings.api_keys, provider);
        settings.api_keys.set(provider, key);
    }
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct AiSettingsUpdate {
    provider: AiProviderKind,
    model: String,
    #[serde(default)]
    fast_provider: Option<AiProviderKind>,
    #[serde(default)]
    fast_model: Option<String>,
    #[serde(default)]
    sharing: ModelSharing,
    #[serde(default)]
    thinking: Thinking,
    /// Only the keys that change: a provider left out keeps its key, an empty string clears it, a value sets it. A save
    /// that only changes a model never has to resend a real key, so it never has to leave the client again.
    #[serde(default)]
    api_keys: BTreeMap<AiProviderKind, String>,
    #[serde(default)]
    base_url: Option<String>,
}

pub async fn put_settings(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(req): Json<AiSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let pool = state.pool;
    let mut api_keys = load(&pool).await?.api_keys;
    for (provider, key) in req.api_keys {
        api_keys.set(provider, Some(key));
    }

    let settings = AiSettings {
        provider: req.provider,
        model: req.model,
        fast_provider: req.fast_provider,
        fast_model: req.fast_model,
        sharing: req.sharing,
        thinking: req.thinking,
        api_keys,
        base_url: req.base_url,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode AI settings".to_owned()))?;
    let had_gone = !model_check::gone(&pool).await?.is_empty();
    PgSiteSettingsRepository::new(pool).put(KEY, &value).await?;
    if had_gone {
        // The card about a retired model goes as soon as another one is picked, not at the next hourly look.
        state.jobs.wake(insights::JOB_KEY);
    }
    Ok(StatusCode::NO_CONTENT)
}

/// What one provider offers, for the model lists of the form.
#[derive(Serialize)]
pub struct ProviderModels {
    provider: AiProviderKind,
    models: Vec<Offered>,
    /// Why the list could not be had; `models` is empty then.
    problem: Option<String>,
}

/// The models of every provider that has a key, and which of the chosen ones are no longer offered.
#[derive(Serialize)]
pub struct OfferedModels {
    providers: Vec<ProviderModels>,
    main_gone: bool,
    readers_gone: bool,
}

/// Asks every provider the owner has a key for what it offers now, so a new model is there to pick the day it comes out.
pub async fn offered_models(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<OfferedModels>, ApiError> {
    let settings = ai::load_settings(&pool).await?;
    let accounts = AiProviderKind::ALL
        .into_iter()
        // The key of the environment also counts for a compatible server, which is not set up without its address.
        .filter(|provider| {
            *provider != AiProviderKind::OpenAiCompatible
                || settings
                    .base_url
                    .as_deref()
                    .is_some_and(|base| !base.trim().is_empty())
        })
        .filter_map(|provider| {
            Some(Account {
                provider,
                base_url: settings.base_url.clone(),
                key: ai::resolve_key(&settings.api_keys, provider)?,
            })
        });
    let lists = join_all(accounts.map(|account| async move {
        let listed = model_list::listed(&account).await;
        (account, listed)
    }))
    .await;
    let readers = settings.clone().fast_route();
    let (main_gone, readers_gone) =
        tokio::join!(is_gone(&lists, &settings), is_gone(&lists, &readers));
    Ok(Json(OfferedModels {
        main_gone,
        readers_gone,
        providers: lists
            .into_iter()
            .map(|(account, listed)| match listed {
                Ok(models) => ProviderModels {
                    provider: account.provider,
                    models: model_list::for_chat(models),
                    problem: None,
                },
                Err(problem) => ProviderModels {
                    provider: account.provider,
                    models: Vec::new(),
                    problem: Some(problem),
                },
            })
            .collect(),
    }))
}

/// Whether its provider says it no longer has the model of `settings`. A provider that cannot be asked has said nothing.
async fn is_gone(lists: &[(Account, Result<Vec<Offered>, String>)], settings: &AiSettings) -> bool {
    let Some((account, Ok(listed))) = lists
        .iter()
        .find(|(account, _)| account.provider == settings.provider)
    else {
        return false;
    };
    model_list::knows(account, listed, &settings.model).await == Ok(false)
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
