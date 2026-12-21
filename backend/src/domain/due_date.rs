//! A draft's own deadline, kept in the document's `metadata.due` as `YYYY-MM-DD` (the Calendar's
//! "Draft due" days). Nothing is published on it; it only orders the plan.

use serde_json::Value as JsonValue;
use time::Date;
use time::format_description::well_known::Iso8601;

use super::DomainError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DueDate(Date);

impl DueDate {
    pub const METADATA_KEY: &'static str = "due";

    pub fn parse(text: &str) -> Result<Self, DomainError> {
        Date::parse(text, &Iso8601::DATE)
            .map(Self)
            .map_err(|_| DomainError::Validation("a due date is written YYYY-MM-DD".to_owned()))
    }

    /// The value stored in metadata.
    pub fn to_metadata_value(self) -> JsonValue {
        JsonValue::String(self.0.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_an_iso_date_and_stores_it_back_unchanged() {
        let due = DueDate::parse("2026-12-29").unwrap();
        assert_eq!(
            due.to_metadata_value(),
            JsonValue::String("2026-12-29".into())
        );
    }

    #[test]
    fn rejects_anything_but_a_calendar_date() {
        for text in ["", "29/12/2026", "2026-13-01", "2026-02-30", "next week"] {
            assert!(DueDate::parse(text).is_err(), "{text:?} should be rejected");
        }
    }
}
