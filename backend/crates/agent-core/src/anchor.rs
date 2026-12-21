//! Text-quote anchors (docs/AGENT-PLAN.md §39, as in W3C annotations): a passage is remembered by its words and a
//! little text either side, never by a position, so editing elsewhere cannot move it. The host stores the anchor with
//! whatever it ties to the passage; [`locate_quote`] finds the passage again in the current text, even after it moved or
//! was lightly edited, and says so when it is gone rather than guessing.
//!
//! The frontend has the same algorithm in TypeScript (`lib/textQuote.ts`) because the editing surface has no round trip
//! to make. Both run the cases in `contract/text-quote-cases.json`, so they cannot drift apart. Texts are handled as
//! UTF-16 code units and offsets are in code units, which is what a JavaScript string index is.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

/// Longest quote an anchor keeps, in UTF-16 code units (characters outside the basic plane count twice).
pub const QUOTE_MAX: usize = 300;
/// Longest prefix or suffix an anchor keeps, in the same units.
pub const CONTEXT_MAX: usize = 80;
/// How much text before and after a passage is kept to tell repeats apart.
const CONTEXT_UNITS: usize = 32;
/// A passage that was lightly edited (a typo fixed, a word swapped) still counts when this much of it survives.
const FUZZY_THRESHOLD: f64 = 0.82;

/// A passage named by its words: the exact text with whitespace folded to single spaces, and a little text either side.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextQuote {
    /// The passage itself.
    pub quote: String,
    /// The text just before it, to tell repeats apart.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prefix: Option<String>,
    /// The text just after it, to tell repeats apart.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suffix: Option<String>,
}

/// Where an anchor sits: the block and the range in that block's own text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Located {
    /// Index into the blocks that were searched.
    pub block: usize,
    /// First UTF-16 code unit of the passage in the block's original text.
    pub start: usize,
    /// One past the last code unit of the passage.
    pub end: usize,
    /// `false` when the words were edited a little and the nearest passage was taken instead.
    pub exact: bool,
}

/// The same set JavaScript's `\s` matches, so offsets agree with the frontend's.
fn is_space(unit: u16) -> bool {
    matches!(
        unit,
        0x09..=0x0d | 0x20 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000 | 0xfeff
    )
}

const SPACE: u16 = 0x20;

fn units(text: &str) -> Vec<u16> {
    text.encode_utf16().collect()
}

fn text_of(units: &[u16]) -> String {
    String::from_utf16_lossy(units)
}

/// Whitespace runs folded to one space, and for each unit of the result where it came from in the original.
struct Folded {
    text: Vec<u16>,
    origin: Vec<usize>,
}

fn fold_spaces(text: &[u16]) -> Folded {
    let mut folded = Folded {
        text: Vec::with_capacity(text.len()),
        origin: Vec::with_capacity(text.len()),
    };
    let mut pending_space = false;
    for (at, &unit) in text.iter().enumerate() {
        if is_space(unit) {
            pending_space = !folded.text.is_empty();
            continue;
        }
        if pending_space {
            folded.text.push(SPACE);
            folded.origin.push(at - 1);
            pending_space = false;
        }
        folded.text.push(unit);
        folded.origin.push(at);
    }
    folded
}

fn is_high_surrogate(unit: u16) -> bool {
    (0xd800..0xdc00).contains(&unit)
}

fn is_low_surrogate(unit: u16) -> bool {
    (0xdc00..0xe000).contains(&unit)
}

/// The first `max` units, never ending in half of a surrogate pair.
fn head(text: &[u16], max: usize) -> &[u16] {
    let mut end = text.len().min(max);
    if end > 0 && end < text.len() && is_high_surrogate(text[end - 1]) {
        end -= 1;
    }
    &text[..end]
}

/// The last `max` units, never starting with half of a surrogate pair.
fn tail(text: &[u16], max: usize) -> &[u16] {
    let mut start = text.len().saturating_sub(max);
    if start > 0 && start < text.len() && is_low_surrogate(text[start]) {
        start += 1;
    }
    &text[start..]
}

fn slice(text: &[u16], start: usize, end: usize) -> &[u16] {
    let end = end.min(text.len());
    &text[start.min(end)..end]
}

/// The anchor for `text[start..end]` (UTF-16 offsets), or `None` when that is blank.
pub fn anchor_for(text: &str, start: usize, end: usize) -> Option<TextQuote> {
    let text = units(text);
    let quote = fold_spaces(slice(&text, start, end)).text;
    if quote.is_empty() {
        return None;
    }
    let context = |from: usize, to: usize| fold_spaces(slice(&text, from, to)).text;
    let prefix = context(start.saturating_sub(CONTEXT_UNITS), start);
    let suffix = context(end, end.saturating_add(CONTEXT_UNITS));
    Some(TextQuote {
        quote: text_of(head(&quote, QUOTE_MAX)),
        prefix: (!prefix.is_empty()).then(|| text_of(tail(&prefix, CONTEXT_MAX))),
        suffix: (!suffix.is_empty()).then(|| text_of(head(&suffix, CONTEXT_MAX))),
    })
}

