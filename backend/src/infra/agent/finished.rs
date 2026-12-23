//! A draft as it would read with the waiting changes in it (docs/redesign/ReadFinished.html): each suggested tool call is
//! worked out the way its own tool would, one after another, and nothing is saved. The browser draws the answer and asks
//! again when the owner leaves a change out, so what is on screen is what Apply makes.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::blocks_pack;
use super::docs_pack::{self, appended, replace_once};
use super::metadata_pack::{self, image_alt};
use crate::cpu;
use crate::domain::finished_draft::{Apart, FinishedDraft, Place, Swap, close_swaps, corrects};
use crate::domain::metadata_registry;
use crate::error::AppError;
use crate::infra::grammar_worker;

/// The words of a document that a suggestion can change.
#[derive(Debug, Clone, Deserialize)]
pub struct Words {
    pub title: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
    pub body: String,
}

/// A waiting change and whether the owner wants to see it in the text.
#[derive(Debug, Clone, Deserialize)]
pub struct Suggested {
    pub id: String,
    pub tool: String,
    #[serde(default)]
    pub args: Value,
    pub keep: bool,
}

/// The part of the document a change is in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    Title,
    Summary,
    Tags,
    Body,
}

/// Where a change stands. Offsets count UTF-16 units, as the browser does.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PlaceOut {
    pub change: String,
    pub part: Part,
    pub was: String,
    pub now: String,
    /// The change corrects typing slips and nothing else, by the dictionary and not by the assistant's word.
    pub spelling: bool,
    pub from: usize,
    pub to: usize,
    /// The whole blocks around the place, for a change that cannot be shown inside a sentence.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block: Option<(usize, usize)>,
}

/// A change that is not in the finished text, and why.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApartOut {
    pub change: String,
    /// The change it cannot go together with.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub touches: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Finished {
    pub title: String,
    pub summary: String,
    pub tags: Vec<String>,
    pub body: String,
    pub places: Vec<PlaceOut>,
    pub apart: Vec<ApartOut>,
}

/// One of the short fields around the body, with the change that holds it.
#[derive(Clone)]
struct Field {
    part: Part,
    was: String,
    held: Option<(usize, String, bool)>,
}

impl Field {
    fn new(part: Part, was: &str) -> Self {
        Self {
            part,
            was: was.to_owned(),
            held: None,
        }
    }

    fn put(&mut self, change: usize, now: &str, keep: bool) -> Result<(), Apart> {
        if let Some((other, ..)) = &self.held {
            return Err(Apart::Touches(*other));
        }
        if now != self.was {
            self.held = Some((change, now.to_owned(), keep));
        }
        Ok(())
    }

    fn text(&self) -> &str {
        match &self.held {
            Some((_, now, true)) => now,
            _ => &self.was,
        }
    }

    fn place(&self, suggested: &[Suggested]) -> Option<PlaceOut> {
        let (change, now, _) = self.held.as_ref()?;
        Some(PlaceOut {
            change: suggested[*change].id.clone(),
            part: self.part,
            was: self.was.clone(),
            now: now.clone(),
            spelling: false,
            from: 0,
            to: self.text().encode_utf16().count(),
            block: None,
        })
    }
}

const TAG_GAP: &str = ", ";

/// Everything a change may touch while the changes are put in.
#[derive(Clone)]
struct Draft {
    title: Field,
    summary: Field,
    tags: Field,
    body: FinishedDraft,
}

impl Draft {
    /// Puts one change in, or notes where it would go when it is left out. A change of several places goes in whole or not
    /// at all, so `self` is only half changed when this fails; the caller works on a copy.
    fn take(&mut self, number: usize, change: &Suggested) -> Result<(), Apart> {
        if change.tool != metadata_pack::SET {
            let swap = swap_of(change, self.body.text())?;
            return self.take_swap(number, swap, change.keep);
        }
        let given: metadata_pack::Args =
            serde_json::from_value(change.args.clone()).map_err(impossible)?;
        let keep = change.keep;
        if let Some(title) = &given.title {
            let title = metadata_registry::title(title).map_err(impossible)?;
            self.title.put(number, &title, keep)?;
        }
        if let Some(summary) = &given.summary {
            let summary = metadata_registry::summary(summary).map_err(impossible)?;
            self.summary.put(number, &summary, keep)?;
        }
        if let Some(tags) = &given.tags {
            let tags = metadata_registry::tags(tags).map_err(impossible)?;
            self.tags.put(number, &tags.join(TAG_GAP), keep)?;
        }
        for one in given.alt_text.iter().flatten() {
            let alt = metadata_registry::alt_text(&one.alt).map_err(impossible)?;
            let (at, _, was) = image_alt(self.body.text(), &one.src).map_err(impossible)?;
            if was != alt {
                self.take_swap(number, Swap { at, was, now: alt }, keep)?;
            }
        }
        Ok(())
    }

    fn take_swap(&mut self, number: usize, swap: Swap, keep: bool) -> Result<(), Apart> {
        if keep {
            self.body.put(number, swap)
        } else {
            self.body.leave_out(number, swap)
        }
    }
}

