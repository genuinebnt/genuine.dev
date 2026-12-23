//! A document as it would read with several suggested changes in it, and where each of them stands in that text
//! (docs/redesign/ReadFinished.html). The owner reads the result instead of one card per change, so every place has to be
//! known in the finished text, also after other changes moved it.
//!
//! Changes are put in one after another, each worked out on the text the earlier ones made, because that is how they are
//! saved when the owner applies them. What does not go together is told apart here, before anything is saved.

use super::block_ops;

/// Swaps the words at a byte offset for others.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Swap {
    pub at: usize,
    pub was: String,
    pub now: String,
}

/// A place in the text that a change is about: `start..end` holds the new words when the change is in, the old ones when it
/// is left out.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Mark {
    change: usize,
    start: usize,
    end: usize,
    was: String,
    now: String,
}

/// Where a change stands in the finished text, in bytes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Place {
    pub change: usize,
    pub start: usize,
    pub end: usize,
    pub was: String,
    pub now: String,
    /// The whole blocks the place is in; `None` where a whole block was taken out and nothing stands there now.
    pub block: Option<(usize, usize)>,
}

/// Why a change is not in the finished text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Apart {
    /// It is about the same words as this other change.
    Touches(usize),
    /// It cannot be made in the text as it is, in words for the owner.
    Impossible(String),
}

/// The text while changes are being put in.
#[derive(Debug, Clone)]
pub struct FinishedDraft {
    text: String,
    marks: Vec<Mark>,
}

impl FinishedDraft {
    pub fn new(text: String) -> Self {
        Self {
            text,
            marks: Vec::new(),
        }
    }

    pub fn text(&self) -> &str {
        &self.text
    }

    /// Puts `swap` in as part of the change numbered `change`.
    pub fn put(&mut self, change: usize, swap: Swap) -> Result<(), Apart> {
        let mark = self.free_mark(change, swap)?;
        self.text.replace_range(mark.start..mark.end, &mark.now);
        for other in self
            .marks
            .iter_mut()
            .filter(|other| other.start >= mark.end)
        {
            other.start = other.start - mark.was.len() + mark.now.len();
            other.end = other.end - mark.was.len() + mark.now.len();
        }
        self.marks.push(Mark {
            end: mark.start + mark.now.len(),
            ..mark
        });
        Ok(())
    }

    /// Notes where `swap` would go without making it: the owner left that change out and can still put it in.
    pub fn leave_out(&mut self, change: usize, swap: Swap) -> Result<(), Apart> {
        let mark = self.free_mark(change, swap)?;
        self.marks.push(mark);
        Ok(())
    }

    /// The mark of the words `swap` really changes, refused where another change is about them too.
    fn free_mark(&self, change: usize, swap: Swap) -> Result<Mark, Apart> {
        let (skipped, was, now) = narrowed(&swap.was, &swap.now);
        let start = swap.at + skipped;
        let mark = Mark {
            change,
            start,
            end: start + was.len(),
            was: was.to_owned(),
            now: now.to_owned(),
        };
        match self.marks.iter().find(|other| other.crosses(&mark)) {
            Some(other) => Err(Apart::Touches(other.change)),
            None => Ok(mark),
        }
    }

    /// The finished text and where every change stands in it, from top to bottom.
    pub fn finish(self) -> (String, Vec<Place>) {
        let blocks = block_ops::blocks(&self.text);
        let mut places: Vec<Place> = self
            .marks
            .into_iter()
            .map(|mark| {
                let (start, end) = without_blank_edges(&self.text, mark.start, mark.end);
                let held: Vec<_> = blocks
                    .iter()
                    .filter(|block| block.start <= end && start <= block.end)
                    .collect();
                Place {
                    change: mark.change,
                    start,
                    end,
                    block: held
                        .first()
                        .zip(held.last())
                        .filter(|_| start < end || !stands_alone(&mark.was))
                        .map(|(first, last)| (first.start, last.end)),
                    was: mark.was,
                    now: mark.now,
                }
            })
            .collect();
        places.sort_by_key(|place| (place.start, place.end));
        (self.text, places)
    }
}

impl Mark {
    /// Whether the two are about the same words. Two that only meet, such as two blocks put in at one place, are not.
    fn crosses(&self, other: &Self) -> bool {
        let inside = |point: usize, mark: &Mark| mark.start < point && point < mark.end;
        if self.start == self.end {
            return inside(self.start, other);
        }
        if other.start == other.end {
            return inside(other.start, self);
        }
        self.start < other.end && other.start < self.end
    }
}

