//! Looking up what a draft cites, so the editor can fill a reference's title and authors.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::linkcheck::LinkChecker;
use crate::infra::reference_lookup::{LookupAnswer, LookupItem, ReferenceLookup, Suggestions};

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

#[derive(Deserialize)]
pub struct SuggestRequest {
    query: String,
}

/// `POST /api/admin/references/suggest`: related papers for a topic from arXiv and OpenAlex.
/// Read-only; nothing is added to a post until the owner presses Add.
pub async fn suggest(
    _user: AuthUser,
    State(checker): State<Arc<LinkChecker>>,
    Json(request): Json<SuggestRequest>,
) -> Result<Json<Suggestions>, ApiError> {
    let lookup = lookup_client(checker)?;
    lookup
        .suggest(&request.query)
        .await
        .map(Json)
        .ok_or_else(|| ApiError::BadRequest("describe the topic in 3 to 200 characters".to_owned()))
}

fn lookup_client(checker: Arc<LinkChecker>) -> Result<ReferenceLookup, ApiError> {
    ReferenceLookup::new(checker, &crate::config::site_url()).map_err(|error| {
        tracing::error!(%error, "the reference lookup client could not be built");
        ApiError::Internal
    })
}
