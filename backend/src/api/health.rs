//! Where an outbound link stands, asked from the editor. What needs care across the published site is `api::site_health`.

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::linkcheck::{LinkChecker, LinkState};

/// What one editor ask may carry: a long post has a few dozen outbound links at most.
const MAX_LINKS_PER_CHECK: usize = 40;

#[derive(serde::Deserialize)]
pub struct LinkCheckRequest {
    urls: Vec<String>,
}

#[derive(Serialize)]
pub struct LinkCheckAnswer {
    url: String,
    state: LinkState,
    status: Option<u16>,
}

/// `POST /api/admin/links/check`: where each outbound link stands, from the shared 24-hour
/// cache or by asking its server now. Private addresses are refused, never fetched.
pub async fn check_links(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(checker): State<std::sync::Arc<LinkChecker>>,
    Json(request): Json<LinkCheckRequest>,
) -> Result<Json<Vec<LinkCheckAnswer>>, ApiError> {
    if request.urls.len() > MAX_LINKS_PER_CHECK {
        return Err(ApiError::BadRequest(format!(
            "ask about at most {MAX_LINKS_PER_CHECK} links at a time"
        )));
    }
    let mut urls = request.urls;
    urls.sort();
    urls.dedup();
    let answers = crate::infra::health::link_states(&pool, &checker, &urls).await?;
    Ok(Json(
        answers
            .into_iter()
            .map(|(url, state, status)| LinkCheckAnswer { url, state, status })
            .collect(),
    ))
}
