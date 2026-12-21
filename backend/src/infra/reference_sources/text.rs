//! Which words of a topic phrase carry meaning, and whether a record talks about them; and a summary clipped to size. The documentation and talk
//! indexes answer any query with their closest pages, so each record must share enough of the topic's own
//! words to be offered at all, before the model is asked which of them fit.

use std::collections::HashSet;

const STOP_WORDS: &[&str] = &[
    "the",
    "and",
    "for",
    "with",
    "from",
    "into",
    "how",
    "why",
    "what",
    "when",
    "your",
    "you",
    "using",
    "use",
    "this",
    "that",
    "are",
    "not",
    "can",
    "our",
    "its",
    "than",
    "then",
    "about",
    "guide",
    "introduction",
    "intro",
];
const MIN_TERM_CHARS: usize = 3;
const SUMMARY_CHARS: usize = 240;

/// A word in the form two spellings of it share: lower case, the plural "s" dropped.
fn stem(word: &str) -> String {
    let word = word.to_lowercase();
    match word.strip_suffix('s') {
        Some(base) if base.chars().count() >= MIN_TERM_CHARS => base.to_owned(),
        _ => word,
    }
}

fn words(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(stem)
}

/// The topic's meaningful words, without repeats, in the order the author wrote them.
pub fn significant_terms(phrase: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    words(phrase)
        .filter(|word| {
            word.chars().count() >= MIN_TERM_CHARS && !STOP_WORDS.contains(&word.as_str())
        })
        .filter(|word| seen.insert(word.clone()))
        .collect()
}

/// Whether `text` uses at least two of the topic's words (or the only one, for a one-word topic).
pub fn shares_enough_terms(terms: &[String], text: &str) -> bool {
    let present: HashSet<String> = words(text).collect();
    let shared = terms.iter().filter(|term| present.contains(*term)).count();
    shared >= terms.len().min(2) && shared > 0
}

/// An index's own summary, folded to one line and cut at a sentence-sized length; `None` when it has none.
pub fn summary_of(text: &str) -> Option<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return None;
    }
    if text.chars().count() <= SUMMARY_CHARS {
        return Some(text);
    }
    let cut: String = text.chars().take(SUMMARY_CHARS - 1).collect();
    Some(format!("{}…", cut.trim_end()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn terms_drop_filler_and_plurals_and_repeats() {
        assert_eq!(
            significant_terms("How to build the Lock-free Queues: lock-free queue in Rust"),
            ["build", "lock", "free", "queue", "rust"]
        );
    }

    #[test]
    fn a_record_needs_two_of_the_topics_words_unless_the_topic_is_one_word() {
        let terms = significant_terms("websocket framing");
        assert!(shares_enough_terms(
            &terms,
            "The WebSocket Protocol: framing rules"
        ));
        assert!(!shares_enough_terms(&terms, "A WebSocket tutorial"));
        let single = significant_terms("tokio");
        assert!(shares_enough_terms(&single, "tokio runtime"));
        assert!(!shares_enough_terms(&single, "async std"));
        assert!(!shares_enough_terms(&[], "anything"));
    }
}
