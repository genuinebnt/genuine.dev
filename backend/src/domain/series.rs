//! A document's place in a series, read from its `metadata.series`.
//!
//! The one reader of that metadata shape: the graph, retrieval attribution and
//! the site header all ask this, so they can't disagree about who is in a series.

use serde_json::Value as JsonValue;

/// Which series a document belongs to, and where in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeriesPlacement {
    pub name: String,
    /// 1-based reading position; 0 when the author hasn't numbered it yet.
    pub part: i64,
}

impl SeriesPlacement {
    /// `None` for documents outside any series, including a blank series name.
    pub fn of(metadata: &JsonValue) -> Option<Self> {
        let series = metadata.get("series")?;
        let name = series.get("name")?.as_str()?.trim().to_owned();
        // A part written as a JSON string ("2") is common from form input, so
        // both shapes are accepted rather than silently dropping the membership.
        let part = series
            .get("part")
            .and_then(|p| p.as_i64().or_else(|| p.as_str()?.trim().parse().ok()))
            .unwrap_or(0);
        (!name.is_empty()).then_some(Self { name, part })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_a_numeric_or_string_part() {
        let numeric = SeriesPlacement::of(&json!({ "series": { "name": "db", "part": 2 } }));
        let string = SeriesPlacement::of(&json!({ "series": { "name": "db", "part": " 2 " } }));
        assert_eq!(numeric, string);
        assert_eq!(numeric.map(|s| s.part), Some(2));
    }

    #[test]
    fn a_blank_or_missing_name_is_no_series() {
        assert_eq!(
            SeriesPlacement::of(&json!({ "series": { "name": "  " } })),
            None
        );
        assert_eq!(SeriesPlacement::of(&json!({ "tags": ["db"] })), None);
    }

    #[test]
    fn an_unnumbered_part_is_zero() {
        let placement = SeriesPlacement::of(&json!({ "series": { "name": "db" } }));
        assert_eq!(placement.map(|s| s.part), Some(0));
    }
}
