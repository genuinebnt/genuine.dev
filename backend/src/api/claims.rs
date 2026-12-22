//! `POST /api/admin/claims/verify` checks one claim of a draft against the pages it cites; `POST /api/admin/claims/compare`
//! checks the draft against the author's other published posts.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::Deserialize;
use sqlx::PgPool;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::claim_check::{ClaimVerdict, verify_claim};
use crate::app::contradiction_check::{Report, compare_with_others};
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai::model::MeteredModel;
use crate::infra::claims_sources::SiteSources;
use crate::infra::cpu;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::linkcheck::LinkChecker;
use crate::infra::ratelimit::RateLimiter;

/// A long post is well under this; more is a sign of a bug, not a post.
const MAX_DRAFT_CHARS: usize = 200_000;
/// Each claim costs up to two page fetches and a model call, so a runaway tab is stopped.
const VERIFIES_PER_MINUTE: usize = 40;

#[derive(Deserialize)]
pub struct VerifyRequest {
    /// The draft's Markdown. The addresses read are the ones this text cites for the claim, never ones the client names.
    document: String,
    /// `Claim::id` from the editor's claim list.
    claim: String,
}

pub async fn verify(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(checker): State<Arc<LinkChecker>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<VerifyRequest>,
) -> Result<Json<ClaimVerdict>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "claims",
        VERIFIES_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("document", &request.document, MAX_DRAFT_CHARS)?;
    let claim = cpu::run(move || {
        render::claims::extract(&request.document)
            .into_iter()
            .find(|claim| claim.id == request.claim)
    })
    .await
    .map_err(AppError::from)?
    .ok_or_else(|| ApiError::BadRequest("that claim is no longer in the draft".to_owned()))?;
    let settings = Arc::new(load(&pool).await?);
    let model = MeteredModel::admitted(&pool, settings, AiFeature::Rewrite, "verify claim").await;
    let sources = SiteSources::new(checker, pool, crate::config::site_url());
    Ok(Json(verify_claim(&claim, &sources, model.as_ref()).await))
}

/// Up to eight model calls each, so a runaway tab is stopped sooner than for single claims.
const COMPARES_PER_MINUTE: usize = 10;

#[derive(Deserialize)]
pub struct CompareRequest {
    /// The draft's Markdown.
    document: String,
    /// The draft's own slug, so it is not compared with its published self. Empty for a draft never saved.
    #[serde(default)]
    slug: String,
}

pub async fn compare(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<CompareRequest>,
) -> Result<Json<Report>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "claims-compare",
        COMPARES_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("document", &request.document, MAX_DRAFT_CHARS)?;
    check_max_len("slug", &request.slug, 200)?;
    let settings = Arc::new(load(&pool).await?);
    let model = MeteredModel::admitted(&pool, settings, AiFeature::Rewrite, "compare claims").await;
    let index = PgDocumentIndexRepository::new(pool);
    let report =
        compare_with_others(&request.document, &request.slug, &index, model.as_ref()).await?;
    Ok(Json(report))
}