fn occurrences(haystack: &[u16], needle: &[u16]) -> Vec<usize> {
    if needle.is_empty() || needle.len() > haystack.len() {
        return Vec::new();
    }
    (0..=haystack.len() - needle.len())
        .filter(|&at| haystack[at..at + needle.len()] == *needle)
        .collect()
}

/// How many units of `expected` match the end of `actual` (for a prefix), or the start (for a suffix).
fn agreement(expected: Option<&str>, actual: &[u16], from_end: bool) -> usize {
    let Some(expected) = expected else { return 0 };
    let expected = units(expected);
    let shared = expected.len().min(actual.len());
    (0..shared)
        .take_while(|&n| {
            if from_end {
                expected[expected.len() - 1 - n] == actual[actual.len() - 1 - n]
            } else {
                expected[n] == actual[n]
            }
        })
        .count()
}

fn bigrams(text: &[u16]) -> HashMap<(u16, u16), usize> {
    let mut counts = HashMap::new();
    for pair in text.windows(2) {
        *counts.entry((pair[0], pair[1])).or_insert(0) += 1;
    }
    counts
}

fn similarity_of(a: &[u16], b: &[u16]) -> f64 {
    if a == b {
        return 1.0;
    }
    if a.len() < 2 || b.len() < 2 {
        return 0.0;
    }
    let right = bigrams(b);
    let shared: usize = bigrams(a)
        .into_iter()
        .map(|(pair, count)| count.min(right.get(&pair).copied().unwrap_or(0)))
        .sum();
    (2 * shared) as f64 / ((a.len() - 1) + (b.len() - 1)) as f64
}

/// Sørensen–Dice similarity of two texts' character pairs: 1 for the same text, near 0 for unrelated ones.
pub fn similarity(a: &str, b: &str) -> f64 {
    similarity_of(&units(a), &units(b))
}

fn lowercase(text: &[u16]) -> Vec<u16> {
    text_of(text).to_lowercase().encode_utf16().collect()
}

/// The words of a block with where each starts and ends, for sliding a window the length of the quote over it.
fn word_spans(text: &[u16]) -> Vec<(usize, usize)> {
    let mut spans = Vec::new();
    let mut word_start = None;
    for (at, &unit) in text.iter().enumerate() {
        match (is_space(unit), word_start) {
            (false, None) => word_start = Some(at),
            (true, Some(start)) => {
                spans.push((start, at));
                word_start = None;
            }
            _ => {}
        }
    }
    if let Some(start) = word_start {
        spans.push((start, text.len()));
    }
    spans
}

struct Near {
    start: usize,
    end: usize,
    score: f64,
}

fn fuzzy_in(text: &[u16], quote: &[u16], lowered_quote: &[u16]) -> Option<Near> {
    let spans = word_spans(text);
    let wanted = quote.iter().filter(|&&unit| unit == SPACE).count() + 1;
    let mut best: Option<Near> = None;
    for size in wanted.saturating_sub(2).max(1)..=wanted + 2 {
        for first in 0..(spans.len() + 1).saturating_sub(size) {
            let start = spans[first].0;
            let end = spans[first + size - 1].1;
            // Cheap length gate before comparing: a window much shorter or longer cannot be the same passage.
            let length_gap = (end - start).abs_diff(quote.len()) as f64;
            if length_gap > quote.len() as f64 * 0.3 + 4.0 {
                continue;
            }
            let score = similarity_of(&lowercase(&text[start..end]), lowered_quote);
            if score >= FUZZY_THRESHOLD && best.as_ref().is_none_or(|b| score > b.score) {
                best = Some(Near { start, end, score });
            }
        }
    }
    best
}

