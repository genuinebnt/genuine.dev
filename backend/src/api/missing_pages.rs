//! Settings → Redirects → Missing pages: the addresses readers open that nothing answers, with the page each most
//! likely meant. Pointing one somewhere is an ordinary redirect (`api::redirects`).

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::WRITING_PATH;
use crate::error::AppError;
use crate::infra::missing_pages::{live_pages, missing_since, set_ignored, suggestion};

const DAYS: i64 = 30;
/// An address opened once is one stray click.
const MIN_VIEWS: i64 = 2;
const MOST_SHOWN: i64 = 50;

#[derive(Serialize)]
pub struct MissingOut {
    path: String,
    views: i64,
    /// A host, "search", or null when most came without a referrer.
    from: Option<String>,
    /// The address of the live page it most likely meant.
    suggestion: Option<String>,
}

#[derive(Serialize)]
pub struct PageOut {
    path: String,
    title: String,
}

#[derive(Serialize)]
pub struct MissingPagesOut {
    days: i64,
    missing: Vec<MissingOut>,
    /// Every page an address can point to, by title.
    pages: Vec<PageOut>,
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<MissingPagesOut>, ApiError> {
    let since = OffsetDateTime::now_utc() - Duration::days(DAYS);
    let missing = missing_since(&pool, since, MIN_VIEWS, MOST_SHOWN).await?;
    let pages = live_pages(&pool).await?;
    Ok(Json(MissingPagesOut {
        days: DAYS,
        missing: missing
            .iter()
            .map(|page| MissingOut {
                path: page.path.clone(),
                views: page.views,
                from: page.mostly_from().map(str::to_owned),
                suggestion: suggestion(page, &pages).map(str::to_owned),
            })
            .collect(),
        pages: pages
            .into_iter()
            .map(|page| PageOut {
                path: page.path,
                title: page.title,
            })
            .collect(),
    }))
}

#[derive(Deserialize)]
pub struct IgnoreIn {
    path: String,
    ignored: bool,
}

/// Hides an address nobody needs a redirect for, or shows it again.
pub async fn ignore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(input): Json<IgnoreIn>,
) -> Result<StatusCode, ApiError> {
    if !input.path.starts_with(&format!("{WRITING_PATH}/")) {
        return Err(
            AppError::Validation("that is not an address under /writing".to_owned()).into(),
        );
    }
    set_ignored(&pool, &input.path, input.ignored).await?;
    Ok(StatusCode::NO_CONTENT)
}
