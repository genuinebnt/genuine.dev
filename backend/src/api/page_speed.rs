//! Analytics → Speed (docs/redesign/SpeedPage.html): the figures and the log for the owner, and the check of what a browser
//! reports about a page it opened.

use axum::Json;
use axum::extract::{Query, State};
use axum::http::HeaderMap;
use serde::Deserialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::ai::{range_of, zone_of};
use crate::api::auth::AuthUser;
use crate::domain::page_speed::{
    PageKind, Part, Parts, Step, are_plausible_steps, may_keep_address,
};
use crate::infra::analytics::{classify_device, visitor_country};
use crate::infra::page_speed::NewVisit;
use crate::infra::page_speed::report::{self, Asked, Log, LogAsked, Narrow, Report, Shown};

// ── What a browser reports ───────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct SpeedReport {
    pub path: String,
    first: bool,
    parts: Parts,
    trips: i16,
    trip_ms: Option<f32>,
    press_ms: Option<f32>,
    frames_kept: Option<f32>,
    shift: Option<f32>,
    steps: Vec<Step>,
}

/// More requests in a row than any page makes.
const MOST_TRIPS: i16 = 50;
const LONGEST_ANSWER_MS: f32 = 60_000.0;

/// A search engine's browser runs the page like a reader's, from its own hall of computers: its times are nobody's.
fn is_a_machine(user_agent: &str) -> bool {
    let user_agent = user_agent.to_ascii_lowercase();
    ["bot", "crawl", "spider", "headless", "lighthouse"]
        .iter()
        .any(|word| user_agent.contains(word))
}

impl SpeedReport {
    /// The visit to keep, or nothing when no person waited, the numbers cannot be real or the page's address is a secret.
    /// They come from a stranger's browser; `path` is already one of this site's.
    pub fn checked(self, path: String, by_owner: bool, headers: &HeaderMap) -> Option<NewVisit> {
        let user_agent = headers
            .get("user-agent")
            .and_then(|value| value.to_str().ok());
        let is_real = !user_agent.is_some_and(is_a_machine)
            && self.parts.are_plausible()
            && are_plausible_steps(&self.steps)
            && (0..=MOST_TRIPS).contains(&self.trips)
            && may_keep_address(&path);
        if !is_real {
            return None;
        }
        let within =
            |value: Option<f32>, most: f32| value.filter(|value| (0.0..=most).contains(value));
        Some(NewVisit {
            path,
            first: self.first,
            by_owner,
            phone: classify_device(user_agent) == "mobile",
            country: visitor_country(headers).map(str::to_owned),
            parts: self.parts,
            trips: self.trips,
            trip_ms: within(self.trip_ms, LONGEST_ANSWER_MS),
            press_ms: within(self.press_ms, LONGEST_ANSWER_MS),
            frames_kept: within(self.frames_kept, 1.0),
            shift: within(self.shift, 100.0),
            steps: self.steps,
        })
    }
}

// ── The page ─────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct SpeedQuery {
    range: Option<String>,
    who: Option<String>,
    device: Option<String>,
    page: Option<String>,
    country: Option<String>,
    /// The browser's zone, which days are counted in while Settings names none.
    tz: Option<String>,
}

/// One of two words, or neither.
fn either(value: Option<&str>, yes: &str, no: &str, name: &str) -> Result<Option<bool>, ApiError> {
    match value {
        None | Some("") => Ok(None),
        Some(word) if word == yes => Ok(Some(true)),
        Some(word) if word == no => Ok(Some(false)),
        Some(_) => Err(ApiError::BadRequest(format!("{name} is {yes} or {no}"))),
    }
}

async fn asked(pool: &PgPool, query: SpeedQuery) -> Result<Asked, ApiError> {
    if let Some(key) = query.page.as_deref()
        && PageKind::by_key(key).is_none()
    {
        return Err(ApiError::BadRequest(
            "page is not one the report names".to_owned(),
        ));
    }
    Ok(Asked {
        range: range_of(query.range.as_deref())?,
        narrow: Narrow {
            by_owner: either(query.who.as_deref(), "owner", "readers", "who")?,
            phone: either(query.device.as_deref(), "phone", "computer", "device")?,
            page: query.page,
            country: query.country,
        },
        zone: zone_of(pool, query.tz.as_deref()).await?,
    })
}

/// `GET /admin/analytics/speed`
pub async fn speed(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<SpeedQuery>,
) -> Result<Json<Report>, ApiError> {
    let asked = asked(&pool, query).await?;
    Ok(Json(report::report(&pool, &asked).await?))
}

#[derive(Deserialize)]
pub struct SpeedLogQuery {
    #[serde(flatten)]
    narrow: SpeedQuery,
    #[serde(default)]
    shown: Shown,
    held_up_by: Option<String>,
    before: Option<String>,
}

/// `GET /admin/analytics/speed/log`
pub async fn speed_log(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<SpeedLogQuery>,
) -> Result<Json<Log>, ApiError> {
    let held_up_by = query
        .held_up_by
        .as_deref()
        .map(|key| {
            Part::parse(key)
                .ok_or_else(|| ApiError::BadRequest("held_up_by is a part of a visit".to_owned()))
        })
        .transpose()?;
    // Text, because a flattened query hands every value over as text.
    let before = query
        .before
        .as_deref()
        .map(|id| {
            id.parse()
                .map_err(|_| ApiError::BadRequest("before is a line's id".to_owned()))
        })
        .transpose()?;
    let asked = LogAsked {
        asked: asked(&pool, query.narrow).await?,
        shown: query.shown,
        held_up_by,
        before,
    };
    Ok(Json(report::log(&pool, &asked).await?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_browser_nobody_sits_at_is_told_from_a_reader() {
        for machine in [
            "Mozilla/5.0 (Linux; Android 6.0.1) Chrome/130 Mobile Safari/537.36 (compatible; Googlebot/2.1)",
            "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/130.0 Safari/537.36",
        ] {
            assert!(is_a_machine(machine), "{machine}");
        }
        assert!(!is_a_machine(
            "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1"
        ));
    }
}
