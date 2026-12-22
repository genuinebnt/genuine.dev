//! Which of the terms a model picked from a published page may be suggested for the glossary. The model only proposes;
//! a suggestion needs a sentence of the page, copied word for word, that uses the term, so a definition is never offered
//! for something the page does not say.

use serde::Deserialize;

use super::{GlossaryEntry, find_standalone, fold_case};

/// The most new terms one page may suggest, so a long article does not fill the inbox by itself.
pub const MAX_NEW_PER_PAGE: usize = 5;
/// The most definitions one page may say are out of date.
const MAX_CHANGED_PER_PAGE: usize = 2;

/// A change to the glossary a page gives a reason for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TermSuggestion {
    /// The term and the definition as they would be saved.
    pub entry: GlossaryEntry,
    /// The sentence of the page that uses the term.
    pub quote: String,
    /// The glossary's spelling of the term whose definition this would replace; `None` for a new term.
    pub replaces: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Answer {
    #[serde(default)]
    terms: Vec<Raw>,
    #[serde(default)]
    outdated: Vec<Raw>,
}

#[derive(Debug, Deserialize)]
struct Raw {
    #[serde(default)]
    term: String,
    #[serde(default)]
    definition: String,
    #[serde(default)]
    quote: String,
}

/// What two spellings of one term share: case, spaces, hyphens and a plural ending aside.
pub fn term_key(term: &str) -> String {
    let joined: String = fold_case(term)
        .chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '-' | '_'))
        .collect();
    if joined.chars().count() <= 3 {
        return joined;
    }
    if ["sses", "xes", "ches", "shes"]
        .iter()
        .any(|ending| joined.ends_with(ending))
    {
        return joined[..joined.len() - 2].to_owned();
    }
    match joined.strip_suffix('s') {
        Some(singular) if !singular.ends_with('s') => singular.to_owned(),
        _ => joined,
    }
}

/// A term the glossary or an earlier suggestion already has, under any of the names it goes by: "Write-ahead log
/// (WAL)" is both "write-ahead log" and "WAL".
pub fn keys_of(term: &str) -> Vec<String> {
    match term.split_once('(') {
        Some((name, rest)) => [name, rest.trim_end().trim_end_matches(')')]
            .into_iter()
            .map(term_key)
            .filter(|key| !key.is_empty())
            .collect(),
        None => vec![term_key(term)],
    }
}

/// The page's paragraph that holds `quote`, both with whitespace folded and case aside.
fn holds_quote(paragraphs: &[String], quote: &str) -> bool {
    let folded = fold_case(quote);
    paragraphs
        .iter()
        .any(|paragraph| fold_case(paragraph).contains(&folded))
}

fn uses(text: &str, term: &str) -> bool {
    find_standalone(&fold_case(text), &fold_case(term)).is_some()
}

/// The model's words as a suggestion, when the page bears them out.
fn grounded(raw: &Raw, paragraphs: &[String]) -> Option<(GlossaryEntry, String)> {
    let entry = GlossaryEntry::parse(&raw.term, &raw.definition).ok()?;
    let quote = raw.quote.split_whitespace().collect::<Vec<_>>().join(" ");
    (uses(&quote, entry.term()) && holds_quote(paragraphs, &quote)).then_some((entry, quote))
}

/// What earlier suggestions settle, whatever their answer was, so nothing is asked twice.
#[derive(Debug, Default)]
pub struct Asked {
    /// [`term_key`]s already suggested as new terms.
    pub terms: Vec<String>,
    /// [`term_key`]s with a new definition still waiting for an answer.
    pub changing: Vec<String>,
    /// Sentences a new definition was already suggested from.
    pub quotes: Vec<String>,
}

