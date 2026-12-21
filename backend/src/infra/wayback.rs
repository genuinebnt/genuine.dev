//! The Wayback Machine's copy of a page that has gone (AGENT-PLAN §65.1, R4): the Availability API asked
//! through the hardened fetch, its answer read defensively, and the answers kept so a dead address is
//! asked about once a week rather than on every health run.

use serde::Deserialize;
use sqlx::PgPool;
use time::{Date, Month, OffsetDateTime, PrimitiveDateTime, Time};

use crate::error::AppError;
use crate::infra::linkcheck::LinkChecker;

const AVAILABILITY_API: &str = "https://archive.org/wayback/available";
/// A dead address is asked about again after this long, the cadence of the weekly link check.
pub const ASK_AGAIN_AFTER: time::Duration = time::Duration::days(7);
/// Copies served from this host only: the answer names an address the reader will be sent to.
const ARCHIVE_HOST: &str = "web.archive.org";

/// A saved copy of a page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Snapshot {
    pub url: String,
    pub taken: OffsetDateTime,
}

/// The Availability API address that asks about `url`.
pub fn availability_request(url: &str) -> Option<String> {
    let mut request = url::Url::parse(AVAILABILITY_API).ok()?;
    request.query_pairs_mut().append_pair("url", url);
    Some(request.into())
}

/// The closest working copy in an Availability API answer, or `None` when there is none, the copy was
/// itself an error page, or the answer names an address that is not the Wayback Machine's.
pub fn snapshot_from_response(body: &str) -> Option<Snapshot> {
    #[derive(Deserialize)]
    struct Response {
        archived_snapshots: Snapshots,
    }
    #[derive(Deserialize)]
    struct Snapshots {
        closest: Option<Closest>,
    }
    #[derive(Deserialize)]
    struct Closest {
        available: bool,
        url: String,
        timestamp: String,
        status: Option<String>,
    }
    let closest = serde_json::from_str::<Response>(body)
        .ok()?
        .archived_snapshots
        .closest?;
    if !closest.available || closest.status.as_deref().is_some_and(|code| code != "200") {
        return None;
    }
    let mut url = url::Url::parse(&closest.url).ok()?;
    if url.host_str() != Some(ARCHIVE_HOST) {
        return None;
    }
    url.set_scheme("https").ok()?;
    Some(Snapshot {
        url: url.into(),
        taken: taken_at(&closest.timestamp)?,
    })
}

/// A Wayback timestamp, `YYYYMMDDhhmmss` in UTC.
fn taken_at(stamp: &str) -> Option<OffsetDateTime> {
    if stamp.len() != 14 || !stamp.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let part = |range: std::ops::Range<usize>| stamp[range].parse::<u32>().ok();
    let month = Month::try_from(u8::try_from(part(4..6)?).ok()?).ok()?;
    let date = Date::from_calendar_date(
        i32::try_from(part(0..4)?).ok()?,
        month,
        u8::try_from(part(6..8)?).ok()?,
    )
    .ok()?;
    let time = Time::from_hms(
        u8::try_from(part(8..10)?).ok()?,
        u8::try_from(part(10..12)?).ok()?,
        u8::try_from(part(12..14)?).ok()?,
    )
    .ok()?;
    Some(PrimitiveDateTime::new(date, time).assume_utc())
}

/// Asks the Wayback Machine about `url`. `Ok(None)` is a clear "no copy"; an error means the question
/// could not be put or answered, which must not be remembered as "no copy".
pub async fn ask(checker: &LinkChecker, url: &str) -> Result<Option<Snapshot>, AppError> {
    let request = availability_request(url)
        .ok_or_else(|| AppError::Config("could not build the Wayback request".into()))?;
    let page = checker.fetch_json(&request).await.map_err(|outcome| {
        AppError::Config(format!(
            "the Wayback Machine was not reached: {}",
            outcome.label()
        ))
    })?;
    if page.status != 200 {
        return Err(AppError::Config(format!(
            "the Wayback Machine answered {}",
            page.status
        )));
    }
    Ok(snapshot_from_response(&page.body))
}

/// A remembered answer: the copy found, or none.
#[derive(Debug, Clone, sqlx::FromRow)]
struct StoredArchive {
    url: String,
    archived_url: Option<String>,
    archived_at: Option<OffsetDateTime>,
    checked_at: OffsetDateTime,
}