/// Whether a removed text was whole blocks, so that no block is left to show around the place.
fn stands_alone(was: &str) -> bool {
    was.contains("\n\n")
}

/// The part of the two texts that differs, on whole words, and how many bytes were skipped before it.
fn narrowed<'a>(was: &'a str, now: &'a str) -> (usize, &'a str, &'a str) {
    let mut head: usize = was
        .chars()
        .zip(now.chars())
        .take_while(|(a, b)| a == b)
        .map(|(a, _)| a.len_utf8())
        .sum();
    while head > 0 && (splits_word(was, head) || splits_word(now, head)) {
        head -= was[..head].chars().next_back().map_or(0, char::len_utf8);
    }
    let (was, now) = (&was[head..], &now[head..]);
    let mut tail: usize = was
        .chars()
        .rev()
        .zip(now.chars().rev())
        .take_while(|(a, b)| a == b)
        .map(|(a, _)| a.len_utf8())
        .sum();
    while tail > 0 && (splits_word(was, was.len() - tail) || splits_word(now, now.len() - tail)) {
        tail -= was[was.len() - tail..]
            .chars()
            .next()
            .map_or(0, char::len_utf8);
    }
    (head, &was[..was.len() - tail], &now[..now.len() - tail])
}

/// Whether the cut at `at` falls inside a word.
fn splits_word(text: &str, at: usize) -> bool {
    let letter = |c: Option<char>| c.is_some_and(|c| c.is_alphanumeric() || c == '_');
    letter(text[..at].chars().next_back()) && letter(text[at..].chars().next())
}

/// The range without the blank lines and spaces around its words; a range of nothing else stays as it is.
fn without_blank_edges(text: &str, start: usize, end: usize) -> (usize, usize) {
    let held = &text[start..end];
    let words = held.trim();
    if words.is_empty() {
        return (start, end);
    }
    let from = start + (held.len() - held.trim_start().len());
    (from, from + words.len())
}

/// The words a change swaps for one a slip away, old and new, when that is all it does; nothing for any other change. Being
/// close is not enough to call it a correction, because "safe" and "unsafe" are close too: see [`corrects`].
pub fn close_swaps<'a>(was: &'a str, now: &'a str) -> Vec<(&'a str, &'a str)> {
    let (old, new): (Vec<&str>, Vec<&str>) = (
        was.split_whitespace().collect(),
        now.split_whitespace().collect(),
    );
    if old.len() != new.len() {
        return Vec::new();
    }
    old.into_iter()
        .zip(new)
        .filter(|(a, b)| a != b)
        .map(|(a, b)| {
            let ((a, around_a), (b, around_b)) = (word_of(a), word_of(b));
            let close = around_a == around_b
                && a.chars().count() >= SHORTEST_SLIP
                && b.chars().all(char::is_alphabetic)
                && slips_between(a, b) <= MOST_SLIPS;
            close.then_some((a, b))
        })
        .collect::<Option<_>>()
        .unwrap_or_default()
}

/// Whether the swaps correct typing slips and nothing else: every old word is one the dictionary does not know, and every
/// new one is a word it does.
pub fn corrects(swaps: &[(&str, &str)], knows: impl Fn(&str) -> bool) -> bool {
    !swaps.is_empty() && swaps.iter().all(|(old, new)| !knows(old) && knows(new))
}

/// Shorter words have too many neighbours to say which one was meant.
const SHORTEST_SLIP: usize = 4;
const MOST_SLIPS: usize = 2;

/// A word without the marks around it, and those marks.
fn word_of(token: &str) -> (&str, (&str, &str)) {
    let word = token.trim_matches(|c: char| !c.is_alphanumeric());
    let start = token.find(word).unwrap_or(0);
    (word, (&token[..start], &token[start + word.len()..]))
}

