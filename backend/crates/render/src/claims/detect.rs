//! Which sentences state something a reader may want a source for, and what exactly they state.
//!
//! Cheap, deterministic rules only: a number with a unit, a date, a version, an appeal to "studies", a long quotation, an
//! absolute. The rules say a sentence *makes* a claim, never that it is true; checking is `claims::evidence`'s job.

use super::ClaimKind;

/// What one sentence claims: its main kind and every figure that makes it checkable.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Detected {
    pub kind: ClaimKind,
    pub figures: Vec<String>,
}

/// Shorter than this is a fragment ("Rust is 2x faster." is 18).
const MIN_SENTENCE_CHARS: usize = 12;

const UNITS: &[&str] = &[
    "%",
    "percent",
    "x",
    "×",
    "times",
    "fold",
    "ms",
    "µs",
    "us",
    "ns",
    "kb",
    "mb",
    "gb",
    "tb",
    "kib",
    "mib",
    "gib",
    "tib",
    "req/s",
    "ops/s",
    "rps",
    "qps",
    "fps",
    "hz",
    "khz",
    "mhz",
    "ghz",
    "gbps",
    "mbps",
    "kb/s",
    "mb/s",
    "cores",
    "threads",
    "users",
    "requests",
    "queries",
    "milliseconds",
    "microseconds",
    "nanoseconds",
];

const MONTHS: &[&str] = &[
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
];

const SHORT_MONTHS: &[&str] = &[
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
];

const DATE_LEADS: &[&str] = &[
    "in", "since", "by", "until", "during", "from", "circa", "around", "before", "after",
];

const STUDY_PHRASES: &[&str] = &[
    "studies show",
    "study shows",
    "studies suggest",
    "studies have found",
    "research shows",
    "research suggests",
    "research indicates",
    "research has shown",
    "according to a study",
    "according to a survey",
    "according to research",
    "according to experts",
    "a recent study",
    "a recent survey",
    "a survey found",
    "surveys show",
    "statistics show",
    "experts say",
    "experts agree",
    "scientists say",
    "it is well known",
    "it's well known",
    "it is widely known",
    "everyone knows",
    "has been proven",
    "evidence shows",
    "data shows",
];

const ABSOLUTES: &[&str] = &[
    "always",
    "never",
    "every single",
    "no one",
    "nobody",
    "the fastest",
    "the slowest",
    "the best",
    "the worst",
    "guaranteed",
    "impossible",
];

/// Words that end in a full stop without ending the sentence.
const ABBREVIATIONS: &[&str] = &[
    "e.g.", "i.e.", "vs.", "etc.", "et al.", "fig.", "approx.", "cf.", "no.", "dr.", "mr.", "mrs.",
    "ms.", "st.",
];

/// The sentences of a paragraph, cut after `.`, `!` or `?` followed by a space and a capital, digit or opening quote.
pub(super) fn sentences(text: &str) -> Vec<(usize, &str)> {
    let mut found = Vec::new();
    let mut start = 0;
    for (at, _) in text.match_indices(['.', '!', '?']) {
        let end = at + 1;
        let after = &text[end..];
        let next = after.trim_start();
        let opens_sentence = next.len() < after.len()
            && next.starts_with(|c: char| {
                c.is_uppercase() || c.is_ascii_digit() || matches!(c, '"' | '“' | '(' | '[')
            });
        if !opens_sentence {
            continue;
        }
        let word = text[start..end]
            .split_whitespace()
            .next_back()
            .unwrap_or("")
            .to_lowercase();
        if !ABBREVIATIONS.contains(&word.as_str()) {
            push_sentence(&mut found, text, start, end);
            start = end;
        }
    }
    if start < text.len() {
        push_sentence(&mut found, text, start, text.len());
    }
    found
}

/// Adds `text[start..end]` trimmed, with the byte offset where the trimmed sentence begins.
fn push_sentence<'a>(found: &mut Vec<(usize, &'a str)>, text: &'a str, start: usize, end: usize) {
    let raw = &text[start..end];
    let sentence = raw.trim();
    if !sentence.is_empty() {
        found.push((start + raw.len() - raw.trim_start().len(), sentence));
    }
}