/// A tool's refusal is written for the model, which knows its arguments by name; the owner is told what became of the post.
fn impossible(error: impl std::fmt::Display) -> Apart {
    let said = error.to_string();
    Apart::Impossible(if said.contains('`') {
        "what it changes is no longer in the draft as it was".to_owned()
    } else {
        said
    })
}

fn text_of<'a>(args: &'a Value, name: &str) -> &'a str {
    args.get(name).and_then(Value::as_str).unwrap_or_default()
}

/// The words a call to one of the body's tools would swap.
fn swap_of(change: &Suggested, body: &str) -> Result<Swap, Apart> {
    match change.tool.as_str() {
        docs_pack::TOOL_NAME => {
            let (quote, replacement) = (
                text_of(&change.args, "quote"),
                text_of(&change.args, "replacement"),
            );
            replace_once(body, quote, replacement).map_err(impossible)?;
            located(body, quote, replacement)
        }
        docs_pack::APPEND_TOOL_NAME => {
            let markdown = text_of(&change.args, "markdown");
            if markdown.trim().is_empty() || body.trim_end().ends_with(markdown.trim()) {
                return Err(impossible("the draft already ends with that text"));
            }
            let (_, added) = appended(body, markdown);
            // An empty draft's blank lines are taken over by its first text.
            let blank = body.trim().is_empty();
            Ok(Swap {
                at: if blank { 0 } else { body.len() },
                was: if blank {
                    body.to_owned()
                } else {
                    String::new()
                },
                now: added,
            })
        }
        tool => {
            let edit = blocks_pack::edit_of(tool, body, &change.args)
                .ok_or_else(|| impossible("it does not change the words of the post"))?
                .map_err(|error| impossible(error.message))?;
            located(body, &edit.quote, &edit.replacement)
        }
    }
}

fn located(body: &str, quote: &str, replacement: &str) -> Result<Swap, Apart> {
    let at = body
        .find(quote)
        .ok_or_else(|| impossible("those words are no longer in the draft"))?;
    Ok(Swap {
        at,
        was: quote.to_owned(),
        now: replacement.to_owned(),
    })
}

/// The document with every kept change in it, and which of the changes only correct typing slips.
pub async fn finished(words: Words, suggested: Vec<Suggested>) -> Result<Finished, AppError> {
    // Each change of a block reads the whole post again.
    let mut finished = cpu::run(move || finish(&words, &suggested)).await?;
    let asked: BTreeSet<String> = finished
        .places
        .iter()
        .flat_map(|place| close_swaps(&place.was, &place.now))
        .flat_map(|(old, new)| [old.to_owned(), new.to_owned()])
        .collect();
    if asked.is_empty() {
        return Ok(finished);
    }
    // Without an answer nothing is called a correction, and the changes can still be read.
    let known = grammar_worker::known_words(asked).await.unwrap_or_default();
    for place in &mut finished.places {
        place.spelling = corrects(&close_swaps(&place.was, &place.now), |word| {
            known.contains(word)
        });
    }
    Ok(finished)
}

/// The document with every kept change in it, in the order they were asked, and where each change stands. A left-out change
/// is placed last, on the finished text, so leaving one out makes room for another about the same words.
fn finish(words: &Words, suggested: &[Suggested]) -> Finished {
    let mut draft = Draft {
        title: Field::new(Part::Title, &words.title),
        summary: Field::new(Part::Summary, &words.summary),
        tags: Field::new(Part::Tags, &words.tags.join(TAG_GAP)),
        body: FinishedDraft::new(words.body.clone()),
    };
    let mut apart = Vec::new();
    let (kept, out): (Vec<_>, Vec<_>) = suggested
        .iter()
        .enumerate()
        .partition(|(_, change)| change.keep);
    for (number, change) in kept.into_iter().chain(out) {
        let mut tried = draft.clone();
        match tried.take(number, change) {
            Ok(()) => draft = tried,
            Err(why) => {
                let (touches, reason) = match why {
                    Apart::Touches(other) => (Some(suggested[other].id.clone()), None),
                    Apart::Impossible(reason) => (None, Some(reason)),
                };
                apart.push(ApartOut {
                    change: change.id.clone(),
                    touches,
                    reason,
                });
            }
        }
    }
    let mut places: Vec<PlaceOut> = [&draft.title, &draft.summary, &draft.tags]
        .into_iter()
        .filter_map(|field| field.place(suggested))
        .collect();
    let (title, summary) = (
        draft.title.text().to_owned(),
        draft.summary.text().to_owned(),
    );
    let tags = draft
        .tags
        .text()
        .split(TAG_GAP)
        .filter(|tag| !tag.is_empty())
        .map(str::to_owned)
        .collect();
    let (body, found) = draft.body.finish();
    let mut counted = Utf16::of(&body);
    places.extend(found.into_iter().map(|place| {
        let Place {
            change,
            start,
            end,
            was,
            now,
            block,
        } = place;
        PlaceOut {
            change: suggested[change].id.clone(),
            part: Part::Body,
            spelling: false,
            was,
            now,
            from: counted.at(start),
            to: counted.at(end),
            block: block.map(|(from, to)| (counted.at(from), counted.at(to))),
        }
    }));
    Finished {
        title,
        summary,
        tags,
        body,
        places,
        apart,
    }
}

