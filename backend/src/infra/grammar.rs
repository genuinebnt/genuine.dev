//! Local grammar/spell checking via `harper-core` — no network call and
//! no AI spend, so it can stay always-on in the editor. The server runs it through [`super::grammar_worker`].

use std::collections::{BTreeMap, HashSet};
use std::sync::{Arc, Mutex, OnceLock};

use harper_core::linting::{LintGroup, LintKind, Suggestion};
use harper_core::parsers::{Markdown, Parser, PlainEnglish};
use harper_core::spell::{Dictionary, FstDictionary, MergedDictionary, MutableDictionary};
use harper_core::{Dialect, DictWordMetadata, Document, NounData};
use render::prose_only::blank_directives;

/// One grammar/spelling issue found in a piece of text.
///
/// Offsets are **Unicode-scalar-value (`char`) counts**, matching how
/// harper-core spans text — not byte offsets. The frontend mapper walks
/// `getText()` with the same counting convention so the two stay aligned.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct GrammarIssue {
    pub start: usize,
    pub end: usize,
    pub kind: String,
    /// Harper's name for the rule that fired, so the editor can switch it off.
    pub rule: String,
    pub message: String,
    /// Whole-span replacement text, if harper offered a fix — normalizes
    /// harper's three suggestion shapes (replace/insert-after/remove) into a
    /// single "replace this span with this text" edit so callers only ever
    /// need one apply path (`deleteRange` + `insertContent`).
    pub fix: Option<String>,
}

/// What the owner tuned: extra known words and rules switched off.
#[derive(Debug, Default, Clone, serde::Serialize, serde::Deserialize)]
pub struct CheckProfile {
    pub extra_words: Vec<String>,
    pub disabled_rules: HashSet<String>,
}

/// The lint group together with the words it was built with. Building it parses the
/// whole dictionary, far more work than linting a paragraph, so it is rebuilt only when
/// the owner's word list changes. `Linter::lint` needs `&mut`, hence the mutex.
struct CachedGroup {
    words: Vec<String>,
    // The document tokenizes against the same dictionary: a word it cannot look up has no
    // metadata, and the spell checker then flags it whatever the lint group knows.
    dictionary: Arc<MergedDictionary>,
    group: LintGroup,
}

/// Names and terms of art: proper nouns, so harper accepts them as typed.
fn owner_word_metadata() -> DictWordMetadata {
    DictWordMetadata {
        noun: Some(NounData {
            is_proper: Some(true),
            ..NounData::default()
        }),
        ..DictWordMetadata::default()
    }
}

fn build_dictionary(extra_words: &[String]) -> Arc<MergedDictionary> {
    let mut owner_words = MutableDictionary::new();
    for word in extra_words {
        owner_words.append_word_str(word, owner_word_metadata());
    }
    let mut merged = MergedDictionary::new();
    merged.add_dictionary(FstDictionary::curated());
    merged.add_dictionary(Arc::new(owner_words));
    Arc::new(merged)
}

fn shared_group() -> &'static Mutex<Option<CachedGroup>> {
    static GROUP: OnceLock<Mutex<Option<CachedGroup>>> = OnceLock::new();
    GROUP.get_or_init(|| Mutex::new(None))
}

/// Whether the English dictionary has `word`.
pub fn knows_word(word: &str) -> bool {
    FstDictionary::curated().contains_word_str(word)
}

/// Every rule harper ships, name to one-line description, for the "Checks" list.
pub fn rule_descriptions() -> BTreeMap<String, String> {
    LintGroup::new_curated(build_dictionary(&[]), Dialect::American)
        .all_descriptions()
        .into_iter()
        .map(|(name, description)| (name.to_owned(), description.to_owned()))
        .collect()
}

/// Checks English prose for grammar and spelling issues using harper-core's
/// curated rule set. The editor sends prose only, with code and other embeds
/// already replaced by placeholders (see `grammarMap.ts`); the assistant sends
/// Markdown, through [`HarperChecker::check_markdown`].
pub struct HarperChecker;

impl HarperChecker {
    pub fn check(text: &str) -> Vec<GrammarIssue> {
        Self::check_with(text, &CheckProfile::default())
    }

    pub fn check_with(text: &str, profile: &CheckProfile) -> Vec<GrammarIssue> {
        Self::lint(text, &PlainEnglish, profile)
    }

    /// Checks a passage of a draft as it is written: code, tables, addresses and the data in `:::` blocks are not read,
    /// and the offsets are those of `markdown` itself.
    pub fn check_markdown(markdown: &str, profile: &CheckProfile) -> Vec<GrammarIssue> {
        Self::lint(&blank_directives(markdown), &Markdown::default(), profile)
    }

