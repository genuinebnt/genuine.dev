//! Page widths every visitor gets (Settings → Appearance → Layout, docs/redesign
//! `SettingsMore`). Inlined into the boot script as CSS custom properties, so each
//! width is bounded on construction.

use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Allowed range for each width, in CSS pixels.
pub const READING_COLUMN: RangeInclusive<u16> = 560..=960;
pub const INDEX_PAGES: RangeInclusive<u16> = 960..=1600;
pub const LEFT_RAIL: RangeInclusive<u16> = 240..=440;
pub const RIGHT_RAIL: RangeInclusive<u16> = 240..=400;

/// Which side rails a post page shows around its text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PostRails {
    Both,
    ContentsOnly,
    /// Only the series and related rail on the right.
    Right,
    None,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SiteLayout {
    pub reading_column: u16,
    /// `None` lets index pages run the full width of the window.
    pub index_pages: Option<u16>,
    pub left_rail: u16,
    pub right_rail: u16,
    pub post_rails: PostRails,
}

impl Default for SiteLayout {
    /// The widths the boards are drawn at.
    fn default() -> Self {
        Self {
            reading_column: 720,
            index_pages: None,
            left_rail: 360,
            right_rail: 320,
            post_rails: PostRails::Both,
        }
    }
}

impl SiteLayout {
    pub fn validate(&self) -> Result<(), DomainError> {
        let checks = [
            ("reading column", Some(self.reading_column), READING_COLUMN),
            ("index pages", self.index_pages, INDEX_PAGES),
            ("left rail", Some(self.left_rail), LEFT_RAIL),
            ("right rail", Some(self.right_rail), RIGHT_RAIL),
        ];
        for (name, width, range) in checks {
            if let Some(width) = width
                && !range.contains(&width)
            {
                return Err(DomainError::Validation(format!(
                    "the {name} must be {}–{} px",
                    range.start(),
                    range.end()
                )));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_board_widths_are_valid() {
        assert!(SiteLayout::default().validate().is_ok());
    }

    #[test]
    fn right_only_post_rails_round_trip_as_kebab_case() {
        let layout = SiteLayout {
            post_rails: PostRails::Right,
            ..SiteLayout::default()
        };
        let json = serde_json::to_value(&layout).unwrap();
        assert_eq!(json["post_rails"], "right");
        assert_eq!(serde_json::from_value::<SiteLayout>(json).unwrap(), layout);
    }

    #[test]
    fn rejects_a_reading_column_wider_than_the_range() {
        let layout = SiteLayout {
            reading_column: 1200,
            ..SiteLayout::default()
        };
        assert!(layout.validate().is_err());
    }

    #[test]
    fn rejects_a_capped_index_width_below_the_range() {
        let layout = SiteLayout {
            index_pages: Some(400),
            ..SiteLayout::default()
        };
        assert!(layout.validate().is_err());
    }

    #[test]
    fn full_width_index_pages_need_no_bound() {
        let layout = SiteLayout {
            index_pages: None,
            ..SiteLayout::default()
        };
        assert!(layout.validate().is_ok());
    }
}