/// The Wayback copy of each address, asking only about those not asked about within [`ASK_AGAIN_AFTER`].
/// An address that could not be asked about is left out of the answer and tried again next time.
pub async fn snapshots_for(
    pool: &PgPool,
    checker: &LinkChecker,
    urls: &[String],
) -> Result<Vec<(String, Option<Snapshot>)>, AppError> {
    let cutoff = OffsetDateTime::now_utc() - ASK_AGAIN_AFTER;
    let mut stored = stored_answers(pool, urls).await?;
    for url in urls {
        let fresh = stored
            .iter()
            .any(|row| &row.url == url && row.checked_at >= cutoff);
        if fresh {
            continue;
        }
        match ask(checker, url).await {
            Ok(snapshot) => {
                remember(pool, url, snapshot.as_ref()).await?;
                stored.retain(|row| &row.url != url);
                stored.push(StoredArchive {
                    url: url.clone(),
                    archived_url: snapshot.as_ref().map(|found| found.url.clone()),
                    archived_at: snapshot.map(|found| found.taken),
                    checked_at: OffsetDateTime::now_utc(),
                });
            }
            Err(err) => tracing::debug!(url, "wayback lookup failed: {err}"),
        }
    }
    Ok(stored
        .into_iter()
        .map(|row| {
            let snapshot = match (row.archived_url, row.archived_at) {
                (Some(url), Some(taken)) => Some(Snapshot { url, taken }),
                _ => None,
            };
            (row.url, snapshot)
        })
        .collect())
}

async fn stored_answers(pool: &PgPool, urls: &[String]) -> Result<Vec<StoredArchive>, AppError> {
    Ok(sqlx::query_as::<_, StoredArchive>(
        "select url, archived_url, archived_at, checked_at from reference_archives where url = any($1)",
    )
    .bind(urls)
    .fetch_all(pool)
    .await?)
}

async fn remember(pool: &PgPool, url: &str, snapshot: Option<&Snapshot>) -> Result<(), AppError> {
    sqlx::query(
        "insert into reference_archives (url, archived_url, archived_at, checked_at) \
         values ($1, $2, $3, now()) \
         on conflict (url) do update set archived_url = excluded.archived_url, \
           archived_at = excluded.archived_at, checked_at = excluded.checked_at",
    )
    .bind(url)
    .bind(snapshot.map(|found| found.url.as_str()))
    .bind(snapshot.map(|found| found.taken))
    .execute(pool)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const FOUND: &str = r#"{"url":"https://aturon.github.io/blog/","archived_snapshots":{"closest":{"status":"200","available":true,"url":"http://web.archive.org/web/20230514093011/https://aturon.github.io/blog/","timestamp":"20230514093011"}}}"#;

    #[test]
    fn a_copy_is_read_with_its_date_and_an_https_address() {
        let snapshot = snapshot_from_response(FOUND).expect("a copy");
        assert_eq!(
            snapshot.url,
            "https://web.archive.org/web/20230514093011/https://aturon.github.io/blog/"
        );
        assert_eq!(snapshot.taken.year(), 2023);
        assert_eq!(snapshot.taken.month(), Month::May);
        assert_eq!(snapshot.taken.day(), 14);
    }

    #[test]
    fn no_copy_is_an_empty_snapshot_list() {
        let body = r#"{"url":"example.com/old-post","archived_snapshots":{}}"#;
        assert_eq!(snapshot_from_response(body), None);
    }

    #[test]
    fn a_copy_that_was_itself_an_error_page_is_not_offered() {
        let body = FOUND.replace(r#""status":"200""#, r#""status":"404""#);
        assert_eq!(snapshot_from_response(&body), None);
    }

    #[test]
    fn a_copy_on_another_host_is_not_trusted() {
        let body = FOUND.replace("web.archive.org", "evil.example");
        assert_eq!(snapshot_from_response(&body), None);
    }

    #[test]
    fn an_answer_that_is_not_the_api_shape_or_has_a_bad_date_is_no_copy() {
        assert_eq!(snapshot_from_response("<html>rate limited</html>"), None);
        let body = FOUND.replace("20230514093011", "20231399999999");
        assert_eq!(snapshot_from_response(&body), None);
    }

    #[test]
    fn the_address_asked_about_is_encoded_into_the_query() {
        let request = availability_request("https://a.dev/p?x=1&y=2").expect("a request");
        assert_eq!(
            request,
            "https://archive.org/wayback/available?url=https%3A%2F%2Fa.dev%2Fp%3Fx%3D1%26y%3D2"
        );
    }
}
