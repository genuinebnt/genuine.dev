//! A page retired on purpose, read from `metadata.retired`.
//!
//! Distinct from a draft (never public) and from a missing page: the address was
//! real and linked to, so readers get a 410 that says what happened and where to
//! go, instead of a 404 that suggests a typo.

use serde::Serialize;
use serde_json::Value as JsonValue;
use time::Date;
use time::macros::format_description;

/// Where a retired page points readers instead.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RetirementLink {
    pub label: String,
    pub href: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Retirement {
    /// `YYYY-MM-DD`, kept as written so the page shows the date the owner chose.
    pub retired_on: String,
    pub note: Option<String>,
    pub see: Option<RetirementLink>,
}

impl Retirement {
    /// `metadata.retired = { on: "2026-09-28", note?, see?: { label, href } }`.
    /// A retirement without a valid date is ignored: a half-written block must not
    /// take a live page offline.
    pub fn from_metadata(metadata: &JsonValue) -> Option<Self> {
        let block = metadata.get("retired")?;
        let on = block.get("on")?.as_str()?;
        Date::parse(on, format_description!("[year]-[month]-[day]")).ok()?;
        let text = |value: &JsonValue, key: &str| {
            value
                .get(key)
                .and_then(JsonValue::as_str)
                .map(str::trim)
                .filter(|text| !text.is_empty())
                .map(str::to_owned)
        };
        let see = block.get("see").and_then(|see| {
            Some(RetirementLink {
                label: text(see, "label")?,
                // A relative path only: this is shown as a button on our own page.
                href: text(see, "href")
                    .filter(|href| href.starts_with('/') && !href.starts_with("//"))?,
            })
        });
        Some(Self {
            retired_on: on.to_owned(),
            note: text(block, "note"),
            see,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_the_date_note_and_pointer() {
        let metadata = json!({ "retired": {
            "on": "2026-09-28",
            "note": "The app is shut down.",
            "see": { "label": "Read the case study", "href": "/projects/marginal" }
        }});
        let retirement = Retirement::from_metadata(&metadata).expect("retired");
        assert_eq!(retirement.retired_on, "2026-09-28");
        assert_eq!(retirement.note.as_deref(), Some("The app is shut down."));
        assert_eq!(retirement.see.expect("pointer").href, "/projects/marginal");
    }

    #[test]
    fn a_page_without_the_block_is_not_retired() {
        assert_eq!(Retirement::from_metadata(&json!({ "topic": "rust" })), None);
    }

    #[test]
    fn an_invalid_date_does_not_retire_the_page() {
        let metadata = json!({ "retired": { "on": "last september" } });
        assert_eq!(Retirement::from_metadata(&metadata), None);
    }

    #[test]
    fn a_pointer_off_the_site_is_dropped() {
        let metadata = json!({ "retired": {
            "on": "2026-09-28",
            "see": { "label": "Elsewhere", "href": "https://example.com" }
        }});
        let retirement = Retirement::from_metadata(&metadata).expect("retired");
        assert_eq!(retirement.see, None);
    }
}
