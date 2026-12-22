//! Does the page a claim cites say it? Compares a claim with the plain text of that page and answers with a verdict and
//! the matching excerpt (docs/AGENT-PLAN.md §34 W3).
//!
//! The rule the whole feature rests on: **"supported" and "contradicted" always carry the page's own words**. There is no
//! constructor that makes either without an excerpt, and a model's answer only counts when the words it quotes are
//! really on the page ([`Finding::from_reader`]). A page that cannot be read (a login wall, a paywall, a page that is
//! all script) is "unverifiable", never "wrong".

use serde::{Deserialize, Serialize};

use super::detect::sentences;
use super::{Claim, ClaimKind, normalise};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Verdict {
    /// The page says it; the excerpt is the page's sentence.
    Supported,
    /// The claim cites no page, or the page does not say it.
    Unsupported,
    /// The page says something different about the same thing; the excerpt is what it says.
    Contradicted,
    /// Nothing could be decided: no readable page, or a claim that needs a reader's judgement.
    Unverifiable,
}

/// Why a verdict came out the way it did, for the line under it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "why", content = "detail", rename_all = "snake_case")]
pub enum Reason {
    NoSource,
    FigureOnPage,
    FigureDiffers,
    NotOnPage,
    QuoteOnPage,
    QuoteDiffers,
    /// The page could not be read; the text says how (login, paywall, no text, not fetched).
    PageUnreadable(String),
    /// The claim is about evidence in general ("studies show", "always"): a reader decides, and the page is shown.
    NeedsReader,
    /// A reader (the model) quoted the page, and the quote was found there.
    ReaderQuoted,
    /// A reader answered, but what it quoted is not on the page.
    ReaderQuoteNotOnPage,
}

/// A verdict with the words that justify it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Finding {
    verdict: Verdict,
    reason: Reason,
    /// The page's own sentence. Always present for `Supported` and `Contradicted`.
    excerpt: Option<String>,
}

impl Finding {
    pub fn supported(reason: Reason, excerpt: String) -> Self {
        Self {
            verdict: Verdict::Supported,
            reason,
            excerpt: Some(excerpt),
        }
    }

    pub fn contradicted(reason: Reason, excerpt: String) -> Self {
        Self {
            verdict: Verdict::Contradicted,
            reason,
            excerpt: Some(excerpt),
        }
    }

    pub fn unsupported(reason: Reason, excerpt: Option<String>) -> Self {
        Self {
            verdict: Verdict::Unsupported,
            reason,
            excerpt,
        }
    }

    pub fn unverifiable(reason: Reason, excerpt: Option<String>) -> Self {
        Self {
            verdict: Verdict::Unverifiable,
            reason,
            excerpt,
        }
    }

    pub fn verdict(&self) -> Verdict {
        self.verdict
    }

    pub fn reason(&self) -> &Reason {
        &self.reason
    }

    pub fn excerpt(&self) -> Option<&str> {
        self.excerpt.as_deref()
    }

    /// What a reader (a model in a fresh context) said about the page, accepted only as far as the page backs it: a
    /// `Supported` or `Contradicted` answer needs a quote that is on the page, and is shown with the page's sentence
    /// around it, not the reader's paraphrase.
    pub fn from_reader(answer: Verdict, quote: Option<&str>, page: &str) -> Self {
        let found = quote
            .filter(|quote| !normalise(quote).is_empty())
            .and_then(|quote| sentence_containing(page, quote));
        match (answer, found) {
            (Verdict::Supported, Some(excerpt)) => Self::supported(Reason::ReaderQuoted, excerpt),
            (Verdict::Contradicted, Some(excerpt)) => {
                Self::contradicted(Reason::ReaderQuoted, excerpt)
            }
            (Verdict::Supported | Verdict::Contradicted, None) => {
                Self::unverifiable(Reason::ReaderQuoteNotOnPage, None)
            }
            (Verdict::Unsupported, excerpt) => Self::unsupported(Reason::NotOnPage, excerpt),
            (Verdict::Unverifiable, excerpt) => Self::unverifiable(Reason::NeedsReader, excerpt),
        }
    }
}

