//! Local grammar/spell checking via `harper-core` — no network call and
//! no AI spend, so it can stay always-on in the editor. The server runs it through [`super::grammar_worker`].

mod place;
mod rules;
mod vocabulary;

use std::collections::{BTreeMap, HashSet};
use std::sync::{Arc, Mutex, OnceLock};

use harper_core::linting::{LintGroup, LintKind, Suggestion};
use harper_core::parsers::PlainEnglish;
use harper_core::spell::{Dictionary, FstDictionary, MergedDictionary, MutableDictionary};
use harper_core::{Dialect, DictWordMetadata, Document, NounData};
use render::passages::{Passage, passages};

use place::Place;
use vocabulary::Vocabulary;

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
    let known = extra_words.iter().map(String::as_str);
    for word in known.chain(vocabulary::software_words().iter().copied()) {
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

fn lint_group(dictionary: Arc<MergedDictionary>) -> LintGroup {
    let mut group = LintGroup::new_curated(dictionary, Dialect::American);
    let left_out: Vec<String> = group
        .iter_keys()
        .filter(|rule| rules::is_left_out(rule))
        .map(str::to_owned)
        .collect();
    for rule in left_out {
        group.config.set_rule_enabled(rule, false);
    }
    group
}

/// Every rule that is used, name to one-line description, for the "Checks" list.
pub fn rule_descriptions() -> BTreeMap<String, String> {
    lint_group(build_dictionary(&[]))
        .all_descriptions()
        .into_iter()
        .filter(|(name, _)| !rules::is_left_out(name))
        .map(|(name, description)| (name.to_owned(), description.to_owned()))
        .collect()
}

/// Checks English prose for grammar and spelling issues using harper-core's rules, less the ones that misfire on technical
/// text ([`rules`]) and what [`vocabulary`] knows. The editor sends passages with code and formulas already replaced by a
/// stand-in (see `grammarMap.ts`); the assistant sends Markdown, through [`HarperChecker::check_markdown`].
pub struct HarperChecker;

impl HarperChecker {
    pub fn check(text: &str) -> Vec<GrammarIssue> {
        Self::check_with(text, &CheckProfile::default())
    }

    /// `text` is passages with a blank line between them.
    pub fn check_with(text: &str, profile: &CheckProfile) -> Vec<GrammarIssue> {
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
                group: lint_group(dictionary.clone()),
                dictionary,
            });
        }
        let Some(CachedGroup {
            group, dictionary, ..
        }) = cached.as_mut()
        else {
            return Vec::new();
        };
        let document = Document::new(text, &PlainEnglish, dictionary.as_ref());
        let lints = group.organized_lints(&document);
        let unlisted = lints
            .values()
            .flatten()
            .filter(|lint| matches!(lint.lint_kind, LintKind::Spelling));
        let vocabulary = Vocabulary::new(
            dictionary.as_ref(),
            unlisted
                .filter(|lint| !Place::of(document.get_source(), &lint.span).opens_sentence)
                .map(|lint| lint.span.get_content_string(document.get_source())),
        );

        lints
            .into_iter()
            .filter(|(rule, _)| !profile.disabled_rules.contains(rule))
            .flat_map(|(rule, lints)| lints.into_iter().map(move |lint| (rule.clone(), lint)))
            .filter_map(|(rule, lint)| {
                let span_text = document.get_span_content(&lint.span);
                let place = Place::of(document.get_source(), &lint.span);
                if is_false_alarm(&rule, lint.lint_kind, span_text, &place, &vocabulary) {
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

    /// Checks a passage of a draft as it is written: code, addresses, the settings and the data of `:::` blocks are not
    /// read, and the offsets are those of `markdown` itself.
    pub fn check_markdown(markdown: &str, profile: &CheckProfile) -> Vec<GrammarIssue> {
        let passages = passages(markdown);
        let mut text = String::new();
        // Where each passage starts in `text`, in characters.
        let mut starts = Vec::with_capacity(passages.len());
        let mut length = 0;
        for passage in &passages {
            starts.push(length);
            text.push_str(&passage.text);
            text.push_str("\n\n");
            length += passage.text.chars().count() + 2;
        }
        Self::check_with(&text, profile)
            .into_iter()
            .filter_map(|issue| {
                let index = starts.partition_point(|start| *start <= issue.start) - 1;
                let passage = &passages[index];
                let (start, end) = (issue.start - starts[index], issue.end - starts[index]);
                if concerns_a_stand_in(passage, start, end, &issue.kind) {
                    return None;
                }
                let (start, end) = passage.in_source(start, end)?;
                Some(GrammarIssue {
                    start,
                    end,
                    ..issue
                })
            })
            .collect()
    }
}

/// Whether an issue comes from the noun that stands for code: one on it, or, unless it is a misspelling, one on the word
/// beside it (its article, its agreement). The editor holds its own text to the same rule (`isPlaceholderArtefact`).
fn concerns_a_stand_in(passage: &Passage, start: usize, end: usize, kind: &str) -> bool {
    let reach = usize::from(kind != LintKind::Spelling.to_string());
    passage
        .stand_ins
        .iter()
        .any(|(from, to)| start < to + 2 * reach && end + 2 * reach > *from)
}

/// Whether what a rule said is wrong for a reason a general checker cannot know.
fn is_false_alarm(
    rule: &str,
    kind: LintKind,
    span: &[char],
    place: &Place,
    vocabulary: &Vocabulary<'_, MergedDictionary>,
) -> bool {
    // Taste (an Oxford comma), which misfires on technical prose; spelling and grammar are what the editor is for.
    if matches!(kind, LintKind::Style) {
        return true;
    }
    let text: String = span.iter().collect();
    if matches!(kind, LintKind::Spelling) {
        return place.ends_a_term || vocabulary.accepts(&text);
    }
    if !place.in_sentences && !matches!(kind, LintKind::Repetition) {
        return true;
    }
    match rule {
        "SentenceCapitalization" => {
            place.opens_passage
                || !place.opens_sentence
                || place.runs_on
                || place.names_variables
                || vocabulary::is_term(&text)
        }
        // "an SLO" or "a SLO" is a matter of how the letters are said, and "A is stuck behind B" has no article in it.
        "AnA" | "ItsContraction" => {
            vocabulary::is_term(&place.next_word)
                || (text == "A" && (!place.opens_sentence || place.names_variables))
                || (text.eq_ignore_ascii_case("a") && follows_a_name(&place.next_word))
        }
        // It knows "too wait" for a mistake, but takes "back to normal" for one too.
        "ToTwoToo" => text.eq_ignore_ascii_case("to"),
        // It cannot pair the quotes of `title="Read this"`, because the first one follows a sign and not a space.
        "UnclosedQuotes" => place.quotes_a_setting,
        "CapitalizePersonalPronouns" | "PronounVerbAgreement" => place.names_variables,
        _ => false,
    }
}

/// Words that no article stands before, so the "a" in front of one is the name of something.
fn follows_a_name(word: &str) -> bool {
    matches!(
        word,
        "is" | "and" | "or" | "in" | "on" | "at" | "as" | "are" | "if" | "even"
    )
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
    fn a_draft_is_checked_without_its_code_or_block_data() {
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
        assert_eq!(quotes, ["recieved", "Latncy", "definately"]);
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

    #[test]
    fn fixture_article_is_clean() {
        let article = include_str!("../../benches/fixtures/article.md");
        let issues = HarperChecker::check_markdown(article, &CheckProfile::default());
        assert!(issues.is_empty(), "{issues:?}");
    }

    /// Real mistakes, one per line in brackets: what may not get lost when a rule is left out or a word form accepted.
    #[test]
    fn planted_mistakes_are_found() {
        let corpus = include_str!("../../tests/grammar_corpus/mistakes.txt");
        let missed: Vec<&str> = corpus
            .lines()
            .filter(|line| !line.starts_with('#') && !line.trim().is_empty())
            .filter(|line| {
                let from = line.chars().position(|c| c == '[').unwrap();
                let to = line.chars().position(|c| c == ']').unwrap() - 1;
                let issues = HarperChecker::check(&line.replace(['[', ']'], ""));
                !matches!(issues.as_slice(), [issue, ..] if issue.start < to && issue.end > from)
            })
            .collect();
        assert!(missed.is_empty(), "not found: {missed:#?}");
    }

    /// Correct technical sentences and labels that a general checker marks: units, names, terms, British spelling.
    #[test]
    fn technical_prose_stays_clean() {
        let corpus = include_str!("../../tests/grammar_corpus/technical.txt");
        let flagged: Vec<String> = corpus
            .lines()
            .filter(|line| !line.starts_with('#') && !line.trim().is_empty())
            .filter_map(|line| {
                let issues = HarperChecker::check(line);
                (!issues.is_empty()).then(|| format!("{line:?} -> {issues:?}"))
            })
            .collect();
        assert!(flagged.is_empty(), "{}", flagged.join("\n"));
    }

    /// The sample posts are long, correct and full of `:::` blocks. The few that remain open a
    /// sentence with a variable.
    #[test]
    fn the_sample_posts_are_nearly_clean() {
        let posts = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/infra/seed_posts");
        let mut found = Vec::new();
        for post in [
            "tail_latency.md",
            "register_allocation.md",
            "async_executor.md",
        ] {
            let draft = std::fs::read_to_string(posts.join(post)).unwrap();
            found.extend(HarperChecker::check_markdown(
                &draft,
                &CheckProfile::default(),
            ));
        }
        assert!(found.len() <= 3, "{found:#?}");
    }

    #[test]
    fn a_mistake_inside_a_block_is_found_where_it_is_written() {
        let draft = ":::tabs\n:::tab \"Why\"\n:::concept micro \"The idea\"\nCall `push`, it definately works.\n:::\n:::\n:::\n\
                     :::icon-cards\nshield | Safe | Nothing is lossed.\n:::\n";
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
        assert_eq!(quotes, ["definately", "lossed"]);
    }

    #[test]
    fn owner_words_are_not_flagged_as_misspelled() {
        let text = "We run it with zorblax every day.";
        assert!(!HarperChecker::check(text).is_empty());
        let profile = CheckProfile {
            extra_words: vec!["zorblax".into()],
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
}
