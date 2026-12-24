//! Where things are in the admin, by name (docs/AGENT-COMPANION.md §4.4): pages, single settings and editor blocks. The list is
//! written by the frontend from what draws those screens, and one of its tests fails when the file here is behind.

use std::sync::LazyLock;

use serde::{Deserialize, Serialize};

use super::admin_ops::words;

/// One place the assistant can point to.
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Place {
    kind: String,
    name: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    about: String,
    at: String,
    /// What people also call it. Only searched.
    #[serde(skip_serializing)]
    words: String,
}

static PLACES: LazyLock<Vec<Place>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("data/places.json"))
        .expect("the embedded list of places is checked by a test")
});

/// What a wanted word is worth when it is in the name, and when it is only in the description or the other words for it.
const IN_NAME: usize = 3;
const BESIDE_IT: usize = 1;

/// The places that match the most of `query`, best first. Nothing for a query without words.
pub fn find(query: &str, limit: usize) -> Vec<&'static Place> {
    let wanted = words(query);
    let mut scored: Vec<(usize, &Place)> = PLACES
        .iter()
        .map(|place| {
            let name = words(&place.name);
            let beside = words(&format!("{} {}", place.about, place.words));
            let score = wanted
                .iter()
                .map(|word| {
                    if has(&name, word) {
                        IN_NAME
                    } else if has(&beside, word) {
                        BESIDE_IT
                    } else {
                        0
                    }
                })
                .sum();
            (score, place)
        })
        .filter(|(score, _)| *score > 0)
        .collect();
    scored.sort_by_key(|(score, _)| std::cmp::Reverse(*score));
    scored
        .into_iter()
        .take(limit)
        .map(|(_, place)| place)
        .collect()
}

/// The most letters an ending adds to a word that still means the same ("drafts", "covers"). More, and "password" would
/// find what must "pass".
const ENDING: usize = 2;

fn has(words: &[String], wanted: &str) -> bool {
    words.iter().any(|word| {
        word.starts_with(wanted)
            || wanted
                .strip_prefix(word.as_str())
                .is_some_and(|ending| ending.len() <= ENDING)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn first(query: &str) -> Option<&'static str> {
        find(query, 1).first().map(|place| place.at.as_str())
    }

    #[test]
    fn a_setting_is_found_by_its_name_and_opens_at_its_row() {
        assert_eq!(first("monthly cap"), Some("/admin/settings/ai#set-ai-cap"));
        assert_eq!(
            first("smart quotes"),
            Some("/admin/settings/writing#set-writing-smart-quotes")
        );
    }

    #[test]
    fn a_section_is_found_by_what_people_call_it() {
        assert_eq!(first("password"), Some("/admin/settings/account"));
        assert!(find("  ", 5).is_empty());
    }
}