/// Why a fetched page cannot be judged.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PageProblem {
    /// Almost no text: a page that draws itself with script, or an error page.
    TooLittleText,
    /// A login or paywall notice instead of the article.
    Gated,
}

impl PageProblem {
    pub fn words(self) -> &'static str {
        match self {
            Self::TooLittleText => "the page has almost no text (it may need JavaScript)",
            Self::Gated => "the page asks for a login or a subscription",
        }
    }
}

const MIN_PAGE_CHARS: usize = 400;
/// A gate notice sits near the top; the same words deep in a long article are part of its text.
const GATE_WINDOW_CHARS: usize = 2_500;
const GATE_PHRASES: &[&str] = &[
    "subscribe to continue",
    "subscribe to read",
    "sign in to continue",
    "sign in to read",
    "log in to view",
    "log in to continue",
    "create a free account to",
    "you need to enable javascript",
    "enable javascript to",
    "verify you are human",
    "are you a robot",
    "access denied",
    "this content is for subscribers",
    "to continue reading",
];

/// Whether a page's text can be judged at all.
pub fn assess_page(text: &str) -> Result<(), PageProblem> {
    let head: String = text
        .chars()
        .take(GATE_WINDOW_CHARS)
        .collect::<String>()
        .to_lowercase();
    if GATE_PHRASES.iter().any(|phrase| head.contains(phrase))
        && text.chars().count() < GATE_WINDOW_CHARS * 2
    {
        return Err(PageProblem::Gated);
    }
    if text.trim().chars().count() < MIN_PAGE_CHARS {
        return Err(PageProblem::TooLittleText);
    }
    Ok(())
}

/// Judges `claim` against the plain text of the page it cites. `None` for a claim that needs a reader (a study, an
/// absolute) once the page is known to be readable: the caller shows the nearest sentences and may ask the model.
pub fn judge(claim: &Claim, page: &str) -> Finding {
    if let Err(problem) = assess_page(page) {
        return Finding::unverifiable(Reason::PageUnreadable(problem.words().to_owned()), None);
    }
    match claim.kind {
        ClaimKind::Quote => judge_quote(claim, page),
        ClaimKind::Number | ClaimKind::Date | ClaimKind::Version => judge_figures(claim, page),
        ClaimKind::Study | ClaimKind::Absolute => Finding::unverifiable(
            Reason::NeedsReader,
            nearest_sentences(claim, page, 1).into_iter().next(),
        ),
    }
}

/// The finding for a claim that cites nothing a verifier can fetch.
pub fn unsourced() -> Finding {
    Finding::unsupported(Reason::NoSource, None)
}

fn judge_quote(claim: &Claim, page: &str) -> Finding {
    let quote = claim
        .figures
        .first()
        .map_or(claim.text.as_str(), String::as_str);
    if let Some(excerpt) = sentence_containing(page, quote) {
        return Finding::supported(Reason::QuoteOnPage, excerpt);
    }
    let wanted = word_set(quote);
    let page = collapse(page);
    let closest = sentences(&page)
        .into_iter()
        .map(|(_, sentence)| (overlap(&wanted, &word_set(sentence)), sentence))
        .max_by(|a, b| a.0.total_cmp(&b.0));
    match closest {
        Some((score, sentence)) if score >= 0.8 => {
            Finding::unsupported(Reason::QuoteDiffers, Some(sentence.to_owned()))
        }
        _ => Finding::unsupported(Reason::NotOnPage, None),
    }
}

/// How much of the claim's wording a page sentence must share before it is taken to be about the same thing.
const SAME_TOPIC: f64 = 0.5;