    fn lint(text: &str, parser: &impl Parser, profile: &CheckProfile) -> Vec<GrammarIssue> {
        let mut cached = shared_group()
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if cached
            .as_ref()
            .is_none_or(|c| c.words != profile.extra_words)
        {
            let dictionary = build_dictionary(&profile.extra_words);
            *cached = Some(CachedGroup {
                words: profile.extra_words.clone(),
                group: LintGroup::new_curated(dictionary.clone(), Dialect::American),
                dictionary,
            });
        }
        let Some(CachedGroup {
            group, dictionary, ..
        }) = cached.as_mut()
        else {
            return Vec::new();
        };
        let document = Document::new(text, parser, dictionary.as_ref());

        group
            .organized_lints(&document)
            .into_iter()
            .filter(|(rule, _)| !profile.disabled_rules.contains(rule))
            .flat_map(|(rule, lints)| lints.into_iter().map(move |lint| (rule.clone(), lint)))
            .filter_map(|(rule, lint)| {
                // Style rules (Oxford comma, "config" → "configuration") are taste, and they
                // misfire on technical prose; spelling and grammar are what the editor is for.
                if matches!(lint.lint_kind, LintKind::Style) {
                    return None;
                }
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
                    rule,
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

    #[test]
    fn a_markdown_passage_is_checked_without_its_code_or_block_data() {
        let draft = "We recieved it.\n\n```rust\nlet mut rng = thread_rng();\n    fn nxt() {}\n```\n\n\
                     :::chart \"Latncy\" ms lower\nqueue | 8 threads\nMutx | 104\n:::\n\n\
                     Call `nxt_dely` twice. It definately works.\n";
        let quotes: Vec<String> = HarperChecker::check_markdown(draft, &CheckProfile::default())
            .iter()
            .map(|issue| {
                draft
                    .chars()
                    .skip(issue.start)
                    .take(issue.end - issue.start)
                    .collect()
            })
            .collect();
        assert_eq!(quotes, ["recieved", "definately"]);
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

    /// Corpus of correct sentences with a code span at the start, middle and end, two in a
    /// row, after articles, as plural subjects and beside punctuation. Zero issues expected.
    #[test]
    fn embed_corpus_stays_clean() {
        let corpus = include_str!("../../tests/grammar_corpus/embeds.txt");
        let flagged: Vec<String> = corpus
            .lines()
            .filter(|line| !line.starts_with('#') && !line.trim().is_empty())
            .filter_map(|line| {
                let issues = HarperChecker::check(line);
                (!issues.is_empty()).then(|| format!("{line:?} -> {issues:?}"))
            })
            .collect();
        assert!(
            flagged.is_empty(),
            "{} flagged:\n{}",
            flagged.len(),
            flagged.join("\n")
        );
    }

    /// Plain-text view of a post the way the editor feeds it: no fences, directive lines or
    /// headings markers, links reduced to their text, code spans replaced by a placeholder.
    fn prose_of(markdown: &str) -> String {
        let mut in_fence = false;
        let mut in_display_math = false;
        let mut out = String::new();
        for line in markdown.lines() {
            if line.starts_with("```") {
                in_fence = !in_fence;
                continue;
            }
            if line.trim() == "$$" {
                in_display_math = !in_display_math;
                continue;
            }
            if in_fence || in_display_math || line.starts_with(":::") || line.starts_with('|') {
                continue;
            }
            out.push_str(line.trim_start_matches('#').trim_start());
            out.push('\n');
        }
        let without_wikilinks = regex_lite_replace(&out, "[[", "]]", |inner| {
            inner.rsplit('|').next().unwrap_or(inner).to_owned()
        });
        let without_math = regex_lite_replace(&without_wikilinks, "$", "$", |_| "thing".to_owned());
        let without_code = regex_lite_replace(&without_math, "`", "`", |_| "thing".to_owned());
        let mut result = String::new();
        let mut rest = without_code.as_str();
        while let Some(open) = rest.find('[') {
            result.push_str(&rest[..open]);
            let after = &rest[open + 1..];
            match (after.find("]("), after.find(')')) {
                (Some(mid), Some(close)) if mid < close => {
                    result.push_str(&after[..mid]);
                    rest = &after[close + 1..];
                }
                _ => {
                    result.push('[');
                    rest = after;
                }
            }
        }
        result.push_str(rest);
        result
    }

    fn regex_lite_replace(
        text: &str,
        open: &str,
        close: &str,
        replacement: impl Fn(&str) -> String,
    ) -> String {
        let mut out = String::new();
        let mut rest = text;
        while let Some(start) = rest.find(open) {
            let after = &rest[start + open.len()..];
            let Some(end) = after.find(close) else { break };
            out.push_str(&rest[..start]);
            out.push_str(&replacement(&after[..end]));
            rest = &after[end + close.len()..];
        }
        out.push_str(rest);
        out
    }

    /// The one expected hit is the author's British "uninitialised" against the American
    /// dictionary, a real mismatch the owner can dismiss or add to the dictionary. Anything
    /// more means a placeholder or markup leaked into the prose.
    #[test]
    fn fixture_article_only_flags_a_british_spelling() {
        let prose = prose_of(include_str!("../../benches/fixtures/article.md"));
        let chars: Vec<char> = prose.chars().collect();
        // The editor itself drops issues that sit on a placeholder (`isPlaceholderArtefact`).
        let issues: Vec<GrammarIssue> = HarperChecker::check(&prose)
            .into_iter()
            .filter(|issue| chars[issue.start..issue.end].iter().collect::<String>() != "thing")
            .collect();
        let flagged: Vec<&str> = issues.iter().map(|issue| issue.message.as_str()).collect();
        assert!(
            issues.len() <= 1 && flagged.iter().all(|m| m.contains("uninitialized")),
            "unexpected warnings: {issues:?}"
        );
    }

    #[test]
    fn owner_words_are_not_flagged_as_misspelled() {
        let text = "We deploy with Zorblax every day.";
        assert!(!HarperChecker::check(text).is_empty());
        let profile = CheckProfile {
            extra_words: vec!["Zorblax".into()],
            ..CheckProfile::default()
        };
        let got = HarperChecker::check_with(text, &profile);
        assert!(got.is_empty(), "{got:?}");
    }

    #[test]
    fn a_switched_off_rule_stays_silent() {
        let text = "This is an thing for the build.";
        let issue = HarperChecker::check(text).into_iter().next().unwrap();
        let profile = CheckProfile {
            disabled_rules: HashSet::from([issue.rule]),
            ..CheckProfile::default()
        };
        assert!(HarperChecker::check_with(text, &profile).is_empty());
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
