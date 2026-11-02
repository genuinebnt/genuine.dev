//! Local grammar/spell checking via `harper-core` — runs entirely in-process,
//! no network call and no AI spend, so it can stay always-on in the editor.

use std::sync::{Mutex, OnceLock};

use harper_core::linting::{LintGroup, LintKind, Linter, Suggestion};
use harper_core::spell::FstDictionary;
use harper_core::{Dialect, Document};

/// One grammar/spelling issue found in a piece of text.
///
/// Offsets are **Unicode-scalar-value (`char`) counts**, matching how
/// harper-core spans text — not byte offsets. The frontend mapper walks
/// `getText()` with the same counting convention so the two stay aligned.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct GrammarIssue {
    pub start: usize,
    pub end: usize,
    pub kind: String,
    pub message: String,
    /// Whole-span replacement text, if harper offered a fix — normalizes
    /// harper's three suggestion shapes (replace/insert-after/remove) into a
    /// single "replace this span with this text" edit so callers only ever
    /// need one apply path (`deleteRange` + `insertContent`).
    pub fix: Option<String>,
}

/// Building the curated lint group parses the whole dictionary, which is far
/// more work than linting one paragraph, so it is built once. `Linter::lint`
/// needs `&mut`, hence the mutex.
fn shared_lint_group() -> &'static Mutex<LintGroup> {
    static GROUP: OnceLock<Mutex<LintGroup>> = OnceLock::new();
    GROUP.get_or_init(|| {
        Mutex::new(LintGroup::new_curated(
            FstDictionary::curated(),
            Dialect::American,
        ))
    })
}

/// Checks English prose for grammar and spelling issues using harper-core's
/// curated rule set. The caller sends prose only: the editor has already
/// replaced code and other embeds with placeholders (see `grammarMap.ts`).
pub struct HarperChecker;

impl HarperChecker {
    pub fn check(text: &str) -> Vec<GrammarIssue> {
        let mut lints = shared_lint_group()
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let document = Document::new_plain_english_curated(text);

        lints
            .lint(&document)
            .into_iter()
            .filter_map(|lint| {
                let span_text = document.get_span_content(&lint.span);
                // Harper's curated dictionary doesn't know domain-specific
                // acronyms/identifiers (LFU, LIRS, T1, B2, …) — a token that's
                // all-caps or contains a digit is never a genuine English-prose
                // typo regardless of context, so a spelling flag on one is
                // always a false positive, not just a technical-writing quirk.
                if matches!(lint.lint_kind, LintKind::Spelling) && looks_like_identifier(span_text)
                {
                    return None;
                }
                let fix = lint
                    .suggestions
                    .first()
                    .map(|s| suggestion_replacement(s, span_text));
                Some(GrammarIssue {
                    start: lint.span.start,
                    end: lint.span.end,
                    kind: lint.lint_kind.to_string(),
                    message: lint.message,
                    fix,
                })
            })
            .collect()
    }
}

/// All-caps (e.g. `LFU`, `LIRS`) or containing a digit (e.g. `T1`, `B2`) —
/// the shape of an acronym or code identifier, never a real English word.
fn looks_like_identifier(span: &[char]) -> bool {
    let has_digit = span.iter().any(|c| c.is_ascii_digit());
    let letters: Vec<char> = span.iter().copied().filter(|c| c.is_alphabetic()).collect();
    let all_caps = letters.len() >= 2 && letters.iter().all(|c| c.is_uppercase());
    has_digit || all_caps
}

/// Normalizes a harper [`Suggestion`] into a full replacement for `span_text`.
fn suggestion_replacement(suggestion: &Suggestion, span_text: &[char]) -> String {
    match suggestion {
        Suggestion::ReplaceWith(chars) => chars.iter().collect(),
        Suggestion::InsertAfter(chars) => span_text.iter().chain(chars.iter()).collect(),
        Suggestion::Remove => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_a_misspelled_word() {
        let issues = HarperChecker::check("This is a sentance with a typo.");
        assert!(!issues.is_empty(), "expected at least one flagged issue");
    }

    #[test]
    fn clean_prose_has_no_issues() {
        let issues = HarperChecker::check("This is a clean sentence with no errors.");
        assert!(issues.is_empty(), "expected no issues, got {issues:?}");
    }

    #[test]
    fn span_offsets_point_at_the_offending_word() {
        let text = "I have a sentance here.";
        let issues = HarperChecker::check(text);
        let chars: Vec<char> = text.chars().collect();
        let issue = issues.first().expect("expected at least one issue");
        let flagged: String = chars[issue.start..issue.end].iter().collect();
        assert_eq!(flagged, "sentance");
    }

    #[test]
    fn offers_a_whole_span_replacement_fix() {
        let issues = HarperChecker::check("I have a sentance here.");
        let issue = issues.first().expect("expected at least one issue");
        assert_eq!(issue.fix.as_deref(), Some("sentence"));
    }

    #[test]
    fn does_not_flag_acronym_or_alphanumeric_identifiers_as_misspelled() {
        let issues = HarperChecker::check(
            "The ARC algorithm tracks T1, T2, B1, and B2 lists, unlike LFU or LIRS.",
        );
        let flagged: Vec<&str> = issues.iter().map(|i| i.message.as_str()).collect();
        assert!(
            issues
                .iter()
                .all(|i| !matches!(i.kind.as_str(), "Spelling")),
            "expected no spelling flags on acronyms/identifiers, got: {flagged:?}"
        );
    }

    /// The editor turns each inline code span into the word `thing`
    /// (`grammarMap.ts`); sentences the author wrote correctly must stay clean.
    #[test]
    fn sentences_with_code_placeholders_stay_clean() {
        let sentences = [
            "Use thing to run the suite.",
            "Run thing, then thing, and thing.",
            "The result of thing is a list.",
            "We call thing before the loop starts.",
            "Pass thing to the builder (thing is optional).",
            "It returns thing.",
            "Where thing is the size of the buffer.",
        ];
        for sentence in sentences {
            let issues = HarperChecker::check(sentence);
            assert!(issues.is_empty(), "{sentence:?} flagged: {issues:?}");
        }
    }

    #[test]
    fn looks_like_identifier_recognizes_acronyms_and_alphanumeric_tokens() {
        for word in ["LFU", "LIRS", "T1", "B2", "OS"] {
            let chars: Vec<char> = word.chars().collect();
            assert!(
                looks_like_identifier(&chars),
                "{word} should look like an identifier"
            );
        }
        for word in ["sentence", "Corbató", "A"] {
            let chars: Vec<char> = word.chars().collect();
            assert!(
                !looks_like_identifier(&chars),
                "{word} should not look like an identifier"
            );
        }
    }
}
