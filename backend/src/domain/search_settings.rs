//! What reader search covers and how it reads a query (Settings → Search, docs/redesign
//! board 27, M210): which kinds of page are searched, words that mean the same thing, and
//! pages pinned to the top for a query.

use serde::{Deserialize, Serialize};

use super::DomainError;

const MAX_ENTRIES: usize = 50;
const MAX_WORD: usize = 30;
const MAX_QUERY: usize = 60;
const MAX_SLUG: usize = 120;

/// The kinds the owner can leave out. Pages (About-style, legal) are always searched.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SearchScope {
    pub posts: bool,
    pub wiki: bool,
    pub til: bool,
}

impl Default for SearchScope {
    fn default() -> Self {
        Self {
            posts: true,
            wiki: true,
            til: true,
        }
    }
}

/// One word that also finds another: "pg" finds "postgres".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Synonym {
    pub term: String,
    pub means: String,
}

/// A page that comes first when a reader searches exactly this.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pin {
    pub query: String,
    pub slug: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct SearchSettings {
    pub scope: SearchScope,
    pub synonyms: Vec<Synonym>,
    pub pins: Vec<Pin>,
}

fn is_word(text: &str) -> bool {
    !text.is_empty() && text.chars().count() <= MAX_WORD && text.chars().all(char::is_alphanumeric)
}

/// Lowercase, single-spaced: how a typed query and a pinned query are compared.
pub fn normalise_query(text: &str) -> String {
    text.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

impl SearchSettings {
    pub const SETTINGS_KEY: &'static str = "search_settings";

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.synonyms.len() > MAX_ENTRIES || self.pins.len() > MAX_ENTRIES {
            return Err(DomainError::Validation(format!(
                "at most {MAX_ENTRIES} synonyms and {MAX_ENTRIES} pinned results"
            )));
        }
        if let Some(bad) = self
            .synonyms
            .iter()
            .find(|s| !is_word(&s.term) || !is_word(&s.means))
        {
            return Err(DomainError::Validation(format!(
                "“{} = {}”: each side is one word of letters and digits",
                bad.term, bad.means
            )));
        }
        for pin in &self.pins {
            let query = normalise_query(&pin.query);
            let slug_ok = !pin.slug.is_empty()
                && pin.slug.len() <= MAX_SLUG
                && pin
                    .slug
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
            if query.is_empty() || query.chars().count() > MAX_QUERY || !slug_ok {
                return Err(DomainError::Validation(
                    "a pinned result needs a query and the address name of a page".to_owned(),
                ));
            }
        }
        Ok(())
    }

    /// Whether a page of this `kind` is searched.
    pub fn searches(&self, kind: &str) -> bool {
        match kind {
            "post" => self.scope.posts,
            "wiki" => self.scope.wiki,
            "til" => self.scope.til,
            _ => true,
        }
    }

    /// The kinds left out, for a query that filters in SQL.
    pub fn left_out_kinds(&self) -> Vec<&'static str> {
        ["post", "wiki", "til"]
            .into_iter()
            .filter(|kind| !self.searches(kind))
            .collect()
    }

    /// Other words that count as `word`, lowercased.
    pub fn synonyms_of(&self, word: &str) -> Vec<String> {
        let word = word.to_lowercase();
        self.synonyms
            .iter()
            .filter(|s| s.term.to_lowercase() == word)
            .map(|s| s.means.to_lowercase())
            .collect()
    }

    /// Slugs pinned for exactly this query, in the order the owner listed them.
    pub fn pinned_for(&self, typed: &str) -> Vec<&str> {
        let typed = normalise_query(typed);
        self.pins
            .iter()
            .filter(|pin| normalise_query(&pin.query) == typed)
            .map(|pin| pin.slug.as_str())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings() -> SearchSettings {
        SearchSettings {
            synonyms: vec![Synonym {
                term: "pg".into(),
                means: "Postgres".into(),
            }],
            pins: vec![Pin {
                query: "  Getting  Started ".into(),
                slug: "start-here".into(),
            }],
            ..Default::default()
        }
    }

    #[test]
    fn nothing_is_left_out_until_the_owner_says_so() {
        assert!(SearchSettings::default().left_out_kinds().is_empty());
    }

    #[test]
    fn a_kind_switched_off_is_left_out_and_pages_never_are() {
        let off = SearchSettings {
            scope: SearchScope {
                wiki: false,
                ..Default::default()
            },
            ..Default::default()
        };
        assert_eq!(off.left_out_kinds(), vec!["wiki"]);
        assert!(off.searches("page"));
    }

    #[test]
    fn a_synonym_matches_the_typed_word_in_any_case() {
        assert_eq!(settings().synonyms_of("PG"), vec!["postgres"]);
        assert!(settings().synonyms_of("mysql").is_empty());
    }

    #[test]
    fn a_pin_matches_a_query_typed_with_other_spacing_and_case() {
        assert_eq!(settings().pinned_for("getting started"), vec!["start-here"]);
        assert!(settings().pinned_for("getting").is_empty());
    }

    #[test]
    fn a_synonym_of_two_words_is_refused() {
        let bad = SearchSettings {
            synonyms: vec![Synonym {
                term: "pg".into(),
                means: "post gres".into(),
            }],
            ..Default::default()
        };
        assert!(bad.validate().is_err());
    }

    #[test]
    fn a_pin_without_an_address_name_is_refused() {
        let bad = SearchSettings {
            pins: vec![Pin {
                query: "x".into(),
                slug: "Not A Slug".into(),
            }],
            ..Default::default()
        };
        assert!(bad.validate().is_err());
    }
}
