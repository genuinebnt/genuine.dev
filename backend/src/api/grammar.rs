//! Grammar/spell-check endpoint (admin-only, local — no `AiProvider` involved).

use axum::Json;
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::grammar::{GrammarIssue, HarperChecker};

#[derive(Deserialize)]
pub struct GrammarCheckReq {
    text: String,
}

/// Checks arbitrary prose for grammar/spelling issues — same request/response
/// shape as `admin::preview` so the frontend client follows the same pattern.
pub async fn check(
    _user: AuthUser,
    Json(req): Json<GrammarCheckReq>,
) -> Result<Json<Vec<GrammarIssue>>, ApiError> {
    Ok(Json(HarperChecker::check(&req.text)))
}
