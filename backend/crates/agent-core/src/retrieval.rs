//! The pure half of finding what was written (docs/AGENT-PLAN.md §9): merging rankings, cutting a page into passages and
//! choosing the one that answers a question. The rankings come from a store (`agent_ports::stores::PageIndex`).

use std::collections::BTreeSet;

/// The usual constant of reciprocal rank fusion: high enough that the first place of one list does not beat a good place in
/// both.
const FUSION_K: f64 = 60.0;

/// The longest passage handed to the model. A section longer than this is cut into several, all under the same anchor.
pub const PASSAGE_MAX_CHARS: usize = 900;

/// Several rankings, best first, as one ranking: reciprocal rank fusion. An item ranked well by both lists beats one ranked
/// first by only one, and no list's raw scores (hit counts, distances) are compared with another's. An item counts once per
/// list, at its best place.
pub fn fuse<T: Clone + PartialEq>(rankings: &[&[T]]) -> Vec<T> {
    let mut scores: Vec<(T, f64)> = Vec::new();
    for ranking in rankings {
        for (place, item) in ranking.iter().enumerate() {
            if ranking[..place].contains(item) {
                continue;
            }
            let share = 1.0 / (FUSION_K + place as f64 + 1.0);
            match scores.iter_mut().find(|(known, _)| known == item) {
                Some((_, total)) => *total += share,
                None => scores.push((item.clone(), share)),
            }
        }
    }
    // The sort is stable, so equal scores keep the order they were first seen in.
    scores.sort_by(|a, b| b.1.total_cmp(&a.1));
    scores.into_iter().map(|(item, _)| item).collect()
}

/// A stretch of a page a reader can be sent to: the heading it sits under, if any, and its words.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Section {
    /// The heading's `id` on the page; `None` for what comes before the first heading.
    pub anchor: Option<String>,
    /// The heading's words.
    pub heading: Option<String>,
    /// What is written under it.
    pub text: String,
}

impl Section {
    /// This section as passages of at most `max` characters, cut between words.
    pub fn passages(self, max: usize) -> Vec<Section> {
        let Section {
            anchor,
            heading,
            text,
        } = self;
        let mut pieces: Vec<String> = Vec::new();
        let mut piece = String::new();
        let mut length = 0;
        for word in text.split_whitespace() {
            let word_length = word.chars().count();
            if length > 0 && length + 1 + word_length > max {
                pieces.push(std::mem::take(&mut piece));
                length = 0;
            }
            if length > 0 {
                piece.push(' ');
                length += 1;
            }
            // A single "word" longer than a passage (a pasted token) is cut rather than let through whole.
            piece.extend(word.chars().take(max));
            length += word_length.min(max);
        }
        if !piece.is_empty() {
            pieces.push(piece);
        }
        pieces
            .into_iter()
            .map(|text| Section {
                anchor: anchor.clone(),
                heading: heading.clone(),
                text,
            })
            .collect()
    }
}

/// Words of a question that say something: three or more letters or digits, without the commonest English words, each
/// cut to its stem.
pub fn query_terms(question: &str) -> Vec<String> {
    const COMMON: &[&str] = &[
        "the", "and", "for", "are", "but", "not", "you", "your", "with", "how", "why", "what",
        "when", "where", "which", "who", "does", "did", "can", "could", "would", "should", "this",
        "that", "these", "those", "there", "their", "they", "them", "its", "was", "were", "has",
        "have", "had", "from", "into", "about", "any", "all", "one", "use", "used", "using", "get",
        "make", "made",
    ];
    let mut terms: Vec<String> = Vec::new();
    for word in words(question) {
        if word.chars().count() < 3 || COMMON.contains(&word.as_str()) {
            continue;
        }
        let term = stem(&word);
        if !terms.contains(&term) {
            terms.push(term);
        }
    }
    terms
}

/// Every word of a text, cut to its stem as [`query_terms`] cuts a question's.
pub fn stems(text: &str) -> Vec<String> {
    words(text).map(|word| stem(&word)).collect()
}

fn words(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
}

/// A rough English stem, enough to meet "spill", "spills" and "spilling" in the same place. Postgres stems properly, but
/// only to find the page; this runs over the passages of the few pages found. Both sides go through it, so an odd stem
/// still matches itself.
fn stem(word: &str) -> String {
    let mut stem = ["ing", "ed", "es", "s"]
        .iter()
        .find_map(|ending| word.strip_suffix(ending))
        .filter(|cut| cut.len() >= 3)
        .unwrap_or(word);
    if stem.len() > 3 {
        stem = stem.strip_suffix('e').unwrap_or(stem);
    }
    let mut stem = stem.to_owned();
    let mut last = stem.chars().rev();
    if stem.len() > 3 && last.next() == last.next() {
        stem.pop();
    }
    stem
}

/// The stems of a passage's words, those of its heading counted [`HEADING_WEIGHT`] times: a heading says what the passage
/// is about.
fn stems_of(passage: &Section) -> Vec<String> {
    let heading = passage.heading.as_deref().unwrap_or_default();
    std::iter::repeat_n(heading, HEADING_WEIGHT)
        .flat_map(words)
        .chain(words(&passage.text))
        .map(|word| stem(&word))
        .collect()
}

const HEADING_WEIGHT: usize = 3;
/// The usual BM25 constants: how quickly repeats of a word stop counting, and how much a long passage is marked down.
const BM25_K: f64 = 1.2;
const BM25_B: f64 = 0.75;

