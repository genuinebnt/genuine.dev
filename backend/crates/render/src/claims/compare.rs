//! Finding the claims of one post that may contradict a claim of another (docs/AGENT-PLAN.md §34 W5).
//!
//! A pair is a *candidate* when both sentences are about the same thing (they share enough subject words) and give
//! a different figure in the same unit: "handled 40% more writes" against "handled 70% more writes". That is cheap and
//! deliberately generous; whether the two really disagree ("with 4 producers" against "with 8") is for a reader, so a
//! candidate is only ever shown with both sentences, never reported as a fact.

use super::evidence::{figures_in, word_set};
use super::{Claim, normalise};

/// Subject words two sentences must share to be about the same thing.
const MIN_SHARED_WORDS: usize = 3;
/// The share of the shorter sentence's subject words the other must also have, so a long sentence that merely
/// mentions a short one's words does not count.
const MIN_SHARED_FRACTION: f64 = 0.5;

/// One of `mine` and one of `theirs` that may disagree, by their positions in the slices given to [`candidates`].
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Candidate {
    pub mine: usize,
    pub theirs: usize,
    /// The share of subject words in common, 0 to 1: higher is more likely the same statement.
    pub similarity: f64,
}

/// Pairs of claims that share a subject and differ in a figure of the same unit, most similar first, at most `limit`.
pub fn candidates(mine: &[Claim], theirs: &[Claim], limit: usize) -> Vec<Candidate> {
    let mine_profiles: Vec<Profile> = mine.iter().map(Profile::of).collect();
    let their_profiles: Vec<Profile> = theirs.iter().map(Profile::of).collect();
    let mut found = Vec::new();
    for (mine_at, mine_profile) in mine_profiles.iter().enumerate() {
        for (theirs_at, their_profile) in their_profiles.iter().enumerate() {
            if let Some(similarity) = mine_profile.disagrees_with(their_profile) {
                found.push(Candidate {
                    mine: mine_at,
                    theirs: theirs_at,
                    similarity,
                });
            }
        }
    }
    found.sort_by(|a, b| {
        b.similarity
            .total_cmp(&a.similarity)
            .then(a.mine.cmp(&b.mine))
            .then(a.theirs.cmp(&b.theirs))
    });
    found.truncate(limit);
    found
}

/// What a claim is about and the figures it gives, worked out once per claim.
struct Profile {
    subject: Vec<String>,
    /// Every figure that can be compared across posts, in a unit shared by all its multiples.
    figures: Vec<Measured>,
    /// The sentence with every number blanked, to recognise the same sentence with a figure changed.
    wording: String,
}

impl Profile {
    fn of(claim: &Claim) -> Self {
        let figures = figures_in(&claim.text)
            .into_iter()
            // A bare count ("3 reasons", "step 2") is not a measurement; comparing them would flag everything.
            .filter(|figure| figure.unit != "count")
            .filter_map(|figure| Measured::of(&figure.unit, &figure.number))
            .collect();
        Self {
            subject: word_set(&claim.text),
            figures,
            wording: wording_of(&claim.text),
        }
    }

    /// The subject similarity when both are about the same thing and give a different figure in the same unit. One
    /// figure in common usually means the two describe the same result, so it clears the pair, unless the sentences
    /// are word for word the same: then the changed figure is the only difference there is.
    fn disagrees_with(&self, other: &Profile) -> Option<f64> {
        let similarity = self.similarity(other)?;
        let differs = self.figures.iter().any(|figure| {
            let theirs: Vec<&Measured> = other
                .figures
                .iter()
                .filter(|other_figure| other_figure.unit == figure.unit)
                .collect();
            !theirs.is_empty() && !theirs.contains(&figure)
        });
        let agrees_somewhere = self
            .figures
            .iter()
            .any(|figure| other.figures.contains(figure));
        (differs && (!agrees_somewhere || self.wording == other.wording)).then_some(similarity)
    }

    fn similarity(&self, other: &Profile) -> Option<f64> {
        let shared = self
            .subject
            .iter()
            .filter(|word| other.subject.contains(word))
            .count();
        let shorter = self.subject.len().min(other.subject.len());
        if shared < MIN_SHARED_WORDS || shorter == 0 {
            return None;
        }
        let fraction = shared as f64 / shorter as f64;
        (fraction >= MIN_SHARED_FRACTION).then_some(fraction)
    }
}

