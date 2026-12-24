//! Analytics → AI (docs/redesign/AiUsage.html): the figures, the log, the key's limits and the hold on background work. The
//! owner's only: nothing here has a public side.

use axum::Json;
use axum::extract::{Query, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::macros::format_description;
use time::{Date, OffsetDateTime};

use super::load;
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::{AiProviderKind, KeyLimits};
use crate::infra::ai::embeddings;
use crate::infra::ai::prices::{self, Price, Priced};
use crate::infra::ai_usage::log::{self, Filter, Log, Went};
use crate::infra::ai_usage::report::{self, Asked, Range, Report};
use crate::infra::ai_usage::{StartedBy, background, limits, month_spend};
use crate::infra::insights::owner_clock::KeptClock;

#[derive(Deserialize)]
pub struct ReportQuery {
    range: Option<String>,
    who: Option<String>,
    /// The browser's zone, which days are counted in while Settings names none.
    tz: Option<String>,
}

pub(in crate::api) fn range_of(key: Option<&str>) -> Result<Range, ApiError> {
    key.map_or(Ok(Range::default()), |key| {
        Range::parse(key)
            .ok_or_else(|| ApiError::BadRequest("range is 24h, 7d, 30d or 90d".to_owned()))
    })
}

fn who_of(key: Option<&str>) -> Result<Option<StartedBy>, ApiError> {
    key.filter(|key| !key.is_empty() && *key != "everyone")
        .map(|key| {
            StartedBy::parse(key).ok_or_else(|| {
                ApiError::BadRequest("who is everyone, owner, reader or itself".to_owned())
            })
        })
        .transpose()
}

/// The zone the owner's days are counted in: the saved one, else the one the browser names.
pub(in crate::api) async fn zone_of(
    pool: &PgPool,
    browser: Option<&str>,
) -> Result<String, ApiError> {
    let mut kept = KeptClock::read(pool).await?;
    if let Some(zone) = browser {
        kept.hear_browser(pool, zone).await?;
    }
    Ok(kept.clock().zone_name().to_owned())
}

fn day_of(day: Option<&str>) -> Result<Option<Date>, ApiError> {
    day.map(|day| {
        Date::parse(day, format_description!("[year]-[month]-[day]"))
            .map_err(|_| ApiError::BadRequest("day is written 2026-12-23".to_owned()))
    })
    .transpose()
}

/// `GET /admin/ai/report`
pub async fn report(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ReportQuery>,
) -> Result<Json<Report>, ApiError> {
    let asked = Asked {
        range: range_of(query.range.as_deref())?,
        who: who_of(query.who.as_deref())?,
        zone: zone_of(&pool, query.tz.as_deref()).await?,
    };
    Ok(Json(report::report(&pool, &asked).await?))
}

#[derive(Deserialize)]
pub struct LogQuery {
    range: Option<String>,
    who: Option<String>,
    tz: Option<String>,
    #[serde(default)]
    went: Went,
    /// Keys of what used it, parted by commas.
    #[serde(default)]
    features: String,
    model: Option<String>,
    /// `2026-12-23`, a day in the owner's zone.
    day: Option<String>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    from: Option<OffsetDateTime>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    until: Option<OffsetDateTime>,
    #[serde(default)]
    q: String,
    #[serde(default, with = "time::serde::rfc3339::option")]
    before: Option<OffsetDateTime>,
}

/// `GET /admin/ai/log`
pub async fn log(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<LogQuery>,
) -> Result<Json<Log>, ApiError> {
    let filter = Filter {
        range: range_of(query.range.as_deref())?,
        who: who_of(query.who.as_deref())?,
        zone: zone_of(&pool, query.tz.as_deref()).await?,
        went: query.went,
        groups: query
            .features
            .split(',')
            .filter(|key| !key.is_empty())
            .map(str::to_owned)
            .collect(),
        model: query.model,
        day: day_of(query.day.as_deref())?,
        from: query.from,
        until: query.until,
        words: query.q,
        before: query.before,
    };
    Ok(Json(log::page(&pool, &filter).await?))
}

#[derive(Serialize)]
pub struct MonthSpent {
    month_spend_usd: f64,
}

/// `GET /admin/ai/usage`: what this month has spent, for the notification panel and the line in Settings → AI.
pub async fn month(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<MonthSpent>, ApiError> {
    Ok(Json(MonthSpent {
        month_spend_usd: month_spend(&pool).await?,
    }))
}

/// What the owner typed, beside what holds when a field is left empty.
#[derive(Serialize)]
pub struct LimitsView {
    chat: KeyLimits,
    embeddings: KeyLimits,
    chat_known: KeyLimits,
    embeddings_known: KeyLimits,
    chat_model: String,
    embeddings_model: String,
}

/// `GET /admin/ai/limits`
pub async fn get_limits(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<LimitsView>, ApiError> {
    let settings = load(&pool).await?;
    let embedding = embeddings::load_settings(&pool).await;
    let mut stored = limits::load(&pool).await;
    let (chat, embeddings) = (stored.chat, stored.embeddings);
    stored.chat = KeyLimits::default();
    stored.embeddings = KeyLimits::default();
    Ok(Json(LimitsView {
        chat,
        embeddings,
        chat_known: stored.for_chat(settings.provider, &settings.model),
        embeddings_known: stored.for_embeddings(embedding.provider, &embedding.model),
        chat_model: settings.model,
        embeddings_model: embedding.model,
    }))
}

#[derive(Deserialize)]
pub struct LimitsReq {
    chat: KeyLimits,
    embeddings: KeyLimits,
}

/// `PUT /admin/ai/limits`: the owner's own numbers; an empty one goes back to what is known.
pub async fn put_limits(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(request): Json<LimitsReq>,
) -> Result<StatusCode, ApiError> {
    limits::save(&pool, request.chat, request.embeddings).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /admin/ai/prices`: what each model in use costs.
pub async fn get_prices(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<Priced>>, ApiError> {
    Ok(Json(prices::table(&pool).await?))
}

#[derive(Deserialize)]
pub struct PriceReq {
    provider: AiProviderKind,
    model: String,
    price: Price,
}

/// `PUT /admin/ai/prices`: the owner's price for one model; an empty one goes back to the list price.
pub async fn put_price(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(request): Json<PriceReq>,
) -> Result<StatusCode, ApiError> {
    prices::save(&pool, request.provider, &request.model, request.price).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct HoldReq {
    held: bool,
}

#[derive(Serialize)]
pub struct HoldView {
    #[serde(with = "time::serde::rfc3339::option")]
    until: Option<OffsetDateTime>,
}

/// `PUT /admin/ai/background`: holds the jobs that run by themselves until the key's next day, or lets them go on.
pub async fn put_background(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(request): Json<HoldReq>,
) -> Result<Json<HoldView>, ApiError> {
    Ok(Json(HoldView {
        until: background::hold(&pool, request.held).await?,
    }))
}
