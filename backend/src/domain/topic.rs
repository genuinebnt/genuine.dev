//! Owner-configurable topic accent colours.
//!
//! Topics ship with curated defaults (see `lib/topic.ts` on the frontend); this lets the
//! owner override a default's colour or define an entirely new topic, without a rebuild.
//! Validated because the colour is interpolated into a `<style>` block and a `data-topic`
//! attribute.

use serde::{Deserialize, Serialize};

use crate::error::AppError;

fn valid_hex(value: &str) -> bool {
    value
        .strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()))
}

/// A topic key: lowercase, hyphenated — matches how `deriveTopic` normalises a post's
/// topic/tag on the frontend.
fn valid_topic_key(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 40
        && value.starts_with(|c: char| c.is_ascii_lowercase())
        && value
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct TopicColor {
    pub key: String,
    pub color: String,
}

impl TopicColor {
    pub fn validate(&self) -> Result<(), AppError> {
        if !valid_topic_key(&self.key) {
            return Err(AppError::Validation(format!(
                "invalid topic key: {}",
                self.key
            )));
        }
        if !valid_hex(&self.color) {
            return Err(AppError::Validation(
                "topic colour must be a #rrggbb value".to_owned(),
            ));
        }
        Ok(())
    }
}

/// Validate a whole topic-colour list and reject duplicate keys.
pub fn validate_topic_colors(colors: &[TopicColor]) -> Result<(), AppError> {
    let mut seen = std::collections::HashSet::new();
    for color in colors {
        color.validate()?;
        if !seen.insert(color.key.as_str()) {
            return Err(AppError::Validation(format!(
                "duplicate topic key: {}",
                color.key
            )));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn topic(key: &str) -> TopicColor {
        TopicColor {
            key: key.to_owned(),
            color: "#f0703c".to_owned(),
        }
    }

    #[test]
    fn accepts_a_lowercase_hyphenated_key_with_a_hex_colour() {
        assert!(topic("web-security").validate().is_ok());
    }

    #[test]
    fn rejects_an_uppercase_key_or_a_non_hex_colour() {
        assert!(topic("Rust").validate().is_err(), "must be lowercase");
        let mut bad = topic("rust");
        bad.color = "orange".to_owned();
        assert!(bad.validate().is_err(), "colour must be hex");
    }

    #[test]
    fn rejects_duplicate_keys_in_a_list() {
        assert!(validate_topic_colors(&[topic("rust"), topic("compilers")]).is_ok());
        assert!(validate_topic_colors(&[topic("rust"), topic("rust")]).is_err());
    }
}