fn wording_of(text: &str) -> String {
    let normalised = normalise(text);
    let mut words: Vec<&str> = normalised
        .split_whitespace()
        .map(|word| {
            if word.contains(|c: char| c.is_ascii_digit()) {
                "#"
            } else {
                word
            }
        })
        .collect();
    // "1.8" is two words by now and "7" is one; both are one number.
    words.dedup_by(|next, previous| *next == "#" && *previous == "#");
    words.join(" ")
}

/// A figure in the base unit of its kind, so `2 GB` and `2048 MB` are the same amount.
#[derive(Debug, Clone)]
struct Measured {
    unit: String,
    amount: f64,
}

impl PartialEq for Measured {
    /// Equal within rounding: `0.1 s` and `100 ms` differ by float noise only.
    fn eq(&self, other: &Self) -> bool {
        self.unit == other.unit
            && (self.amount - other.amount).abs()
                <= 1e-9 * self.amount.abs().max(other.amount.abs())
    }
}

impl Measured {
    fn of(unit: &str, number: &str) -> Option<Self> {
        let value: f64 = number.parse().ok()?;
        let (unit, factor) = match unit {
            "kb" => ("bytes", 1e3),
            "mb" => ("bytes", 1e6),
            "gb" => ("bytes", 1e9),
            "tb" => ("bytes", 1e12),
            "kib" => ("bytes", 1024.0),
            "mib" => ("bytes", 1024.0 * 1024.0),
            "gib" => ("bytes", 1024.0 * 1024.0 * 1024.0),
            "tib" => ("bytes", 1024.0 * 1024.0 * 1024.0 * 1024.0),
            "ns" => ("seconds", 1e-9),
            "us" | "µs" => ("seconds", 1e-6),
            "ms" => ("seconds", 1e-3),
            "s" | "seconds" => ("seconds", 1.0),
            "minutes" => ("seconds", 60.0),
            "hours" => ("seconds", 3600.0),
            other => (other, 1.0),
        };
        Some(Self {
            unit: unit.to_owned(),
            amount: value * factor,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::claims::extract;

    fn claims(markdown: &str) -> Vec<Claim> {
        extract(markdown)
    }

    #[test]
    fn the_same_measurement_with_another_figure_is_a_candidate() {
        let mine = claims("The lock-free queue handled 70% more writes than the mutex version.");
        let theirs = claims("The lock-free queue handled 40% more writes than the mutex version.");
        let found = candidates(&mine, &theirs, 5);
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].mine, found[0].theirs), (0, 0));
    }

    #[test]
    fn one_figure_in_common_does_not_hide_a_changed_one_in_the_same_sentence() {
        let mine = claims(
            "On my laptop a single commit takes 1.8 ms with fsync on and 0.05 ms with it off.",
        );
        let theirs = claims(
            "On my laptop a single commit takes 7 ms with fsync on and 0.05 ms with it off.",
        );
        assert_eq!(candidates(&mine, &theirs, 5).len(), 1);
    }

    #[test]
    fn the_same_amount_in_another_unit_is_not_a_difference() {
        let mine =
            claims("Memory use at idle stayed near 2 GB for the whole indexing worker process.");
        let theirs = claims(
            "The indexing worker process kept memory use at idle near 2000 MB across every run.",
        );
        assert!(candidates(&mine, &theirs, 5).is_empty());
    }

    #[test]
    fn the_same_figure_is_not_a_candidate() {
        let mine = claims("The lock-free queue handled 40% more writes than the mutex version.");
        let theirs = claims(
            "Benchmarks: the lock-free queue handled 40% more writes than the mutex version.",
        );
        assert!(candidates(&mine, &theirs, 5).is_empty());
    }

    #[test]
    fn a_different_subject_with_a_different_figure_is_not_a_candidate() {
        let mine = claims("The lock-free queue handled 70% more writes than the mutex version.");
        let theirs =
            claims("The scheduler reduced context switches by 12% across the whole fleet.");
        assert!(candidates(&mine, &theirs, 5).is_empty());
    }

    #[test]
    fn figures_in_different_units_are_not_compared() {
        let mine = claims("The lock-free queue handled 70% more writes than the mutex version.");
        let theirs = claims("The lock-free queue handled 3x more writes than the mutex version.");
        assert!(candidates(&mine, &theirs, 5).is_empty());
    }

    #[test]
    fn the_most_similar_pairs_come_first_and_the_list_is_capped() {
        let mine = claims("The lock-free queue handled 70% more writes than the mutex version.");
        let theirs = claims(
            "The lock-free queue handled 40% more writes than the mutex version.\n\nThe queue handled 40% more writes under load in the lab.",
        );
        let found = candidates(&mine, &theirs, 1);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].theirs, 0);
    }
}