/// What `sentence` claims, or `None` when it states nothing a reader would want sourced.
pub(super) fn detect(sentence: &str, quoted_paragraph: bool) -> Option<Detected> {
    let trimmed = sentence.trim();
    if trimmed.chars().count() < MIN_SENTENCE_CHARS || trimmed.ends_with('?') {
        return None;
    }
    let lowered = trimmed.to_lowercase();
    let tokens = tokens(trimmed);

    let quotation = quotation_in(trimmed, quoted_paragraph);
    let study = study_in(&lowered, &tokens);
    let versions = versions_in(&tokens);
    let dates = dates_in(&tokens);
    let numbers = numbers_in(&tokens);

    let (kind, mut figures) = if let Some(quote) = quotation {
        (ClaimKind::Quote, vec![quote])
    } else if let Some(phrase) = study {
        (ClaimKind::Study, vec![phrase])
    } else if !versions.is_empty() {
        (ClaimKind::Version, versions.clone())
    } else if !dates.is_empty() {
        (ClaimKind::Date, dates.clone())
    } else if !numbers.is_empty() {
        (ClaimKind::Number, numbers.clone())
    } else {
        (
            ClaimKind::Absolute,
            vec![first_phrase(&lowered, ABSOLUTES)?.to_owned()],
        )
    };
    if kind != ClaimKind::Quote {
        for extra in versions.into_iter().chain(dates).chain(numbers) {
            if !figures.contains(&extra) {
                figures.push(extra);
            }
        }
    }
    Some(Detected { kind, figures })
}

/// The first of `phrases` that stands in `lowered` as whole words. The sentence is walked once, trying the phrases where a
/// word starts: a search of its own for each phrase was a tenth of the time it takes to draw a post. `initials` has a bit for
/// each ASCII letter one of them starts with, which most words do not.
fn first_phrase<'a>(lowered: &str, phrases: &[&'a str]) -> Option<&'a str> {
    let initials = phrases.iter().fold(0_u128, |bits, phrase| {
        bits | bit_of(phrase.as_bytes()[0].into())
    });
    let mut found = phrases.len();
    let mut in_word = false;
    for (at, character) in lowered.char_indices() {
        let starts_word = !in_word;
        in_word = character.is_alphanumeric();
        if !(starts_word && in_word) || initials & bit_of(character) == 0 {
            continue;
        }
        let here = &lowered[at..];
        if let Some(earlier) = phrases[..found].iter().position(|phrase| {
            here.strip_prefix(phrase)
                .is_some_and(|after| !after.starts_with(char::is_alphanumeric))
        }) {
            found = earlier;
        }
    }
    phrases.get(found).copied()
}

/// The bit that stands for `character` in a set of ASCII characters; none for any other.
fn bit_of(character: char) -> u128 {
    1_u128.checked_shl(character.into()).unwrap_or(0)
}

/// Words with their edge punctuation trimmed, the way the rules read them; `%` and unit suffixes stay attached.
fn tokens(sentence: &str) -> Vec<&str> {
    sentence
        .split_whitespace()
        .map(|word| {
            word.trim_matches(|c: char| {
                matches!(
                    c,
                    '(' | ')'
                        | '['
                        | ']'
                        | ','
                        | ';'
                        | ':'
                        | '.'
                        | '"'
                        | '“'
                        | '”'
                        | '‘'
                        | '’'
                        | '!'
                        | '?'
                )
            })
        })
        .filter(|token| !token.is_empty())
        .collect()
}

fn numeric_prefix(token: &str) -> Option<(&str, &str)> {
    let trimmed = token.trim_start_matches(['$', '€', '£', '~', '≈']);
    let end = trimmed
        .char_indices()
        .find(|&(_, c)| !(c.is_ascii_digit() || c == '.' || c == ',' || c == '_'))
        .map_or(trimmed.len(), |(at, _)| at);
    let number = trimmed[..end].trim_end_matches(['.', ',']);
    (!number.is_empty() && number.chars().next().is_some_and(|c| c.is_ascii_digit()))
        .then_some((number, &trimmed[end..]))
}

