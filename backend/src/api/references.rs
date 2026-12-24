//! Looking up what a draft cites, so the editor can fill a reference's title and authors.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::ai::load;
use crate::api::auth::AuthUser;
use crate::api::site_blob;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiFeature, ReferenceSearchSettings, ReferenceSearchView, SearchProviderKind};
use crate::infra::ai::model::MeteredModel;
use crate::infra::ai::resolve_api_key;
use crate::infra::ai_usage::{self, Call};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::health::{ReferenceHealth, reference_health};
use crate::infra::linkcheck::{LinkChecker, LinkState};
use crate::infra::reference_lookup::{LookupAnswer, LookupItem, ReferenceLookup, search_phrase};
use crate::infra::reference_suggest::{SuggestRequest, SuggestionSet, suggest_references};

/// The editor asks about what one pass of "Find in draft" found; more than this is a sign of a bug, not a long post.
const MAX_ITEMS: usize = 10;
const MAX_VALUE_CHARS: usize = 2000;

#[derive(Deserialize)]
pub struct LookupRequest {
    items: Vec<LookupItem>,
}

/// `POST /api/admin/references/lookup`: title, authors and a clean address for each paper,
/// package or page. Reads other sites, so it is vetted like a link check; it changes nothing.
pub async fn lookup(
    _user: AuthUser,
    State(checker): State<Arc<LinkChecker>>,
    Json(request): Json<LookupRequest>,
) -> Result<Json<Vec<LookupAnswer>>, ApiError> {
    if request.items.len() > MAX_ITEMS {
        return Err(ApiError::BadRequest(format!(
            "ask about at most {MAX_ITEMS} references at a time"
        )));
    }
    if request
        .items
        .iter()
        .any(|item| item.value.chars().count() > MAX_VALUE_CHARS)
    {
        return Err(ApiError::BadRequest(
            "a reference address is too long".to_owned(),
        ));
    }
    let lookup = lookup_client(checker)?;
    Ok(Json(lookup.lookup_all(request.items).await))
}

/// `POST /api/admin/references/suggest`: related works for the post from arXiv, OpenAlex, the IETF's RFCs, MDN,
/// docs.rs, conference talks and (when the owner set one up) a web-search provider, each page
/// opened and its title checked, with the model's line on which passage it supports. Read-only; nothing is
/// added to a post until the owner presses Add. Each search takes one from the day's budget (Settings → AI).
pub async fn suggest(
    _user: AuthUser,
    State(checker): State<Arc<LinkChecker>>,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(request): Json<SuggestRequest>,
) -> Result<Json<SuggestionSet>, ApiError> {
    if search_phrase(&request.query).is_none() {
        return Err(ApiError::BadRequest(
            "describe the topic in 3 to 200 characters".to_owned(),
        ));
    }
    let budget = ai_usage::take_reference_search(&pool).await?;
    let web_search = site_blob::load::<ReferenceSearchSettings>(&settings).await?;
    let lookup = lookup_client(checker)?.with_web_search(&web_search);
    let model = writing_model(&pool).await;
    let (set, _) = suggest_references(
        &lookup,
        model.as_ref().map_err(String::clone),
        request,
        budget,
    )
    .await
    .ok_or(ApiError::Internal)?;
    Ok(Json(set))
}