/// Reads the model's answer (a JSON object, perhaps inside a fence) and keeps what the page bears out. `glossary` is
/// every term with its definition. `None` when the answer holds no JSON object of that shape, so the page is tried again rather than counted as read.
pub fn judge(
    answer: &str,
    paragraphs: &[String],
    glossary: &[(String, String)],
    asked: &Asked,
) -> Option<Vec<TermSuggestion>> {
    let json = answer.get(answer.find('{')?..=answer.rfind('}')?)?;
    let answer: Answer = serde_json::from_str(json).ok()?;

    let defined = |key: &str| {
        glossary
            .iter()
            .find(|(term, _)| keys_of(term).iter().any(|known| known == key))
    };
    let mut taken: Vec<String> = asked.terms.clone();
    let mut found = Vec::new();

    for raw in &answer.terms {
        if found.len() == MAX_NEW_PER_PAGE {
            break;
        }
        let Some((entry, quote)) = grounded(raw, paragraphs) else {
            continue;
        };
        let keys = keys_of(entry.term());
        if keys
            .iter()
            .any(|key| defined(key).is_some() || taken.contains(key))
        {
            continue;
        }
        taken.extend(keys);
        found.push(TermSuggestion {
            entry,
            quote,
            replaces: None,
        });
    }

    let new = found.len();
    for raw in &answer.outdated {
        if found.len() - new == MAX_CHANGED_PER_PAGE {
            break;
        }
        let Some((entry, quote)) = grounded(raw, paragraphs) else {
            continue;
        };
        let key = term_key(entry.term());
        let Some((term, definition)) = defined(&key) else {
            continue;
        };
        if asked.changing.contains(&key)
            || asked.quotes.contains(&quote)
            || entry.definition() == definition
        {
            continue;
        }
        let Ok(entry) = GlossaryEntry::parse(term, entry.definition()) else {
            continue;
        };
        if found.iter().any(|other| other.entry.term() == entry.term()) {
            continue;
        }
        found.push(TermSuggestion {
            entry,
            quote,
            replaces: Some(term.clone()),
        });
    }
    Some(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: [&str; 2] = [
        "A write-ahead log records each change before the page is written.",
        "A checkpoint lets the log be cut: everything before it is already on disk.",
    ];

    fn page() -> Vec<String> {
        PAGE.iter().map(|line| (*line).to_owned()).collect()
    }

    fn one(term: &str, quote: &str) -> String {
        format!(r#"{{"terms":[{{"term":"{term}","definition":"What it is.","quote":"{quote}"}}]}}"#)
    }

    fn terms(found: Option<Vec<TermSuggestion>>) -> Vec<String> {
        found
            .expect("an answer")
            .iter()
            .map(|suggestion| suggestion.entry.term().to_owned())
            .collect()
    }

    #[test]
    fn keeps_a_term_quoted_from_the_page() {
        let answer = format!("```json\n{}\n```", one("checkpoint", PAGE[1]));
        assert_eq!(
            terms(judge(&answer, &page(), &[], &Asked::default())),
            ["checkpoint"]
        );
    }

    #[test]
    fn drops_a_quote_the_page_does_not_hold() {
        let answer = one("checkpoint", "A checkpoint flushes every dirty page.");
        assert!(terms(judge(&answer, &page(), &[], &Asked::default())).is_empty());
    }

    #[test]
    fn drops_a_term_its_quote_does_not_use() {
        let answer = one("fsync", PAGE[1]);
        assert!(terms(judge(&answer, &page(), &[], &Asked::default())).is_empty());
    }

    #[test]
    fn a_term_defined_under_another_spelling_is_not_suggested_again() {
        let glossary = [("Checkpoints".to_owned(), "Old words.".to_owned())];
        let answer = one("checkpoint", PAGE[1]);
        assert!(terms(judge(&answer, &page(), &glossary, &Asked::default())).is_empty());
        let glossary = [("Log record (write ahead log)".to_owned(), "x".to_owned())];
        let answer = one("write-ahead log", PAGE[0]);
        assert!(terms(judge(&answer, &page(), &glossary, &Asked::default())).is_empty());
    }

    #[test]
    fn a_term_already_asked_about_is_left_alone() {
        let answer = one("checkpoint", PAGE[1]);
        let asked = Asked {
            terms: vec![term_key("Check-points")],
            ..Asked::default()
        };
        assert!(terms(judge(&answer, &page(), &[], &asked)).is_empty());
    }

    #[test]
    fn an_outdated_definition_keeps_the_glossarys_spelling() {
        let glossary = [("Checkpoint".to_owned(), "A backup.".to_owned())];
        let answer = format!(
            r#"{{"outdated":[{{"term":"checkpoint","definition":"Where the log may be cut.","quote":"{}"}}]}}"#,
            PAGE[1]
        );
        let found = judge(&answer, &page(), &glossary, &Asked::default()).expect("an answer");
        assert_eq!(found[0].replaces.as_deref(), Some("Checkpoint"));
        assert_eq!(found[0].entry.term(), "Checkpoint");

        let turned_down = Asked {
            quotes: vec![PAGE[1].to_owned()],
            ..Asked::default()
        };
        assert!(terms(judge(&answer, &page(), &glossary, &turned_down)).is_empty());
    }

    #[test]
    fn an_answer_that_is_not_json_is_not_an_empty_answer() {
        assert_eq!(
            judge("I found no terms.", &page(), &[], &Asked::default()),
            None
        );
    }

    #[test]
    fn plural_endings_fold_but_short_terms_and_double_s_do_not() {
        assert_eq!(term_key("Leases"), term_key("lease"));
        assert_eq!(term_key("Mutexes"), term_key("mutex"));
        assert_eq!(term_key("class"), "class");
        assert_eq!(term_key("TLS"), "tls");
    }
}