fn judge_figures(claim: &Claim, page: &str) -> Finding {
    let wanted: Vec<Figure> = claim
        .figures
        .iter()
        .flat_map(|figure| figures_in(figure))
        .collect();
    let topic = word_set(&claim.text);
    let page = collapse(page);
    let mut candidates: Vec<(f64, &str)> = sentences(&page)
        .into_iter()
        .map(|(_, sentence)| (overlap(&topic, &word_set(sentence)), sentence))
        .filter(|(score, _)| *score >= SAME_TOPIC)
        .collect();
    candidates.sort_by(|a, b| b.0.total_cmp(&a.0));
    if wanted.is_empty() {
        return Finding::unverifiable(
            Reason::NeedsReader,
            candidates.first().map(|(_, s)| (*s).to_owned()),
        );
    }
    for (_, sentence) in &candidates {
        let there = figures_in(sentence);
        if wanted.iter().all(|figure| there.contains(figure)) {
            return Finding::supported(Reason::FigureOnPage, (*sentence).to_owned());
        }
    }
    for (_, sentence) in &candidates {
        let there = figures_in(sentence);
        let says_otherwise = wanted.iter().any(|figure| {
            !there.contains(figure)
                && there
                    .iter()
                    .any(|other| other.unit == figure.unit && !wanted.contains(other))
        });
        if says_otherwise {
            return Finding::contradicted(Reason::FigureDiffers, (*sentence).to_owned());
        }
    }
    Finding::unsupported(
        Reason::NotOnPage,
        candidates.first().map(|(_, s)| (*s).to_owned()),
    )
}

/// The page sentences that share most with the claim, best first.
pub fn nearest_sentences(claim: &Claim, page: &str, how_many: usize) -> Vec<String> {
    let topic = word_set(&claim.text);
    let page = collapse(page);
    let mut scored: Vec<(f64, &str)> = sentences(&page)
        .into_iter()
        .map(|(_, sentence)| (overlap(&topic, &word_set(sentence)), sentence))
        .filter(|(score, _)| *score > 0.0)
        .collect();
    scored.sort_by(|a, b| b.0.total_cmp(&a.0));
    scored
        .into_iter()
        .take(how_many)
        .map(|(_, s)| s.to_owned())
        .collect()
}

/// The page's sentence that contains `needle`, ignoring case, spacing, punctuation and curly quotes.
pub fn sentence_containing(page: &str, needle: &str) -> Option<String> {
    let wanted = normalise(needle);
    if wanted.is_empty() {
        return None;
    }
    let page = collapse(page);
    let mut sentence_list = sentences(&page);
    if sentence_list.is_empty() {
        sentence_list.push((0, page.as_str()));
    }
    if let Some((_, sentence)) = sentence_list
        .iter()
        .find(|(_, sentence)| normalise(sentence).contains(&wanted))
    {
        return Some((*sentence).to_owned());
    }
    // A quote may span two sentences, so a sentence and the next are tried together.
    for pair in sentence_list.windows(2) {
        let joined = format!("{} {}", pair[0].1, pair[1].1);
        if normalise(&joined).contains(&wanted) {
            return Some(joined);
        }
    }
    None
}

fn collapse(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

const STOPWORDS: &[&str] = &[
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "has", "have",
    "had", "its", "our", "their", "than", "then", "into", "over", "under", "after", "before",
    "about", "which", "while", "when", "where", "what", "who", "not", "but", "can", "will",
    "would", "could", "should", "also", "just", "more", "most", "very", "any", "all", "you",
    "your", "they", "them", "been", "being", "does", "did", "per", "via", "such", "each", "some",
    "other", "only",
];

pub(super) fn word_set(text: &str) -> Vec<String> {
    let mut words: Vec<String> = normalise(text)
        .split_whitespace()
        .filter(|word| {
            word.len() > 2 && !STOPWORDS.contains(word) && !word.chars().all(|c| c.is_ascii_digit())
        })
        .map(|word| {
            word.strip_suffix('s')
                .filter(|rest| rest.len() > 3)
                .unwrap_or(word)
                .to_owned()
        })
        .collect();
    words.sort();
    words.dedup();
    words
}

/// The share of `wanted` that `other` contains.
fn overlap(wanted: &[String], other: &[String]) -> f64 {
    if wanted.is_empty() {
        return 0.0;
    }
    let shared = wanted.iter().filter(|word| other.contains(word)).count();
    shared as f64 / wanted.len() as f64
}

/// A number and the unit it is measured in, in a form that makes `40%` and `40 percent` equal.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Figure {
    pub(super) number: String,
    pub(super) unit: String,
}