/// BM25 of each passage for the terms, the page's own passages being the collection: a word every passage holds says
/// little about where the answer is.
fn term_scores(passages: &[Vec<String>], terms: &[String]) -> Vec<f64> {
    let count = passages.len() as f64;
    let average = passages.iter().map(Vec::len).sum::<usize>() as f64 / count.max(1.0);
    let mut scores = vec![0.0; passages.len()];
    for term in terms {
        let frequencies: Vec<usize> = passages
            .iter()
            .map(|stems| stems.iter().filter(|s| *s == term).count())
            .collect();
        let holding = frequencies.iter().filter(|f| **f > 0).count() as f64;
        let rarity = (1.0 + (count - holding + 0.5) / (holding + 0.5)).ln();
        for ((score, frequency), stems) in scores.iter_mut().zip(frequencies).zip(passages) {
            let frequency = frequency as f64;
            let length = 1.0 - BM25_B + BM25_B * stems.len() as f64 / average.max(1.0);
            *score += rarity * frequency * (BM25_K + 1.0) / (frequency + BM25_K * length);
        }
    }
    scores
}

/// The passage that best answers the question. `near` is the stored chunk whose meaning was closest, when meaning search
/// found the page: the passage sharing most of its words wins, so the answer comes from the part that matched. Without it,
/// or on a tie, the passage that scores best for the question's words wins, and then the earliest.
pub fn best_passage<'a>(
    passages: &'a [Section],
    terms: &[String],
    near: Option<&str>,
) -> Option<&'a Section> {
    let chunk: Option<BTreeSet<String>> = near.map(|text| words(text).map(|w| stem(&w)).collect());
    let stems: Vec<Vec<String>> = passages.iter().map(stems_of).collect();
    let scores = term_scores(&stems, terms);
    let likeness = |index: usize| {
        chunk.as_ref().map_or(0, |chunk| {
            let held: BTreeSet<&String> = stems[index].iter().collect();
            let shared = held.iter().filter(|s| chunk.contains(**s)).count();
            // Shared words over all words of both (Jaccard): a long passage does not win by holding everything.
            shared * 1000 / (held.len() + chunk.len() - shared).max(1)
        })
    };
    let mut best: Option<(usize, usize, f64)> = None;
    for (index, score) in scores.iter().enumerate() {
        let like = likeness(index);
        if best.is_none_or(|(_, l, s)| (like, *score) > (l, s)) {
            best = Some((index, like, *score));
        }
    }
    best.map(|(index, ..)| &passages[index])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn passage(heading: &str, text: &str) -> Section {
        Section {
            anchor: Some(heading.to_lowercase()),
            heading: Some(heading.to_owned()),
            text: text.to_owned(),
        }
    }

    #[test]
    fn an_item_ranked_by_both_lists_beats_the_first_of_only_one() {
        let fused = fuse(&[&["only-words", "both"], &["only-meaning", "both"]]);

        assert_eq!(fused, ["both", "only-words", "only-meaning"]);
        assert!(fuse::<&str>(&[]).is_empty());
    }

    #[test]
    fn an_item_listed_twice_counts_once_at_its_best_place() {
        let fused = fuse(&[&["a", "b", "b", "b"], &["c"]]);

        assert_eq!(fused, ["a", "c", "b"]);
    }

    #[test]
    fn a_long_section_is_cut_between_words_under_the_same_anchor() {
        let passages = passage("Retries", "alpha beta gamma delta").passages(11);

        let texts: Vec<&str> = passages.iter().map(|p| p.text.as_str()).collect();
        assert_eq!(texts, ["alpha beta", "gamma delta"]);
        assert!(
            passages
                .iter()
                .all(|p| p.anchor.as_deref() == Some("retries"))
        );
    }

    #[test]
    fn a_word_longer_than_a_passage_is_cut_off() {
        let passages = passage("Keys", &"x".repeat(50)).passages(10);

        assert_eq!(passages[0].text, "x".repeat(10));
    }

    #[test]
    fn common_words_are_not_terms() {
        assert_eq!(
            query_terms("How do you retry the queues, and why?"),
            ["retry", "queu"]
        );
    }

    #[test]
    fn forms_of_one_word_meet_in_one_stem() {
        for forms in [
            ["spill", "spilled", "spilling"],
            ["cache", "caches", "cached"],
        ] {
            let stems: BTreeSet<String> = forms.iter().map(|w| stem(w)).collect();
            assert_eq!(stems.len(), 1, "{forms:?} gave {stems:?}");
        }
    }

    #[test]
    fn a_word_every_passage_holds_counts_for_less_than_a_rare_one() {
        let passages = [
            passage("Intro", "Queue, queue, queue."),
            passage("Order", "The queue keeps its order."),
            passage("Poison", "A poisoned message blocks the queue."),
        ];

        let best = best_passage(&passages, &query_terms("poisoned queue"), None).expect("one");

        assert_eq!(best.heading.as_deref(), Some("Poison"));
    }

    #[test]
    fn the_passage_with_most_of_the_question_wins_and_a_tie_goes_to_the_earliest() {
        let passages = [
            passage("Intro", "A queue."),
            passage("Retries", "Each queue retry waits longer."),
            passage("Again", "A queue retry, once more."),
        ];

        let best = best_passage(&passages, &query_terms("queue retry"), None).expect("one");

        assert_eq!(best.heading.as_deref(), Some("Retries"));
    }

    #[test]
    fn the_chunk_that_matched_by_meaning_decides_over_the_words() {
        let passages = [
            passage("Words", "retry retry queue"),
            passage("Meaning", "Back off exponentially before asking again."),
        ];

        let best = best_passage(
            &passages,
            &query_terms("retry queue"),
            Some("## Meaning\nBack off exponentially before asking again."),
        )
        .expect("one");

        assert_eq!(best.heading.as_deref(), Some("Meaning"));
    }
}
