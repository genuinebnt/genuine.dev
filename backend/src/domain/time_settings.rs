//! Time and dates (Settings → Time and dates, docs/redesign board 27, M209): the zone every date is
//! shown in, how a day is written, which day a week starts on and the clock. Closed choices, plus a
//! zone name the browser itself checks, so the domain only bounds its shape.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// How a day is written.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DateStyle {
    /// `20 Dec 2026`
    #[default]
    DayMonth,
    /// `2026-12-20`
    Iso,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WeekStart {
    #[default]
    Monday,
    Sunday,
    Saturday,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Clock {
    #[default]
    #[serde(rename = "24h")]
    TwentyFour,
    #[serde(rename = "12h")]
    Twelve,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct TimeSettings {
    /// An IANA zone (`Europe/Berlin`). Empty keeps what each screen did before: public pages in UTC, the
    /// owner's own screens in the browser's zone.
    pub time_zone: String,
    pub date_style: DateStyle,
    pub week_start: WeekStart,
    pub clock: Clock,
}

const MAX_ZONE_LEN: usize = 64;

impl TimeSettings {
    pub const SETTINGS_KEY: &'static str = "time_settings";

    pub fn validate(&self) -> Result<(), DomainError> {
        let zone = self.time_zone.as_str();
        let shaped = zone.len() <= MAX_ZONE_LEN
            && zone
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'/' | b'_' | b'-' | b'+'));
        if !shaped {
            return Err(DomainError::Validation(
                "that is not a time zone name like Europe/Berlin".to_owned(),
            ));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_zone_and_an_iana_name_are_accepted() {
        assert!(TimeSettings::default().validate().is_ok());
        let berlin = TimeSettings {
            time_zone: "Europe/Berlin".to_owned(),
            ..TimeSettings::default()
        };
        assert!(berlin.validate().is_ok());
    }

    #[test]
    fn a_zone_with_odd_characters_or_length_is_refused() {
        for bad in ["Europe/Berlin; drop", "<b>", &"a".repeat(65)] {
            let settings = TimeSettings {
                time_zone: bad.to_owned(),
                ..TimeSettings::default()
            };
            assert!(settings.validate().is_err(), "{bad}");
        }
    }

    #[test]
    fn a_saved_value_keeps_its_wire_names() {
        let settings: TimeSettings =
            serde_json::from_str(r#"{"date_style":"iso","clock":"12h","week_start":"sunday"}"#)
                .unwrap();
        assert_eq!(settings.date_style, DateStyle::Iso);
        assert_eq!(settings.clock, Clock::Twelve);
        assert_eq!(settings.week_start, WeekStart::Sunday);
    }
}