fn numbers_in(tokens: &[&str]) -> Vec<String> {
    let mut found = Vec::new();
    for (index, token) in tokens.iter().enumerate() {
        if is_any(token, &["twice", "double", "triple", "half"])
            && tokens[index + 1..].iter().take(3).any(|word| {
                is_any(
                    word,
                    &["as", "faster", "slower", "smaller", "larger", "cheaper"],
                )
            })
        {
            found.push(token.to_lowercase());
            continue;
        }
        let currency = token.starts_with(['$', '€', '£']);
        let Some((number, suffix)) = numeric_prefix(token) else {
            continue;
        };
        if is_version_shaped(number) && !suffix.starts_with('%') {
            continue;
        }
        let suffix = suffix.to_lowercase();
        let next = tokens.get(index + 1).map(|word| word.to_lowercase());
        let has_unit = UNITS.contains(&suffix.as_str())
            || (suffix.is_empty() && next.as_deref().is_some_and(|word| UNITS.contains(&word)))
            || currency;
        if has_unit {
            found.push(if suffix.is_empty() && !currency {
                format!("{number} {}", next.unwrap_or_default())
            } else {
                (*token).to_owned()
            });
        }
    }
    found
}

/// `1.75`, `6.1.2`: two or more dot-separated numbers; a figure like `0.5` or `12.5` is a measurement, not a version.
fn is_version_shaped(number: &str) -> bool {
    number.split('.').count() >= 3
}

fn versions_in(tokens: &[&str]) -> Vec<String> {
    let mut found = Vec::new();
    for (index, token) in tokens.iter().enumerate() {
        let bare = token.trim_start_matches(['v', 'V']);
        let prefixed = bare.len() < token.len();
        let dotted = bare.contains('.')
            && bare.split('.').all(|part| {
                !part.is_empty() && part.chars().take_while(char::is_ascii_digit).count() > 0
            })
            && bare.chars().next().is_some_and(|c| c.is_ascii_digit());
        if !dotted {
            continue;
        }
        let previous = index.checked_sub(1).map(|at| tokens[at]);
        let named = previous.is_some_and(|word| {
            word.chars().next().is_some_and(char::is_uppercase)
                || matches!(
                    word.to_lowercase().as_str(),
                    "version" | "release" | "in" | "since" | "from" | "to" | "edition" | "v"
                )
        });
        let unit_follows = tokens
            .get(index + 1)
            .is_some_and(|word| UNITS.contains(&word.to_lowercase().as_str()));
        if (prefixed || named || is_version_shaped(bare.split(['-', '+']).next().unwrap_or(bare)))
            && !unit_follows
        {
            let figure = match previous {
                Some(word) if named && word.chars().next().is_some_and(char::is_uppercase) => {
                    format!("{word} {token}")
                }
                _ => (*token).to_owned(),
            };
            found.push(figure);
        }
    }
    found
}

fn dates_in(tokens: &[&str]) -> Vec<String> {
    let mut found = Vec::new();
    for (index, token) in tokens.iter().enumerate() {
        if is_iso_date(token) {
            found.push((*token).to_owned());
        } else if is_any(token, MONTHS) || is_any(token, SHORT_MONTHS) {
            let near_year = [index.checked_sub(1), Some(index + 1), Some(index + 2)]
                .into_iter()
                .flatten()
                .filter_map(|at| tokens.get(at))
                .find(|word| is_year(word));
            let near_day = [index.checked_sub(1), Some(index + 1)]
                .into_iter()
                .flatten()
                .filter_map(|at| tokens.get(at))
                .find(|word| is_day(word));
            // "May" alone is a verb; a month needs a year or a day beside it.
            if let Some(year) = near_year {
                found.push(format!("{token} {year}"));
            } else if let Some(day) = near_day {
                found.push(format!("{token} {day}"));
            }
        } else if is_year(token) {
            let lead = index.checked_sub(1).map_or("", |at| tokens[at]);
            if is_any(lead, DATE_LEADS) || is_any(lead, &["q1", "q2", "q3", "q4"]) {
                found.push((*token).to_owned());
            }
        }
    }
    found.dedup();
    found
}

/// Whether `word` is one of `words`, which are lower case, however it is cased.
fn is_any(word: &str, words: &[&str]) -> bool {
    words.iter().any(|known| word.eq_ignore_ascii_case(known))
}

