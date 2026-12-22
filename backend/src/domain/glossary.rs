//! The glossary (Extras board): a term and its one-sentence definition.

use super::DomainError;

pub const MAX_TERM: usize = 60;
pub const MAX_DEFINITION: usize = 400;

/// A glossary entry. The term is one line the way readers will meet it in a post, the
/// definition a short paragraph; both fold their whitespace so a pasted block stays tidy.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GlossaryEntry {
    term: String,
    definition: String,
}

fn folded(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

impl GlossaryEntry {
    pub fn parse(term: &str, definition: &str) -> Result<Self, DomainError> {
        let term = folded(term);
        let definition = folded(definition);
        if term.is_empty() || term.chars().count() > MAX_TERM {
            return Err(DomainError::Validation(format!(
                "a term is 1-{MAX_TERM} characters"
            )));
        }
        if definition.is_empty() || definition.chars().count() > MAX_DEFINITION {
            return Err(DomainError::Validation(format!(
                "a definition is 1-{MAX_DEFINITION} characters"
            )));
        }
        Ok(Self { term, definition })
    }

    pub fn term(&self) -> &str {
        &self.term
    }

    pub fn definition(&self) -> &str {
        &self.definition
    }
}

/// How much of a sentence an excerpt keeps on each side of the term.
const EXCERPT_LEAD: usize = 60;
const EXCERPT_TAIL: usize = 110;

/// A sentence that uses a term, split around the words as the author wrote them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Excerpt {
    pub before: String,
    pub matched: String,
    pub after: String,
}

/// Lowercased one character for one character, so positions in the result are positions in `text`.
pub fn fold_case(text: &str) -> String {
    text.chars()
        .map(|c| c.to_lowercase().next().unwrap_or(c))
        .collect()
}

/// The byte offset in `folded` of the first place `folded_term` stands alone: not inside a longer
/// word. The same rule as the "used in" count, so both agree on which posts use a term.
pub fn find_standalone(folded: &str, folded_term: &str) -> Option<usize> {
    let joins = |c: char| c.is_alphanumeric() || c == '_';
    folded
        .match_indices(folded_term)
        .map(|(at, _)| at)
        .find(|&at| {
            !folded[..at].chars().next_back().is_some_and(joins)
                && !folded[at + folded_term.len()..]
                    .chars()
                    .next()
                    .is_some_and(joins)
        })
}

/// The sentence of `paragraph` that uses `term`, trimmed at word boundaries when it runs long.
pub fn excerpt(paragraph: &str, term: &str) -> Option<Excerpt> {
    let folded = fold_case(paragraph);
    let folded_term = fold_case(term);
    let at = folded[..find_standalone(&folded, &folded_term)?]
        .chars()
        .count();
    let chars: Vec<char> = paragraph.chars().collect();
    let end = at + folded_term.chars().count();
    let ends_sentence = |i: usize| {
        matches!(chars[i], '.' | '?' | '!') && chars.get(i + 1).is_none_or(|c| c.is_whitespace())
    };
    let mut from = (0..at)
        .rev()
        .find(|&i| ends_sentence(i))
        .map_or(0, |i| i + 1);
    let mut to = (end..chars.len())
        .find(|&i| ends_sentence(i))
        .map_or(chars.len(), |i| i + 1);
    let cut_lead = at - from > EXCERPT_LEAD;
    if cut_lead {
        let start = at - EXCERPT_LEAD;
        from = (start..at).find(|&i| chars[i] == ' ').unwrap_or(start);
    }
    let cut_tail = to - end > EXCERPT_TAIL;
    if cut_tail {
        let stop = end + EXCERPT_TAIL;
        to = (end..stop).rev().find(|&i| chars[i] == ' ').unwrap_or(stop);
    }
    let text = |range: std::ops::Range<usize>| chars[range].iter().collect::<String>();
    let before = text(from..at).trim_start().to_owned();
    let after = text(end..to).trim_end().to_owned();
    Some(Excerpt {
        before: if cut_lead {
            format!("…{before}")
        } else {
            before
        },
        matched: text(at..end),
        after: if cut_tail {
            format!("{after}…")
        } else {
            after
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(paragraph: &str, term: &str) -> Option<(String, String, String)> {
        excerpt(paragraph, term).map(|e| (e.before, e.matched, e.after))
    }

    #[test]
    fn excerpt_keeps_only_the_sentence_that_uses_the_term() {
        assert_eq!(
            found("First one. A Lexer cuts text. Last one.", "lexer"),
            Some(("A ".into(), "Lexer".into(), " cuts text.".into()))
        );
    }

    #[test]
    fn a_term_inside_a_longer_word_is_not_a_use() {
        assert_eq!(found("Pinned values and spin locks.", "pin"), None);
        assert!(found("A pin_project macro, then Pin itself.", "pin").is_some());
    }

    #[test]
    fn a_long_sentence_is_cut_at_words_on_both_sides() {
        let paragraph = format!("{}token {}", "word ".repeat(30), "tail ".repeat(40));
        let cut = excerpt(&paragraph, "token").unwrap();
        assert!(cut.before.starts_with("…") && cut.before.ends_with("word "));
        assert!(cut.after.ends_with("tail…"));
    }

    #[test]
    fn terms_with_signs_and_non_ascii_text_match() {
        assert!(found("Écrit en C++, puis en Rust.", "c++").is_some());
    }

    #[test]
    fn folds_whitespace_in_both_fields() {
        let entry = GlossaryEntry::parse("  Memory \n order ", "Which writes\n other threads see.")
            .unwrap();
        assert_eq!(entry.term(), "Memory order");
        assert_eq!(entry.definition(), "Which writes other threads see.");
    }

    #[test]
    fn rejects_an_empty_or_overlong_term_and_definition() {
        assert!(GlossaryEntry::parse(" ", "x").is_err());
        assert!(GlossaryEntry::parse(&"t".repeat(MAX_TERM + 1), "x").is_err());
        assert!(GlossaryEntry::parse("t", "").is_err());
        assert!(GlossaryEntry::parse("t", &"d".repeat(MAX_DEFINITION + 1)).is_err());
        assert!(GlossaryEntry::parse(&"t".repeat(MAX_TERM), &"d".repeat(MAX_DEFINITION)).is_ok());
    }
}
