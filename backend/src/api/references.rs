//! Looking up what a draft cites, so the editor can fill a reference's title and authors.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::ai::load;
use crate::api::auth::AuthUser;
use crate::domain::AiFeature;
use crate::infra::ai::{ConfiguredModel, resolve_api_key};
use crate::infra::ai_usage::{self, CallKind};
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

/// `POST /api/admin/references/suggest`: related papers for the post from arXiv and OpenAlex, each page
/// opened and its title checked, with the model's line on which passage it supports. Read-only; nothing is
/// added to a post until the owner presses Add. Each search takes one from the day's budget (Settings → AI).
pub async fn suggest(
    _user: AuthUser,
    State(checker): State<Arc<LinkChecker>>,
    State(pool): State<PgPool>,
    Json(request): Json<SuggestRequest>,
) -> Result<Json<SuggestionSet>, ApiError> {
    let query = search_phrase(&request.query).ok_or_else(|| {
        ApiError::BadRequest("describe the topic in 3 to 200 characters".to_owned())
    })?;
    let budget = ai_usage::take_reference_search(&pool, &format!("references · {query}")).await?;
    let lookup = lookup_client(checker)?;
    let model = writing_model(&pool).await;
    let (set, usage) = suggest_references(
        &lookup,
        model.as_ref().map_err(String::clone),
        request,
        budget,
    )
    .await
    .ok_or(ApiError::Internal)?;
    if set.model_line {
        ai_usage::record(
            &pool,
            CallKind::Feature(AiFeature::Rewrite),
            "References · why each fits",
            &usage,
        )
        .await;
    }
    Ok(Json(set))
}

/// The configured model for the "why it fits" lines, or what to tell the author when there is none to use.
async fn writing_model(pool: &PgPool) -> Result<ConfiguredModel, String> {
    ai_usage::admit(pool, AiFeature::Rewrite)
        .await
        .map_err(|error| format!("{error} There is no line on why each result fits."))?;
    let settings = load(pool)
        .await
        .map_err(|_| "The model settings could not be read.".to_owned())?;
    if resolve_api_key(&settings).is_none() {
        return Err("No model is set up, so there is no line on why each result fits. Add one in Settings → AI.".to_owned());
    }
    Ok(ConfiguredModel(settings))
}

fn lookup_client(checker: Arc<LinkChecker>) -> Result<ReferenceLookup, ApiError> {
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
