//! Turning what a reader typed into queries, and reading the matches back.
//!
//! Pure functions: the SQL lives in `infra::search`, and these are what make its
//! inputs safe and its outputs presentable.

/// Words past this many are ignored; a search box is not a document.
const MAX_TERMS: usize = 8;

/// A Postgres `to_tsquery` string that matches every typed word as a prefix
/// (`que` finds "queue"), or `None` when nothing searchable was typed.
///
/// Only letters and digits pass through, so the result is valid tsquery syntax
/// whatever the reader typed: no operators, quotes or parentheses get in.
pub fn prefix_tsquery(typed: &str) -> Option<String> {
    prefix_tsquery_with(typed, |_| Vec::new())
}

/// [`prefix_tsquery`] where `alternatives(word)` lists other words that count as `word`
/// (the owner's synonyms): "pg" becomes `(pg:* | postgres:*)`. Alternatives are words of
/// letters and digits, as the settings require, so the query stays valid tsquery syntax.
pub fn prefix_tsquery_with(
    typed: &str,
    alternatives: impl Fn(&str) -> Vec<String>,
) -> Option<String> {
    let terms: Vec<String> = typed
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(MAX_TERMS)
        .map(|word| {
            let word = word.to_lowercase();
            let others: Vec<String> = alternatives(&word)
                .into_iter()
                .filter(|other| !other.is_empty() && other.chars().all(char::is_alphanumeric))
                .map(|other| format!("{other}:*"))
                .collect();
            if others.is_empty() {
                format!("{word}:*")
            } else {
                format!("({word}:* | {})", others.join(" | "))
            }
        })
        .collect();
    (!terms.is_empty()).then(|| terms.join(" & "))
}

/// Fewer letters than this and every title is a near match, so a typo can't be told from a word.
const MIN_FUZZY_CHARS: usize = 4;

/// The typed words as one lowercase phrase for trigram comparison, or `None` when
/// there are too few letters to tell a typo from a different word.
pub fn fuzzy_phrase(typed: &str) -> Option<String> {
    let phrase = typed
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(MAX_TERMS)
        .map(str::to_lowercase)
        .collect::<Vec<_>>()
        .join(" ");
    (phrase.chars().count() >= MIN_FUZZY_CHARS).then_some(phrase)
}

/// What a mistyped address was probably after: its last segment, lowercased, with
/// separators as spaces so it compares with titles and slugs alike. `None` when
/// the path has no segment to go on (`/`).
pub fn guess_from_path(path: &str) -> Option<String> {
    let segment = path
        .split(['?', '#'])
        .next()?
        .rsplit('/')
        .find(|part| !part.is_empty())?;
    let guess = segment
        .trim_end_matches(".html")
        .replace(['-', '_', '+'], " ")
        .to_lowercase();
    let guess = guess.trim();
    (guess.chars().count() >= 3).then(|| guess.to_owned())
}

/// A Postgres `to_tsquery` string that matches pages containing *any* typed
/// word, for questions rather than lookups: "why does a queue need a retry loop"
/// should rank pages about retries and queues, not demand every word. Stopwords
/// are dropped by Postgres itself, so "why" and "a" cost nothing. Same character
/// rule as [`prefix_tsquery`], so the syntax is always ours.
pub fn any_word_tsquery(typed: &str) -> Option<String> {
    let terms: Vec<String> = typed
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(MAX_TERMS * 2)
        .map(str::to_lowercase)
        .collect();
    (!terms.is_empty()).then(|| terms.join(" | "))
}

/// What makes two typed questions the same question for "Others asked": the
/// same words in the same order, ignoring case, punctuation and spacing. "Raft
/// vs Paxos?" and "raft  vs paxos" count together; "paxos vs raft" doesn't,
/// because reordering can change what's being asked. `None` when nothing
/// but punctuation was typed.
pub fn question_key(question: &str) -> Option<String> {
    let words: Vec<String> = question
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect();
    (!words.is_empty()).then(|| words.join(" "))
}

/// A `LIKE` pattern that finds `typed` anywhere, its `%`, `_` and `\` taken literally.
pub fn contains_pattern(typed: &str) -> String {
    let mut pattern = String::with_capacity(typed.len() + 2);
    pattern.push('%');
    for c in typed.chars() {
        if matches!(c, '%' | '_' | '\\') {
            pattern.push('\\');
        }
        pattern.push(c);
    }
    pattern.push('%');
    pattern
}

