//! The topic record: what a post is about, how the site names and colours it,
//! and which animated cover its cards draw.
//!
//! Validated because the colour is interpolated into a `<style>` block and a
//! `data-topic` attribute, and the cover into a class name.
//!
//! A topic's colour is a slot of the active theme ([`TopicTone`]) so it follows every
//! theme, as on the boards; a hex override is the exception, not the rule.

use serde::{Deserialize, Serialize};

use super::{DomainError, Slug};
use crate::domain::color::valid_hex;

/// The five cover motifs the cards can draw (`cov-*` in `_reading-kit.scss`).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TopicCover {
    Rust,
    Dist,
    Sec,
    Db,
    Sys,
}

impl TopicCover {
    pub fn as_str(&self) -> &'static str {
        match self {
            TopicCover::Rust => "rust",
            TopicCover::Dist => "dist",
            TopicCover::Sec => "sec",
            TopicCover::Db => "db",
            TopicCover::Sys => "sys",
        }
    }

    pub fn parse(value: &str) -> Result<Self, DomainError> {
        match value {
            "rust" => Ok(TopicCover::Rust),
            "dist" => Ok(TopicCover::Dist),
            "sec" => Ok(TopicCover::Sec),
            "db" => Ok(TopicCover::Db),
            "sys" => Ok(TopicCover::Sys),
            other => Err(DomainError::Validation(format!("unknown cover: {other}"))),
        }
    }
}

/// The theme colour slot a topic takes (`--acc`, `--fnc`, `--vio`, `--grn`, `--warn`, `--bad`).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TopicTone {
    Acc,
    Fnc,
    Vio,
    Grn,
    Warn,
    Bad,
}

impl TopicTone {
    pub fn as_str(&self) -> &'static str {
        match self {
            TopicTone::Acc => "acc",
            TopicTone::Fnc => "fnc",
            TopicTone::Vio => "vio",
            TopicTone::Grn => "grn",
            TopicTone::Warn => "warn",
            TopicTone::Bad => "bad",
        }
    }

    pub fn parse(value: &str) -> Result<Self, DomainError> {
        match value {
            "acc" => Ok(TopicTone::Acc),
            "fnc" => Ok(TopicTone::Fnc),
            "vio" => Ok(TopicTone::Vio),
            "grn" => Ok(TopicTone::Grn),
            "warn" => Ok(TopicTone::Warn),
            "bad" => Ok(TopicTone::Bad),
            other => Err(DomainError::Validation(format!("unknown tone: {other}"))),
        }
    }
}

/// A topic key: lowercase, hyphenated, the form a post's `metadata.topic` takes.
fn valid_topic_key(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 40
        && value.starts_with(|c: char| c.is_ascii_lowercase())
        && value
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Topic {
    pub key: String,
    pub label: String,
    pub tone: TopicTone,
    /// A fixed `#rrggbb` that replaces the tone; `None` means the theme slot.
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub description: String,
    pub cover: TopicCover,
    /// Post slugs the topic page lists under "Start here", in reading order.
    #[serde(default)]
    pub start_here: Vec<String>,
}

/// How many posts a topic's "Start here" path holds.
const START_HERE_MAX: usize = 3;

impl Topic {
    pub fn validate(&self) -> Result<(), DomainError> {
        if !valid_topic_key(&self.key) {
            return Err(DomainError::Validation(format!(
                "invalid topic key: {}",
                self.key
            )));
        }
        let label = self.label.trim();
        if label.is_empty() || label.chars().count() > 40 {
            return Err(DomainError::Validation(format!(
                "topic {} needs a label of 1 to 40 characters",
                self.key
            )));
        }
        if self.color.as_deref().is_some_and(|color| !valid_hex(color)) {
            return Err(DomainError::Validation(
                "topic colour must be a #rrggbb value".to_owned(),
            ));
        }
        if self.start_here.len() > START_HERE_MAX {
            return Err(DomainError::Validation(format!(
                "topic {} can start with at most {START_HERE_MAX} posts",
                self.key
            )));
        }
        let mut picked = std::collections::HashSet::new();
        for slug in &self.start_here {
            if Slug::parse(slug).is_err() || !picked.insert(slug.as_str()) {
                return Err(DomainError::Validation(format!(
                    "topic {} has an invalid or repeated start-here post: {slug}",
                    self.key
                )));
            }
        }
        if self.description.chars().count() > 280 {
            return Err(DomainError::Validation(format!(
                "topic {} description is over 280 characters",
                self.key
            )));
        }
        Ok(())
    }
}

/// Validate a whole topic list and reject duplicate keys.
pub fn validate_topics(topics: &[Topic]) -> Result<(), DomainError> {
    let mut seen = std::collections::HashSet::new();
    for topic in topics {
        topic.validate()?;
        if !seen.insert(topic.key.as_str()) {
            return Err(DomainError::Validation(format!(
                "duplicate topic key: {}",
                topic.key
            )));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn topic(key: &str) -> Topic {
        Topic {
            key: key.to_owned(),
            label: "Rust".to_owned(),
            tone: TopicTone::Acc,
            color: None,
            description: String::new(),
            start_here: Vec::new(),
            cover: TopicCover::Rust,
        }
    }

    #[test]
    fn accepts_a_lowercase_hyphenated_key_with_a_label_and_a_theme_slot() {
        assert!(topic("web-security").validate().is_ok());
    }

    #[test]
    fn accepts_a_hex_override_of_the_theme_slot() {
        let mut custom = topic("systems");
        custom.color = Some("#6f6a12".to_owned());
        assert!(custom.validate().is_ok());
    }

    #[test]
    fn rejects_an_uppercase_key_a_blank_label_or_a_non_hex_colour() {
        assert!(topic("Rust").validate().is_err(), "key must be lowercase");
        let mut blank = topic("rust");
        blank.label = "  ".to_owned();
        assert!(blank.validate().is_err(), "label is required");
        let mut bad = topic("rust");
        bad.color = Some("orange".to_owned());
        assert!(bad.validate().is_err(), "colour must be hex");
    }

    #[test]
    fn rejects_duplicate_keys_in_a_list() {
        assert!(validate_topics(&[topic("rust"), topic("compilers")]).is_ok());
        assert!(validate_topics(&[topic("rust"), topic("rust")]).is_err());
    }

    #[test]
    fn start_here_takes_up_to_three_distinct_post_slugs() {
        let mut rust = topic("rust");
        rust.start_here = vec![
            "ownership".to_owned(),
            "send-sync".to_owned(),
            "lock-free-queue".to_owned(),
        ];
        assert!(rust.validate().is_ok());
        rust.start_here.push("pin".to_owned());
        assert!(rust.validate().is_err());
    }

    #[test]
    fn start_here_rejects_a_repeated_or_malformed_slug() {
        let mut rust = topic("rust");
        rust.start_here = vec!["pin".to_owned(), "pin".to_owned()];
        assert!(rust.validate().is_err());
        rust.start_here = vec!["Not A Slug".to_owned()];
        assert!(rust.validate().is_err());
    }

    #[test]
    fn tones_round_trip_through_their_names() {
        for tone in ["acc", "fnc", "vio", "grn", "warn", "bad"] {
            assert_eq!(TopicTone::parse(tone).unwrap().as_str(), tone);
        }
        assert!(TopicTone::parse("teal").is_err());
    }

    #[test]
    fn covers_round_trip_through_their_names() {
        for cover in ["rust", "dist", "sec", "db", "sys"] {
            assert_eq!(TopicCover::parse(cover).unwrap().as_str(), cover);
        }
        assert!(TopicCover::parse("lava").is_err());
    }
}