/// Turns byte offsets of a text into UTF-16 ones, counting on from the last one asked where it can.
struct Utf16<'a> {
    text: &'a str,
    byte: usize,
    units: usize,
}

impl<'a> Utf16<'a> {
    fn of(text: &'a str) -> Self {
        Self {
            text,
            byte: 0,
            units: 0,
        }
    }

    fn at(&mut self, byte: usize) -> usize {
        if byte < self.byte {
            (self.byte, self.units) = (0, 0);
        }
        self.units += self.text[self.byte..byte].encode_utf16().count();
        self.byte = byte;
        self.units
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn words(body: &str) -> Words {
        Words {
            title: "Crash safety".to_owned(),
            summary: String::new(),
            tags: vec!["db".to_owned()],
            body: body.to_owned(),
        }
    }

    fn change(id: &str, tool: &str, args: Value, keep: bool) -> Suggested {
        Suggested {
            id: id.to_owned(),
            tool: tool.to_owned(),
            args,
            keep,
        }
    }

    fn replace(id: &str, quote: &str, replacement: &str, keep: bool) -> Suggested {
        change(
            id,
            docs_pack::TOOL_NAME,
            json!({ "slug": "wal", "quote": quote, "replacement": replacement }),
            keep,
        )
    }

    /// The text of a place, cut out of the body the way a browser would.
    fn shown(finished: &Finished, id: &str) -> String {
        let place = finished
            .places
            .iter()
            .find(|place| place.change == id)
            .expect("placed");
        let units: Vec<u16> = finished.body.encode_utf16().collect();
        String::from_utf16(&units[place.from..place.to]).expect("whole characters")
    }

    #[tokio::test]
    async fn a_drawing_goes_after_a_sentence_that_another_change_corrects() {
        let body = "The page 📄 is written frist.\n\nThe end.\n";
        let finished = finished(
            words(body),
            vec![
                replace("spell", "written frist", "written first", true),
                change(
                    "draw",
                    blocks_pack::INSERT_BLOCK,
                    json!({ "slug": "wal", "after": "The page", "directive": "callout", "args": { "tone": "warn" }, "body": "Mind it." }),
                    true,
                ),
            ],
        )
        .await
        .expect("finished");

        assert!(finished.apart.is_empty(), "{:?}", finished.apart);
        assert_eq!(shown(&finished, "spell"), "first");
        assert!(finished.places[0].spelling && !finished.places[1].spelling);
        assert!(shown(&finished, "draw").starts_with(":::callout"));
        assert!(finished.body.ends_with("\n\nThe end.\n"));
    }

    #[test]
    fn leaving_one_out_makes_room_for_the_other_about_the_same_words() {
        let ask = |keep_first| {
            finish(
                &words("It copies the page every time."),
                &[
                    replace("a", "every time", "once", keep_first),
                    replace("b", "the page every time", "it", true),
                ],
            )
        };

        let both = ask(true);
        let one = ask(false);

        assert_eq!(both.apart[0].change, "b");
        assert_eq!(both.body, "It copies the page once.");
        assert_eq!(one.apart[0].change, "a");
        assert_eq!(one.body, "It copies it.");
    }

    #[test]
    fn a_metadata_change_shows_in_the_title_and_at_the_picture() {
        let finished = finish(
            &words("Look:\n\n![](/u/box.png)\n"),
            &[change(
                "meta",
                metadata_pack::SET,
                json!({ "slug": "wal", "title": "Crash safety, drawn", "alt_text": [{ "src": "/u/box.png", "alt": "A box" }] }),
                true,
            )],
        );

        assert_eq!(finished.title, "Crash safety, drawn");
        assert_eq!(finished.body, "Look:\n\n![A box](/u/box.png)\n");
        let parts: Vec<Part> = finished.places.iter().map(|place| place.part).collect();
        assert_eq!(parts, [Part::Title, Part::Body]);
    }

    #[test]
    fn text_added_twice_to_the_end_keeps_its_order() {
        let add = |id: &str, text: &str| {
            change(
                id,
                docs_pack::APPEND_TOOL_NAME,
                json!({ "slug": "wal", "markdown": text }),
                true,
            )
        };

        let finished = finish(&words("Start.\n"), &[add("a", "Middle."), add("b", "End.")]);

        assert_eq!(finished.body, "Start.\n\nMiddle.\n\nEnd.");
    }

    #[test]
    fn a_change_whose_words_are_gone_or_that_is_not_about_the_words_says_so() {
        let finished = finish(
            &words("Short."),
            &[
                replace("gone", "not here", "x", true),
                change("other", "docs.set_status", json!({ "slug": "wal" }), true),
            ],
        );

        assert_eq!(finished.body, "Short.");
        assert_eq!(finished.apart.len(), 2);
        assert!(finished.apart.iter().all(|one| one.reason.is_some()));
        assert!(
            finished.apart.iter().all(|one| !one
                .reason
                .as_deref()
                .unwrap_or_default()
                .contains('`'))
        );
    }
}
