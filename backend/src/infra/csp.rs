//! Content-Security-Policy violation reports, what the site's own policy (`frontend/lib/contentPolicy.ts`)
//! blocked in readers' browsers (ADR-091).
//!
//! Reports are deduplicated to one row per directive, blocked source and page, with a count.
//! Query strings and full URLs are dropped on the way in: they can carry tokens, and the
//! directive plus the blocked origin is all fixing the policy needs.

use serde::Serialize;
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

const FIELD_MAX_CHARS: usize = 200;
const REPORTS_PER_REQUEST_MAX: usize = 10;

/// One violation, reduced to what fixing the policy needs.
#[derive(Debug, PartialEq, Eq)]
pub struct Violation {
    pub directive: String,
    pub blocked_uri: String,
    pub document_path: String,
}

/// Reads both report formats browsers send: the legacy `{"csp-report": {...}}` object that
/// `report-uri` produces, and the Reporting API's array of `csp-violation` entries.
pub fn parse_reports(body: &[u8]) -> Vec<Violation> {
    let Ok(json) = serde_json::from_slice::<Value>(body) else {
        return Vec::new();
    };
    let entries: Vec<&Value> = match &json {
        Value::Array(items) => items.iter().filter_map(|item| item.get("body")).collect(),
        other => other.get("csp-report").into_iter().collect(),
    };
    entries
        .into_iter()
        .take(REPORTS_PER_REQUEST_MAX)
        .filter_map(violation_from)
        .collect()
}

fn violation_from(report: &Value) -> Option<Violation> {
    let text = |names: &[&str]| {
        names
            .iter()
            .find_map(|name| report.get(name).and_then(Value::as_str))
    };
    let directive = text(&[
        "effectiveDirective",
        "effective-directive",
        "violated-directive",
    ])?;
    Some(Violation {
        directive: truncate(directive.split_whitespace().next()?),
        blocked_uri: truncate(&origin_only(
            text(&["blockedURL", "blocked-uri"]).unwrap_or("unknown"),
        )),
        document_path: truncate(&path_only(
            text(&["documentURL", "document-uri"]).unwrap_or("/"),
        )),
    })
}

/// `https://cdn.example/a.js?x=1` becomes `https://cdn.example`; keywords such as `inline`
/// and `eval` pass through.
fn origin_only(blocked: &str) -> String {
    match blocked.split_once("://") {
        Some((scheme, rest)) => {
            let host = rest.split(['/', '?', '#']).next().unwrap_or_default();
            format!("{scheme}://{host}")
        }
        None => blocked.to_owned(),
    }
}

fn path_only(document: &str) -> String {
    let after_origin = document.split_once("://").map_or(document, |(_, rest)| {
        rest.find('/').map_or("/", |slash| &rest[slash..])
    });
    after_origin
        .split(['?', '#'])
        .next()
        .unwrap_or("/")
        .to_owned()
}

fn truncate(text: &str) -> String {
    text.chars().take(FIELD_MAX_CHARS).collect()
}

pub async fn record(pool: &PgPool, violations: &[Violation]) -> Result<(), AppError> {
    for violation in violations {
        sqlx::query(
            "insert into csp_violations (id, directive, blocked_uri, document_path)
             values ($1, $2, $3, $4)
             on conflict (directive, blocked_uri, document_path)
             do update set count = csp_violations.count + 1, last_seen = now()",
        )
        .bind(Uuid::now_v7())
        .bind(&violation.directive)
        .bind(&violation.blocked_uri)
        .bind(&violation.document_path)
        .execute(pool)
        .await?;
    }
    Ok(())
}

#[derive(Debug, Serialize, FromRow)]
pub struct StoredViolation {
    pub directive: String,
    pub blocked_uri: String,
    pub document_path: String,
    pub count: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub first_seen: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub last_seen: OffsetDateTime,
}

/// Most recently seen first.
pub async fn recent(pool: &PgPool, limit: i64) -> Result<Vec<StoredViolation>, AppError> {
    let rows = sqlx::query_as::<_, StoredViolation>(
        "select directive, blocked_uri, document_path, count, first_seen, last_seen
         from csp_violations
         order by last_seen desc
         limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_legacy_report_uri_format_and_drops_query_strings() {
        let body = br#"{"csp-report":{
            "document-uri":"https://blog.example/posts/a?token=secret",
            "violated-directive":"script-src-elem",
            "effective-directive":"script-src-elem",
            "blocked-uri":"https://evil.example/x.js?y=1"}}"#;
        assert_eq!(
            parse_reports(body),
            vec![Violation {
                directive: "script-src-elem".into(),
                blocked_uri: "https://evil.example".into(),
                document_path: "/posts/a".into(),
            }]
        );
    }

    #[test]
    fn reads_the_reporting_api_format() {
        let body = br#"[{"type":"csp-violation","body":{
            "documentURL":"https://blog.example/",
            "effectiveDirective":"img-src",
            "blockedURL":"inline"}}]"#;
        let violations = parse_reports(body);
        assert_eq!(violations[0].directive, "img-src");
        assert_eq!(violations[0].blocked_uri, "inline");
        assert_eq!(violations[0].document_path, "/");
    }

    #[test]
    fn ignores_bodies_that_are_not_reports() {
        assert!(parse_reports(b"not json").is_empty());
        assert!(parse_reports(br#"{"unrelated":true}"#).is_empty());
    }
}
