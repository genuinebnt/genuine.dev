//! Looking up what a draft cites, so the editor can fill a reference's title and authors.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::linkcheck::LinkChecker;
use crate::infra::reference_lookup::{LookupAnswer, LookupItem, ReferenceLookup};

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
    let lookup = ReferenceLookup::new(checker, &crate::config::site_url()).map_err(|error| {
        tracing::error!(%error, "the reference lookup client could not be built");
        ApiError::Internal
    })?;
    Ok(Json(lookup.lookup_all(request.items).await))
}