/// How many letters were left out, added, mistaken or swapped with their neighbour between the two words.
fn slips_between(a: &str, b: &str) -> usize {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let mut cost = vec![vec![0; b.len() + 1]; a.len() + 1];
    for i in 0..=a.len() {
        for j in 0..=b.len() {
            cost[i][j] = if i == 0 || j == 0 {
                i + j
            } else {
                let changed = cost[i - 1][j - 1] + usize::from(a[i - 1] != b[j - 1]);
                let swapped = if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                    cost[i - 2][j - 2] + 1
                } else {
                    changed
                };
                changed
                    .min(swapped)
                    .min(cost[i - 1][j] + 1)
                    .min(cost[i][j - 1] + 1)
            };
        }
    }
    cost[a.len()][b.len()]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn swap(text: &str, was: &str, now: &str) -> Swap {
        Swap {
            at: text.find(was).expect("the words are in the text"),
            was: was.to_owned(),
            now: now.to_owned(),
        }
    }

    /// Puts in each `(was, now)` in turn.
    fn finished(text: &str, swaps: &[(&str, &str)]) -> (String, Vec<Place>) {
        let mut draft = FinishedDraft::new(text.to_owned());
        for (change, (was, now)) in swaps.iter().enumerate() {
            let next = swap(draft.text(), was, now);
            draft.put(change, next).expect("they go together");
        }
        draft.finish()
    }

    #[test]
    fn a_place_covers_the_changed_words_and_not_the_quote_around_them() {
        let (text, places) = finished(
            "A disk does not promiss to write.\n",
            &[("does not promiss to", "does not promise to")],
        );

        assert_eq!(&text[places[0].start..places[0].end], "promise");
        assert_eq!(places[0].was, "promiss");
        assert_eq!(places[0].block, Some((0, text.trim_end().len())));
    }

    #[test]
    fn places_follow_their_words_when_an_earlier_part_of_the_text_grows() {
        let (text, places) = finished(
            "One.\n\nTwo.\n\nThree.\n",
            &[
                ("Three.", "Last."),
                ("One.", "One, but much longer."),
                ("Two.", "Two.\n\nA new block."),
            ],
        );

        let shown: Vec<&str> = places
            .iter()
            .map(|place| &text[place.start..place.end])
            .collect();
        assert_eq!(shown, [", but much longer", "A new block.", "Last"]);
    }

    #[test]
    fn a_change_of_words_another_change_is_about_is_kept_apart() {
        let text = "It copies the page every time it changes.";
        let mut draft = FinishedDraft::new(text.to_owned());
        draft
            .put(0, swap(text, "every time", "the first time"))
            .expect("the first goes in");

        let second = swap(draft.text(), "the first time it changes", "once");

        assert_eq!(draft.put(1, second), Err(Apart::Touches(0)));
        assert_eq!(
            draft.text(),
            "It copies the page the first time it changes."
        );
    }

    #[test]
    fn a_change_left_out_is_placed_at_the_words_it_would_replace() {
        let text = "Pages are 8 KB. Disks lie.";
        let mut draft = FinishedDraft::new(text.to_owned());
        draft
            .put(0, swap(text, "8 KB", "8 KB in Postgres"))
            .expect("in");
        let out = swap(draft.text(), "lie", "do not promise");
        draft.leave_out(1, out).expect("out");

        let (text, places) = draft.finish();

        assert_eq!(text, "Pages are 8 KB in Postgres. Disks lie.");
        assert_eq!(&text[places[1].start..places[1].end], "lie");
    }

    #[test]
    fn a_block_that_was_taken_out_has_a_point_and_no_block() {
        let (_, places) = finished("One.\n\nTwo.\n\nThree.\n", &[("Two.\n\n", "")]);

        assert_eq!(places[0].start, places[0].end);
        assert_eq!(places[0].block, None);
    }

    #[test]
    fn words_of_any_script_are_cut_on_whole_characters() {
        let (text, places) = finished("Ein Größenwahn, ja.", &[("Größenwahn", "Größenwahnsinn")]);

        assert_eq!(&text[places[0].start..places[0].end], "Größenwahnsinn");
    }

    #[test]
    fn a_slip_is_a_word_nobody_knows_for_a_close_one_everybody_knows() {
        let only_spelling = |was, now| {
            corrects(&close_swaps(was, now), |word| {
                ["promise", "first", "safe", "unsafe", "write", "wrote", "to"].contains(&word)
            })
        };

        assert!(only_spelling("promiss", "promise"));
        assert!(only_spelling("(promiss to wriet.)", "(promise to write.)"));
        assert!(!only_spelling("safe", "unsafe"));
        assert!(!only_spelling("write", "wrote"));
        assert!(!only_spelling("Kafka", "write"));
        assert!(!only_spelling("promiss", "promise to"));
        assert!(!only_spelling("promise", "promise"));
    }
}
