//! Error tracking without a vendor: the errors the site hits (a 5xx, a panic, a crash the
//! browser reports) grouped by fingerprint, with a count, so one bug shows once.
//!
//! Privacy is enforced here, not trusted to callers: [`scrub`] strips query strings, email
//! addresses and long opaque tokens from anything stored, and nothing about the requester
//! (IP, cookies, user agent) ever reaches this module.

use serde::Serialize;
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;

use crate::error::AppError;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};

/// Distinct fingerprints kept. A flood of unique junk pushes out the quietest old entry
/// instead of growing the table or silencing the next real error.
const MAX_FINGERPRINTS: i64 = 500;
const MESSAGE_LIMIT: usize = 300;
const PLACE_LIMIT: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorSource {
    /// The API answered 5xx.
    Server,
    /// A handler panicked.
    Panic,
    /// The browser reported a crash.
    Browser,
}

impl ErrorSource {
    fn as_str(self) -> &'static str {
        match self {
            ErrorSource::Server => "server",
            ErrorSource::Panic => "panic",
            ErrorSource::Browser => "browser",
        }
    }
}

/// One occurrence, before it is scrubbed and grouped.
pub struct ErrorReport {
    pub source: ErrorSource,
    /// The route template (server) or page path (browser), never a URL with a query.
    pub place: String,
    pub message: String,
    pub sample: Value,
}

#[derive(Debug, Serialize, FromRow)]
pub struct ErrorGroup {
    pub fingerprint: String,
    pub source: String,
    pub place: String,
    pub message: String,
    pub count: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub first_seen: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub last_seen: OffsetDateTime,
    pub sample: Value,
}

/// One page of the groups, the newest-seen first, and how many there are in all.
pub async fn recent(
    pool: &PgPool,
    limit: i64,
    offset: i64,
) -> Result<(Vec<ErrorGroup>, i64), AppError> {
    let groups = sqlx::query_as::<_, ErrorGroup>(
        "select fingerprint, source, place, message, count, first_seen, last_seen, sample \
         from error_events order by last_seen desc, fingerprint limit $1 offset $2",
    )
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;
    let total = sqlx::query_scalar("select count(*) from error_events")
        .fetch_one(pool)
        .await?;
    Ok((groups, total))
}

/// Counts an occurrence, creating its group on first sight and then notifying the owner once.
pub async fn record(
    pool: &PgPool,
    hub: &NotificationHub,
    report: ErrorReport,
) -> Result<(), AppError> {
    let place = truncate(&scrub(&report.place), PLACE_LIMIT);
    let message = truncate(&scrub(&report.message), MESSAGE_LIMIT);
    let key = format!(
        "{}|{place}|{}",
        report.source.as_str(),
        generalise(&message)
    );
    let fingerprint: String =
        sqlx::query_scalar("select encode(sha256(convert_to($1, 'UTF8')), 'hex')")
            .bind(&key)
            .fetch_one(pool)
            .await?;

    let seen_before = sqlx::query(
        "update error_events set count = count + 1, last_seen = now() where fingerprint = $1",
    )
    .bind(&fingerprint)
    .execute(pool)
    .await?
    .rows_affected()
        > 0;
    if seen_before {
        return Ok(());
    }

    make_room(pool).await?;
    let inserted = sqlx::query(
        "insert into error_events (fingerprint, source, place, message, sample) \
         values ($1, $2, $3, $4, $5) on conflict (fingerprint) do nothing",
    )
    .bind(&fingerprint)
    .bind(report.source.as_str())
    .bind(&place)
    .bind(&message)
    .bind(&report.sample)
    .execute(pool)
    .await?
    .rows_affected()
        > 0;
    if inserted {
        insert_notification(
            &PgNotificationRepository::new(pool.clone()),
            hub,
            "error_new",
            "New error on the site",
            &format!("{place}: {message}"),
            Some("/admin/analytics/server#errors"),
            None,
        )
        .await?;
    }
    Ok(())
}

async fn make_room(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query(
        "delete from error_events where fingerprint in ( \
             select fingerprint from error_events order by last_seen desc \
             offset $1 - 1)",
    )
    .bind(MAX_FINGERPRINTS)
    .execute(pool)
    .await?;
    Ok(())
}

/// Removes what must not be stored: query strings and fragments, email addresses, and long
/// opaque tokens (ids, JWTs, hashes). Applied to every message and place before storage.
pub fn scrub(text: &str) -> String {
    text.split_whitespace()
        .map(scrub_word)
        .collect::<Vec<_>>()
        .join(" ")
}

fn scrub_word(word: &str) -> String {
    // A query string only means something on a URL or path; elsewhere "?" is just punctuation.
    let word = if word.contains('/') {
        word.split_once(['?', '#'])
            .map_or(word, |(before, _)| before)
    } else {
        word
    };
    if word.contains('@') && word.contains('.') {
        return "[email]".to_owned();
    }
    let opaque = word.len() >= 24
        && !word.contains('/')
        && word
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_=.+".contains(c))
        && word.chars().any(|c| c.is_ascii_digit());
    if opaque {
        return "[token]".to_owned();
    }
    word.to_owned()
}

/// Makes two occurrences of one bug share a fingerprint: numbers vary per occurrence
/// ("row 12", "row 13") while the bug is the same.
fn generalise(message: &str) -> String {
    let mut out = String::with_capacity(message.len());
    let mut in_number = false;
    for c in message.chars() {
        if c.is_ascii_digit() {
            if !in_number {
                out.push('#');
            }
            in_number = true;
        } else {
            in_number = false;
            out.push(c);
        }
    }
    out
}

fn truncate(text: &str, limit: usize) -> String {
    text.chars().take(limit).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_strings_and_fragments_are_dropped() {
        assert_eq!(
            scrub("failed https://x.test/p?email=a@b.co&t=1#top"),
            "failed https://x.test/p"
        );
    }

    #[test]
    fn email_addresses_are_replaced() {
        assert_eq!(scrub("no row for jane@example.com"), "no row for [email]");
    }

    #[test]
    fn long_opaque_tokens_are_replaced_but_ordinary_words_and_paths_survive() {
        let jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
        assert_eq!(scrub(&format!("bearer {jwt}")), "bearer [token]");
        assert_eq!(
            scrub("/api/admin/documents/consistent-hashing-explained-in-depth"),
            "/api/admin/documents/consistent-hashing-explained-in-depth"
        );
    }

    #[test]
    fn occurrences_differing_only_in_numbers_share_a_fingerprint_key() {
        assert_eq!(generalise("row 12 of 300"), generalise("row 13 of 41"));
        assert_ne!(generalise("row 12"), generalise("column 12"));
    }
}
