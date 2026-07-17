//! Local grammar/spell checking via `harper-core` — runs entirely in-process,
//! no network call and no AI spend, so it can stay always-on in the editor.

use harper_core::linting::{LintGroup, Linter, Suggestion};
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

/// Checks English prose for grammar and spelling issues using harper-core's
/// curated rule set. Stateless and cheap enough to construct per request; if
/// profiling ever shows dictionary/lint-group construction as a hot path,
/// this can be cached behind a `OnceLock` without changing the public surface.
pub struct HarperChecker;

impl HarperChecker {
    pub fn check(text: &str) -> Vec<GrammarIssue> {
        let dictionary = FstDictionary::curated();
        let mut lints = LintGroup::new_curated(dictionary, Dialect::American);
        let document = Document::new_plain_english_curated(text);

        lints
            .lint(&document)
            .into_iter()
            .map(|lint| {
                let span_text = document.get_span_content(&lint.span);
                let fix = lint
                    .suggestions
                    .first()
                    .map(|s| suggestion_replacement(s, span_text));
                GrammarIssue {
                    start: lint.span.start,
                    end: lint.span.end,
                    kind: lint.lint_kind.to_string(),
                    message: lint.message,
                    fix,
                }
            })
            .collect()
    }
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
}