/// Every number in `text` with its unit: `40%`, `12 ms`, `10x`, a four-digit year, `6.1` after a name.
pub(super) fn figures_in(text: &str) -> Vec<Figure> {
    let words: Vec<&str> = text.split_whitespace().collect();
    let mut found = Vec::new();
    for (index, word) in words.iter().enumerate() {
        let trimmed = word.trim_matches(|c: char| {
            !c.is_alphanumeric() && !matches!(c, '%' | '$' | '€' | '£' | '×')
        });
        let currency = trimmed.starts_with(['$', '€', '£']);
        let body = trimmed.trim_start_matches(['$', '€', '£', '~']);
        let digits_end = body
            .char_indices()
            .find(|&(_, c)| !(c.is_ascii_digit() || matches!(c, '.' | ',')))
            .map_or(body.len(), |(at, _)| at);
        let number = body[..digits_end]
            .trim_end_matches(['.', ','])
            .replace(',', "");
        if number.is_empty() || !number.starts_with(|c: char| c.is_ascii_digit()) {
            continue;
        }
        let mut unit = body[digits_end..].to_lowercase();
        if unit.is_empty() {
            let next = words.get(index + 1).map(|next| {
                next.trim_matches(|c: char| !c.is_alphanumeric() && !matches!(c, '%' | '×'))
                    .to_lowercase()
            });
            if let Some(next) = next
                && is_unit(&next)
            {
                unit = next;
            }
        }
        let unit = if currency {
            "currency".to_owned()
        } else {
            canonical_unit(&unit, &number)
        };
        found.push(Figure { number, unit });
    }
    found
}

fn is_unit(word: &str) -> bool {
    matches!(
        word,
        "%" | "percent"
            | "x"
            | "×"
            | "times"
            | "fold"
            | "ms"
            | "µs"
            | "us"
            | "ns"
            | "kb"
            | "mb"
            | "gb"
            | "tb"
            | "kib"
            | "mib"
            | "gib"
            | "tib"
            | "req/s"
            | "ops/s"
            | "rps"
            | "qps"
            | "fps"
            | "hz"
            | "khz"
            | "mhz"
            | "ghz"
            | "gbps"
            | "mbps"
            | "kb/s"
            | "mb/s"
            | "cores"
            | "threads"
            | "users"
            | "requests"
            | "queries"
            | "milliseconds"
            | "microseconds"
            | "nanoseconds"
            | "seconds"
            | "minutes"
            | "hours"
            | "days"
            | "years"
    )
}