/// `GET /api/admin/references/search-provider`: which web-search provider is on and the last four characters of its
/// key. The key itself is never sent back.
pub async fn get_search_provider(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<ReferenceSearchView>, ApiError> {
    let stored = site_blob::load::<ReferenceSearchSettings>(&settings).await?;
    Ok(Json((&stored).into()))
}

#[derive(Deserialize)]
pub struct SearchProviderUpdate {
    /// Omitted keeps the provider, so the list of sites can be saved on its own.
    #[serde(default)]
    provider: Option<SearchProviderKind>,
    /// Omitted keeps the stored key, an empty string clears it, anything else replaces it, so choosing a different
    /// provider never needs the real key to leave the server again.
    #[serde(default)]
    api_key: Option<String>,
    /// Omitted keeps the sites the assistant's research leaves alone.
    #[serde(default)]
    skipped_sites: Option<Vec<String>>,
    /// Omitted keeps the only sites it may open; an empty list lifts that limit.
    #[serde(default)]
    allowed_sites: Option<Vec<String>>,
}

/// `PUT /api/admin/references/search-provider`: switches the web-search provider on or off, and sets the sites the
/// assistant's research may and may not open.
pub async fn put_search_provider(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(update): Json<SearchProviderUpdate>,
) -> Result<StatusCode, ApiError> {
    let mut next = site_blob::load::<ReferenceSearchSettings>(&settings).await?;
    if let Some(provider) = update.provider {
        next.provider = provider;
    }
    if let Some(key) = update.api_key {
        next.api_key = Some(key.trim().to_owned()).filter(|key| !key.is_empty());
    }
    if let Some(sites) = update.skipped_sites {
        next = next.with_skipped_sites(&sites)?;
    }
    if let Some(sites) = update.allowed_sites {
        next = next.with_allowed_sites(&sites)?;
    }
    next.validate()?;
    let value = serde_json::to_value(&next).map_err(|_| ApiError::Internal)?;
    settings
        .put(ReferenceSearchSettings::SETTINGS_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The configured model for the "why it fits" lines, or what to tell the author when there is none to use.
async fn writing_model(pool: &PgPool) -> Result<MeteredModel, String> {
    ai_usage::admit(pool, AiFeature::Rewrite)
        .await
        .map_err(|error| format!("{error} There is no line on why each result fits."))?;
    let settings = load(pool)
        .await
        .map_err(|_| "The model settings could not be read.".to_owned())?;
    if resolve_api_key(&settings).is_none() {
        return Err("No model is set up, so there is no line on why each result fits. Add one in Settings → AI.".to_owned());
    }
    let call = Call::owners(pool, AiFeature::Rewrite, "Why each reference fits");
    Ok(MeteredModel::new(settings, call))
}

pub(crate) fn lookup_client(checker: Arc<LinkChecker>) -> Result<ReferenceLookup, ApiError> {
    ReferenceLookup::new(checker, &crate::config::site_url()).map_err(|error| {
        tracing::error!(%error, "the reference lookup client could not be built");
        ApiError::Internal
    })
}

/// A health run covers one post's list, which is capped at fifty.
const MAX_HEALTH_ADDRESSES: usize = 50;

#[derive(Deserialize)]
pub struct HealthRequest {
    urls: Vec<String>,
}

#[derive(Serialize)]
pub struct HealthAnswer {
    url: String,
    state: LinkState,
    status: Option<u16>,
    /// The Wayback Machine's copy of a page that is gone.
    archive: Option<ArchivedCopy>,
}

#[derive(Serialize)]
pub struct ArchivedCopy {
    url: String,
    #[serde(with = "time::serde::rfc3339")]
    taken: time::OffsetDateTime,
}

impl From<ReferenceHealth> for HealthAnswer {
    fn from(health: ReferenceHealth) -> Self {
        Self {
            url: health.url,
            state: health.state,
            status: health.status,
            archive: health.archive.map(|copy| ArchivedCopy {
                url: copy.url,
                taken: copy.taken,
            }),
        }
    }
}

/// `POST /api/admin/references/health`: whether each listed address still answers (the shared 24-hour link
/// cache) and, for those that are gone, the Wayback Machine's copy (asked at most weekly per address). Reads
/// other sites through the hardened fetch; changes no post.
pub async fn health(
    _user: AuthUser,
    State(checker): State<Arc<LinkChecker>>,
    State(pool): State<PgPool>,
    Json(request): Json<HealthRequest>,
) -> Result<Json<Vec<HealthAnswer>>, ApiError> {
    if request.urls.len() > MAX_HEALTH_ADDRESSES {
        return Err(ApiError::BadRequest(format!(
            "check at most {MAX_HEALTH_ADDRESSES} addresses at a time"
        )));
    }
    let mut urls = request.urls;
    urls.sort();
    urls.dedup();
    let answers = reference_health(&pool, &checker, &urls).await?;
    Ok(Json(answers.into_iter().map(HealthAnswer::from).collect()))
}