/// Finds an anchor again, given each block's text (blocks are searched independently; a passage never spans two).
/// The exact words win, the prefix and suffix choosing between repeats and the first of equals taken; if the words
/// are gone, a lightly edited version is accepted; otherwise `None`: the passage no longer exists and the caller
/// must say so rather than guess. Offsets are in the block's original text, not the whitespace-folded one.
pub fn locate_quote<B: AsRef<str>>(blocks: &[B], anchor: &TextQuote) -> Option<Located> {
    let quote = fold_spaces(&units(&anchor.quote)).text;
    if quote.is_empty() {
        return None;
    }
    let folded: Vec<Folded> = blocks
        .iter()
        .map(|block| fold_spaces(&units(block.as_ref())))
        .collect();

    let mut best: Option<(usize, usize, usize)> = None;
    for (block, Folded { text, .. }) in folded.iter().enumerate() {
        for at in occurrences(text, &quote) {
            let before = trim_spaces_end(&text[..at]);
            let after = trim_spaces_start(&text[at + quote.len()..]);
            let score = agreement(anchor.prefix.as_deref(), before, true)
                + agreement(anchor.suffix.as_deref(), after, false);
            if best.is_none_or(|(_, _, top)| score > top) {
                best = Some((block, at, score));
            }
        }
    }
    if let Some((block, at, _)) = best {
        let origin = &folded[block].origin;
        return Some(Located {
            block,
            start: origin[at],
            end: origin[at + quote.len() - 1] + 1,
            exact: true,
        });
    }

    let lowered_quote = lowercase(&quote);
    let mut nearest: Option<(usize, Near)> = None;
    for (block, Folded { text, .. }) in folded.iter().enumerate() {
        if let Some(hit) = fuzzy_in(text, &quote, &lowered_quote)
            && nearest
                .as_ref()
                .is_none_or(|(_, top)| hit.score > top.score)
        {
            nearest = Some((block, hit));
        }
    }
    let (block, near) = nearest?;
    let origin = &folded[block].origin;
    Some(Located {
        block,
        start: origin[near.start],
        end: origin[near.end - 1] + 1,
        exact: false,
    })
}

// Folded text has no whitespace but the single spaces between words, so trimming is trimming spaces.
fn trim_spaces_end(text: &[u16]) -> &[u16] {
    let kept = text
        .iter()
        .rposition(|&unit| unit != SPACE)
        .map_or(0, |at| at + 1);
    &text[..kept]
}

fn trim_spaces_start(text: &[u16]) -> &[u16] {
    let skipped = text
        .iter()
        .position(|&unit| unit != SPACE)
        .unwrap_or(text.len());
    &text[skipped..]
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn cases() -> Value {
        serde_json::from_str(include_str!("../contract/text-quote-cases.json"))
            .expect("the shared cases are JSON")
    }

    fn quote_of(value: &Value) -> Option<TextQuote> {
        (!value.is_null()).then(|| serde_json::from_value(value.clone()).expect("an anchor"))
    }

    #[test]
    fn anchors_agree_with_the_shared_cases() {
        for case in cases()["anchor_for"].as_array().expect("cases") {
            let text = case["text"].as_str().expect("text");
            let start = case["start"].as_u64().expect("start") as usize;
            let end = case["end"].as_u64().expect("end") as usize;
            assert_eq!(
                anchor_for(text, start, end),
                quote_of(&case["expect"]),
                "{}",
                case["name"]
            );
        }
    }

    #[test]
    fn lookups_agree_with_the_shared_cases() {
        for case in cases()["locate"].as_array().expect("cases") {
            let blocks: Vec<&str> = case["blocks"]
                .as_array()
                .expect("blocks")
                .iter()
                .map(|block| block.as_str().expect("block"))
                .collect();
            let anchor = quote_of(&case["anchor"]).expect("an anchor");
            let expected = &case["expect"];
            let found = locate_quote(&blocks, &anchor);
            match (found, expected.is_null()) {
                (None, true) => {}
                (Some(found), false) => assert_eq!(
                    (found.block, found.start, found.end, found.exact),
                    (
                        expected["block"].as_u64().expect("block") as usize,
                        expected["start"].as_u64().expect("start") as usize,
                        expected["end"].as_u64().expect("end") as usize,
                        expected["exact"].as_bool().expect("exact"),
                    ),
                    "{}",
                    case["name"]
                ),
                (found, _) => panic!("{}: got {found:?}, wanted {expected}", case["name"]),
            }
        }
    }

    #[test]
    fn a_cut_never_leaves_half_of_a_surrogate_pair() {
        let rocket = units("ab🚀cd");
        assert_eq!(text_of(head(&rocket, 3)), "ab");
        assert_eq!(text_of(tail(&rocket, 3)), "cd");
    }

    proptest::proptest! {
        #[test]
        fn an_anchor_made_from_a_passage_finds_that_passage_again(
            text in "[a-z ,.\\n]{1,200}",
            from in 0usize..200,
            len in 1usize..80,
        ) {
            if let Some(anchor) = anchor_for(&text, from, from + len) {
                let found = locate_quote(&[text.as_str()], &anchor).expect("the passage is in its own text");
                proptest::prop_assert!(found.exact);
                let words = fold_spaces(&units(&text[found.start..found.end])).text;
                proptest::prop_assert_eq!(text_of(&words), anchor.quote);
            }
        }
    }

    #[test]
    fn identical_text_scores_one_and_unrelated_text_low() {
        assert_eq!(similarity("abcdef", "abcdef"), 1.0);
        assert!(similarity("hazard pointers", "queue tagging scheme") < 0.3);
    }
}