/// A bare number is compared only with numbers of its own sort: a year with years, a version with versions, a count with counts.
fn canonical_unit(unit: &str, number: &str) -> String {
    match unit {
        "" if number.len() == 4
            && number
                .parse::<u32>()
                .is_ok_and(|year| (1950..=2039).contains(&year)) =>
        {
            "year".to_owned()
        }
        "" if number.contains('.') => "decimal".to_owned(),
        "" => "count".to_owned(),
        "%" | "percent" => "%".to_owned(),
        "x" | "×" | "times" | "fold" => "x".to_owned(),
        "seconds" | "second" | "sec" | "s" => "s".to_owned(),
        "milliseconds" => "ms".to_owned(),
        "microseconds" | "us" => "µs".to_owned(),
        "nanoseconds" => "ns".to_owned(),
        other => other.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::claims::extract;

    const PAGE: &str = "Release notes for the kernel. The 6.1 release added initial support for Rust in the kernel tree. \
        Benchmarks in the paper show the lock-free queue handled 40 percent more writes than the mutex version under load. \
        The authors write: \"Testing shows the presence, not the absence of bugs\" in their conclusion. \
        Memory use at idle stayed near 2.5 GB across every run in the study, and the team repeated each run five times to be sure of it.";

    fn claim(markdown: &str) -> Claim {
        extract(markdown).into_iter().next().expect("a claim")
    }

    #[test]
    fn a_figure_on_the_page_is_supported_with_the_pages_sentence() {
        let finding = judge(
            &claim("The queue handled 40% more writes than the mutex version under load."),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Supported);
        assert!(
            finding
                .excerpt()
                .expect("excerpt")
                .contains("40 percent more writes")
        );
    }

    #[test]
    fn a_different_figure_for_the_same_thing_is_contradicted_and_shows_the_pages_figure() {
        let finding = judge(
            &claim(
                "The lock-free queue handled 70% more writes than the mutex version under load.",
            ),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Contradicted);
        assert!(finding.excerpt().expect("excerpt").contains("40 percent"));
    }

    #[test]
    fn a_claim_the_page_never_mentions_is_unsupported_without_an_excerpt() {
        let finding = judge(
            &claim("The scheduler reduced context switches by 12% across the whole fleet."),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Unsupported);
        assert_eq!(finding.excerpt(), None);
    }

    #[test]
    fn a_quote_is_supported_when_its_words_are_on_the_page_whatever_the_quote_marks() {
        let finding = judge(
            &claim(
                "Dijkstra wrote “testing shows the presence, not the absence of bugs” long ago.",
            ),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Supported);
        assert_eq!(finding.reason(), &Reason::QuoteOnPage);
    }

    #[test]
    fn a_misquoted_quote_is_unsupported_and_shows_the_nearest_wording() {
        let finding = judge(
            &claim("He wrote \"testing proves the presence, not the absence of bugs\" long ago."),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Unsupported);
        assert_eq!(finding.reason(), &Reason::QuoteDiffers);
        assert!(finding.excerpt().is_some());
    }

    #[test]
    fn a_version_is_supported_by_the_page_naming_it_in_the_same_sentence() {
        let finding = judge(
            &claim("Linux 6.1 added initial support for Rust in the kernel tree."),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Supported);
    }

    #[test]
    fn a_login_wall_or_an_empty_page_is_unverifiable_not_wrong() {
        let wall = "Sign in to continue reading this article. ".repeat(12);
        let asked = claim("The queue handled 40% more writes than the mutex version under load.");
        for page in [wall.as_str(), "Loading…", ""] {
            let finding = judge(&asked, page);
            assert_eq!(finding.verdict(), Verdict::Unverifiable, "{page:?}");
            assert!(matches!(finding.reason(), Reason::PageUnreadable(_)));
        }
    }

    #[test]
    fn a_gate_phrase_deep_in_a_long_article_does_not_gate_it() {
        let long = format!(
            "{} {PAGE}",
            "A long article about queues and caches. ".repeat(120)
        );
        let tail = format!("{long} Readers who want more can sign in to continue to the forum.");
        assert!(assess_page(&tail).is_ok());
    }

    #[test]
    fn a_study_claim_needs_a_reader_and_shows_the_nearest_sentence() {
        let finding = judge(
            &claim("Studies show the lock-free queue handled more writes than the mutex."),
            PAGE,
        );
        assert_eq!(finding.verdict(), Verdict::Unverifiable);
        assert_eq!(finding.reason(), &Reason::NeedsReader);
        assert!(finding.excerpt().is_some());
    }

    #[test]
    fn a_reader_is_believed_only_when_its_quote_is_on_the_page() {
        let backed = Finding::from_reader(
            Verdict::Supported,
            Some("handled 40 percent more writes"),
            PAGE,
        );
        assert_eq!(backed.verdict(), Verdict::Supported);
        assert!(
            backed
                .excerpt()
                .expect("excerpt")
                .starts_with("Benchmarks in the paper")
        );
        let invented = Finding::from_reader(
            Verdict::Supported,
            Some("handled 90 percent more writes"),
            PAGE,
        );
        assert_eq!(invented.verdict(), Verdict::Unverifiable);
        assert_eq!(invented.reason(), &Reason::ReaderQuoteNotOnPage);
        let no_quote = Finding::from_reader(Verdict::Contradicted, None, PAGE);
        assert_eq!(no_quote.verdict(), Verdict::Unverifiable);
    }

    #[test]
    fn units_compare_by_meaning_not_spelling() {
        assert_eq!(figures_in("up 40%"), figures_in("up 40 percent"));
        assert_eq!(figures_in("10x faster"), figures_in("10 times faster"));
        assert_ne!(figures_in("12 ms"), figures_in("12 s"));
    }
}