fn is_year(word: &str) -> bool {
    word.len() == 4
        && word
            .parse::<u32>()
            .is_ok_and(|year| (1950..=2039).contains(&year))
}

fn is_day(word: &str) -> bool {
    let digits = word.trim_end_matches(|c: char| c.is_ascii_alphabetic());
    digits
        .parse::<u32>()
        .is_ok_and(|day| (1..=31).contains(&day))
        && word[digits.len()..].is_empty_or_ordinal()
}

trait OrdinalSuffix {
    fn is_empty_or_ordinal(&self) -> bool;
}

impl OrdinalSuffix for str {
    fn is_empty_or_ordinal(&self) -> bool {
        matches!(self, "" | "st" | "nd" | "rd" | "th")
    }
}

fn is_iso_date(word: &str) -> bool {
    if word.len() != "2026-01-31".len() {
        return false;
    }
    let parts: Vec<&str> = word.split('-').collect();
    parts.len() == 3
        && is_year(parts[0])
        && parts[1].len() == 2
        && parts[2].len() == 2
        && parts[1..]
            .iter()
            .all(|part| part.chars().all(|c| c.is_ascii_digit()))
}

fn study_in(lowered: &str, tokens: &[&str]) -> Option<String> {
    if let Some(phrase) = first_phrase(lowered, STUDY_PHRASES) {
        return Some(phrase.to_owned());
    }
    // "Zhang et al. (2022)" cites a paper by name.
    let at = tokens
        .iter()
        .position(|token| token.eq_ignore_ascii_case("et"))?;
    (tokens
        .get(at + 1)
        .is_some_and(|word| word.eq_ignore_ascii_case("al"))
        && at > 0)
        .then(|| format!("{} et al.", tokens[at - 1]))
}