/// The first line of `code` that contains `needle`, ignoring case: its 1-based
/// number and its text without the indentation.
pub fn first_matching_line<'a>(code: &'a str, needle: &str) -> Option<(usize, &'a str)> {
    let needle = needle.to_lowercase();
    code.lines()
        .enumerate()
        .find(|(_, line)| line.to_lowercase().contains(&needle))
        .map(|(index, line)| (index + 1, line.trim()))
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_synonym_widens_only_the_word_it_belongs_to() {
        let query = super::prefix_tsquery_with("pg index", |word| {
            if word == "pg" {
                vec!["postgres".to_owned()]
            } else {
                Vec::new()
            }
        });
        assert_eq!(query.as_deref(), Some("(pg:* | postgres:*) & index:*"));
    }

    #[test]
    fn a_synonym_that_is_not_a_plain_word_is_ignored_rather_than_reaching_tsquery() {
        let query = super::prefix_tsquery_with("pg", |_| vec!["a' | b".to_owned()]);
        assert_eq!(query.as_deref(), Some("pg:*"));
    }

    use super::*;

    #[test]
    fn guesses_from_the_last_path_segment() {
        assert_eq!(
            guess_from_path("/writing/Lockfree-Queue?utm=1").as_deref(),
            Some("lockfree queue")
        );
    }

    #[test]
    fn has_no_guess_for_the_root_or_a_stub() {
        assert_eq!(guess_from_path("/"), None);
        assert_eq!(guess_from_path("/a"), None);
    }
    use proptest::prelude::*;

    #[test]
    fn every_word_becomes_a_prefix_term() {
        assert_eq!(
            prefix_tsquery("Lock free que").as_deref(),
            Some("lock:* & free:* & que:*")
        );
    }

    #[test]
    fn a_fuzzy_phrase_needs_enough_letters_to_be_a_typo() {
        assert_eq!(
            fuzzy_phrase(" Retrey,  LOP! ").as_deref(),
            Some("retrey lop")
        );
        assert_eq!(fuzzy_phrase("qu"), None);
    }

    #[test]
    fn a_question_matches_any_of_its_words() {
        assert_eq!(
            any_word_tsquery("Why retry-loops?").as_deref(),
            Some("why | retry | loops")
        );
        assert_eq!(any_word_tsquery(" ?! "), None);
    }

    #[test]
    fn nothing_searchable_is_no_query() {
        assert_eq!(prefix_tsquery("  !&|  "), None);
    }

    #[test]
    fn like_wildcards_are_literal() {
        assert_eq!(contains_pattern(r"50%_a\b"), r"%50\%\_a\\b%");
    }

    #[test]
    fn finds_the_first_matching_line_ignoring_case() {
        let code = "struct Queue;\n\n    fn ENQUEUE(&self) {}\nfn enqueue_many() {}";
        assert_eq!(
            first_matching_line(code, "enqueue"),
            Some((3, "fn ENQUEUE(&self) {}"))
        );
        assert_eq!(first_matching_line(code, "dequeue"), None);
    }

    proptest! {
        /// Whatever is typed, the query carries no tsquery syntax but our own.
        #[test]
        fn a_prefix_query_is_always_valid_syntax(typed in any::<String>()) {
            if let Some(query) = prefix_tsquery(&typed) {
                for term in query.split(" & ") {
                    let word = term.strip_suffix(":*").expect("every term is a prefix");
                    prop_assert!(!word.is_empty());
                    prop_assert!(!word.chars().any(|c| "&|!():*'\\<> \t\n".contains(c)), "{term}");
                }
            }
        }

        /// A pattern never contains an unescaped wildcard between its two ends.
        #[test]
        fn a_contains_pattern_escapes_every_wildcard(typed in any::<String>()) {
            let pattern = contains_pattern(&typed);
            let inner: Vec<char> = pattern[1..pattern.len() - 1].chars().collect();
            let mut i = 0;
            while i < inner.len() {
                if inner[i] == '\\' {
                    i += 2;
                    continue;
                }
                prop_assert!(inner[i] != '%' && inner[i] != '_');
                i += 1;
            }
        }
    }

    #[test]
    fn question_key_ignores_case_punctuation_and_spacing() {
        assert_eq!(
            question_key("  Raft vs. PAXOS,   in practice?"),
            question_key("raft vs paxos in practice")
        );
        assert_ne!(question_key("raft vs paxos"), question_key("paxos vs raft"));
        assert_eq!(question_key("?!"), None);
    }
}