/// A quotation of at least five words inside double quotes, or a whole quoted paragraph.
fn quotation_in(sentence: &str, quoted_paragraph: bool) -> Option<String> {
    if quoted_paragraph && sentence.split_whitespace().count() >= 5 {
        return Some(sentence.to_owned());
    }
    for (open, close) in [('"', '"'), ('“', '”')] {
        let mut rest = sentence;
        while let Some(start) = rest.find(open) {
            let after = &rest[start + open.len_utf8()..];
            let Some(end) = after.find(close) else { break };
            let quote = &after[..end];
            if quote.split_whitespace().count() >= 5 {
                return Some(quote.trim().to_owned());
            }
            rest = &after[end + close.len_utf8()..];
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kind_and_figures(sentence: &str) -> Option<(ClaimKind, Vec<String>)> {
        detect(sentence, false).map(|found| (found.kind, found.figures))
    }

    #[test]
    fn numbers_with_a_unit_are_claims_and_bare_numbers_are_not() {
        type Expected<'a> = Option<(ClaimKind, &'a [&'a str])>;
        let cases: [(&str, Expected); 9] = [
            (
                "The queue handled 40% more writes under load.",
                Some((ClaimKind::Number, &["40%"])),
            ),
            (
                "Latency dropped from 12 ms to 3 ms after the change.",
                Some((ClaimKind::Number, &["12 ms", "3 ms"])),
            ),
            (
                "That path is 10x slower than the cached one.",
                Some((ClaimKind::Number, &["10x"])),
            ),
            (
                "The new layout uses 2.5GB of memory at idle.",
                Some((ClaimKind::Number, &["2.5GB"])),
            ),
            (
                "It is twice as fast as the mutex version on four cores.",
                Some((ClaimKind::Number, &["twice"])),
            ),
            (
                "It cost us $4,000 in extra bandwidth last month.",
                Some((ClaimKind::Number, &["$4,000"])),
            ),
            (
                "We went through three designs before settling on this.",
                None,
            ),
            (
                "There are 12 chapters in the book and I read them all.",
                None,
            ),
            ("Is the queue really 40% faster than the old one?", None),
        ];
        for (sentence, expected) in cases {
            let found = kind_and_figures(sentence);
            match expected {
                Some((kind, figures)) => {
                    let (found_kind, found_figures) =
                        found.unwrap_or_else(|| panic!("no claim in {sentence}"));
                    assert_eq!(found_kind, kind, "{sentence}");
                    for figure in figures {
                        assert!(
                            found_figures.iter().any(|f| f == figure),
                            "{sentence}: {found_figures:?}"
                        );
                    }
                }
                None => assert!(found.is_none(), "{sentence}: {found:?}"),
            }
        }
    }

    #[test]
    fn versions_need_a_name_a_prefix_or_three_parts() {
        let cases = [
            ("Linux 6.1 added support for Rust in the kernel tree.", true),
            ("The fix landed in tokio v1.38 for every platform.", true),
            ("Anything below 2.4.1 has the bug we describe here.", true),
            (
                "The ratio settles around 3.14 once the cache warms up.",
                false,
            ),
            ("Rust 1.75 stabilised async functions in traits.", true),
        ];
        for (sentence, is_version) in cases {
            let kind = detect(sentence, false).map(|found| found.kind);
            assert_eq!(
                kind == Some(ClaimKind::Version),
                is_version,
                "{sentence}: {kind:?}"
            );
        }
    }

    #[test]
    fn dates_are_a_year_after_a_lead_word_or_a_month_with_a_year_or_day() {
        let cases: [(&str, bool); 8] = [
            (
                "The protocol was published in 2019 and revised later.",
                true,
            ),
            ("It has been stable since March 2021 for every user.", true),
            ("We shipped the migration on 5 May and nothing broke.", true),
            (
                "The release went out on 2024-03-09 as planned for us.",
                true,
            ),
            (
                "The model scored 2019 points on the leaderboard run.",
                false,
            ),
            ("This may work if you configure the cache correctly.", false),
            ("Q3 2022 was the quarter the queue finally held up.", true),
            ("A year is a long time to wait for this one fix.", false),
        ];
        for (sentence, is_date) in cases {
            let kind = detect(sentence, false).map(|found| found.kind);
            assert_eq!(
                kind == Some(ClaimKind::Date),
                is_date,
                "{sentence}: {kind:?}"
            );
        }
    }

    #[test]
    fn studies_and_author_year_citations_need_a_source() {
        for sentence in [
            "Studies show that most queues fail under contention.",
            "According to a survey, most teams never read the manual.",
            "Zhang et al. (2022) found the same pattern at scale.",
            "It is well known that locks hurt tail latency badly.",
        ] {
            assert_eq!(
                detect(sentence, false).map(|found| found.kind),
                Some(ClaimKind::Study),
                "{sentence}"
            );
        }
    }

    #[test]
    fn a_quotation_of_five_words_is_a_claim_and_a_short_phrase_is_not() {
        let long =
            "Dijkstra wrote \"testing shows the presence, not the absence of bugs\" in 1969.";
        assert_eq!(
            detect(long, false).map(|found| found.kind),
            Some(ClaimKind::Quote)
        );
        let short = "We call this the \"hot path\" throughout the rest of the post.";
        assert_eq!(detect(short, false), None);
        assert_eq!(
            detect(
                "Premature optimisation is the root of all evil in programming.",
                true
            )
            .map(|found| found.kind),
            Some(ClaimKind::Quote)
        );
    }

    #[test]
    fn an_absolute_is_a_claim_only_when_nothing_stronger_is_in_the_sentence() {
        let found = detect(
            "A lock-free queue never blocks a producer in practice.",
            false,
        )
        .expect("claim");
        assert_eq!(found.kind, ClaimKind::Absolute);
        assert_eq!(found.figures, ["never"]);
        assert!(detect("Nevertheless the idea of a queue is rather simple.", false).is_none());
    }

    #[test]
    fn sentences_are_not_cut_at_abbreviations_or_decimals() {
        let parts: Vec<&str> = sentences(
            "Use a queue, e.g. a ring buffer. Rust 1.75 added it. It is 3.5 times faster!",
        )
        .into_iter()
        .map(|(_, sentence)| sentence)
        .collect();
        assert_eq!(
            parts,
            [
                "Use a queue, e.g. a ring buffer.",
                "Rust 1.75 added it.",
                "It is 3.5 times faster!"
            ]
        );
    }
}
