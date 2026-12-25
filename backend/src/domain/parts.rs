//! The parts of a document the owner can point at in a message (`@queue-crash#retries`): its sections, and the drawings, tables
//! and other built blocks in it. Each part has a name that reads like its title, its own Markdown, and a quote the editing
//! tools accept for "right after this".

use std::collections::HashSet;

use super::block_ops::{Span, blocks};
use super::slug::Slug;

/// One part of a document. `id` is unique in the document and holds only lowercase letters, digits and dashes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Part {
    pub id: String,
    pub kind: String,
    /// The heading, the caption, or for a block with no caption the heading it stands under. Empty when there is neither.
    pub title: String,
    pub text: String,
    /// Words that stand in the document once, inside the last block of this part. `None` when that block is there twice.
    pub after: Option<String>,
}

/// What `kind` says of a heading and everything under it.
pub const SECTION: &str = "section";

/// `:::` blocks made of sentences: they are part of the section they stand in, not things of their own to point at.
const PROSE: [&str; 6] = [
    "callout",
    "aside",
    "quote",
    "details",
    "section",
    "meta-pills",
];

/// The most of a line that is tried as a quote before the whole line is.
const SHORT_QUOTE_CHARS: usize = 80;

/// The parts of `body`, in the order they stand in it.
pub fn parts_of(body: &str) -> Vec<Part> {
    let spans = blocks(body);
    let levels: Vec<Option<usize>> = spans
        .iter()
        .map(|span| level(&body[span.start..]))
        .collect();
    let mut names = Names::default();
    let mut under = String::new();
    let mut found = Vec::new();
    for (at, span) in spans.iter().enumerate() {
        let block = &body[span.start..span.end];
        if let Some(depth) = levels[at] {
            let last = (at + 1..spans.len())
                .find(|next| levels[*next].is_some_and(|other| other <= depth))
                .unwrap_or(spans.len())
                - 1;
            under = plain(first_line(block).trim_start_matches('#'));
            found.push(Part {
                id: names.take(&under, SECTION),
                kind: SECTION.to_owned(),
                title: under.clone(),
                text: body[span.start..spans[last].end].to_owned(),
                after: quote_of(body, &spans[last]),
            });
        } else if let Some((kind, caption)) = drawn(block) {
            let title = if caption.is_empty() {
                under.clone()
            } else {
                caption
            };
            found.push(Part {
                id: names.take(if title == under { "" } else { &title }, &kind),
                kind,
                title,
                text: block.to_owned(),
                after: quote_of(body, span),
            });
        }
    }
    found
}

/// The quote for "at the end of the document"; `None` when there is nothing in it yet.
pub fn last_quote(body: &str) -> Option<String> {
    quote_of(body, blocks(body).last()?)
}

/// The longest name a part gets: it is typed and read in the middle of a sentence.
const NAME_CHARS: usize = 40;

/// Names given so far; one that is taken gets a number, as a page's own heading links do.
#[derive(Default)]
struct Names(HashSet<String>);

impl Names {
    fn take(&mut self, title: &str, otherwise: &str) -> String {
        let name = Slug::from_title(title)
            .map_or_else(|_| otherwise.to_owned(), |slug| short(slug.as_str()));
        let free = (1..)
            .map(|count| match count {
                1 => name.clone(),
                _ => format!("{name}-{count}"),
            })
            .find(|name| !self.0.contains(name))
            .unwrap_or(name);
        self.0.insert(free.clone());
        free
    }
}

/// `slug` cut at a dash when it is long.
fn short(slug: &str) -> String {
    match slug.get(..=NAME_CHARS) {
        Some(start) => start
            .rfind('-')
            .map_or(&slug[..NAME_CHARS], |dash| &slug[..dash]),
        None => slug,
    }
    .to_owned()
}

fn first_line(block: &str) -> &str {
    block.lines().next().unwrap_or_default().trim()
}

/// How deep the heading is that `text` opens with, if it opens with one.
fn level(text: &str) -> Option<usize> {
    let line = first_line(text);
    let marks = line.len() - line.trim_start_matches('#').len();
    (matches!(marks, 1..=6) && line[marks..].starts_with([' ', '\t'])).then_some(marks)
}

/// What `block` is and its caption, when it is something built and not sentences.
fn drawn(block: &str) -> Option<(String, String)> {
    let line = first_line(block);
    if let Some(opening) = line.strip_prefix(":::") {
        let name = opening.split_whitespace().next()?;
        if PROSE.contains(&name) {
            return None;
        }
        let caption = opening.split('"').nth(1).map(plain).unwrap_or_default();
        return Some((kind_of(name, block).to_owned(), caption));
    }
    if line.starts_with("```") || line.starts_with("~~~") {
        let file = line.split_once("filename=\"")?.1.split('"').next()?;
        return Some(("code".to_owned(), file.to_owned()));
    }
    if let Some(alt) = line.strip_prefix("![") {
        return Some(("image".to_owned(), plain(alt.split(']').next()?)));
    }
    line.starts_with('|')
        .then(|| ("table".to_owned(), String::new()))
}

/// A Mermaid block is known by what it draws: the owner asked for a sequence, not for Mermaid.
fn kind_of<'a>(name: &'a str, block: &str) -> &'a str {
    if name != "mermaid" {
        return name;
    }
    match block.lines().nth(1).unwrap_or_default().trim() {
        line if line.starts_with("sequenceDiagram") => "sequence",
        line if line.starts_with("stateDiagram") => "states",
        _ => name,
    }
}

/// A title without its Markdown marks: `` The `retry` loop `` reads "The retry loop", a link reads as its words.
fn plain(text: &str) -> String {
    let mut words = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find("](") {
        words.push_str(&rest[..at]);
        rest = rest[at..].find(')').map_or("", |end| &rest[at + end + 1..]);
    }
    words.push_str(rest);
    words
        .replace(['*', '`', '[', ']', '\\', '#'], "")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Words of the block at `span` that stand in `body` once: as few as will do, up to all of it.
fn quote_of(body: &str, span: &Span) -> Option<String> {
    let block = &body[span.start..span.end];
    let short = block
        .char_indices()
        .map(|(at, _)| at)
        .nth(SHORT_QUOTE_CHARS);
    let lines = block
        .match_indices('\n')
        .map(|(at, _)| at)
        .chain([block.len()]);
    let line_end = block.find('\n').unwrap_or(block.len());
    short
        .into_iter()
        .filter(|at| *at < line_end)
        .chain(lines)
        .map(|end| block[..end].trim_end())
        .find(|quote| !quote.is_empty() && body.matches(quote).count() == 1)
        .map(str::to_owned)
}

#[cfg(test)]
mod tests {
    use super::super::block_ops::insert_after;
    use super::*;

    const POST: &str = "Intro.\n\n## Why `retries` need a [limit](/x)\n\nWords.\n\n### Counting\n\n:::callout warn \"Careful\"\nOne.\n\nTwo.\n:::\n\n\
        ## The numbers\n\n:::chart \"p99 by worker count\" ms lower\n | ms\nBefore | 410\n\nAfter | 71\n:::\n\n:::mermaid\nsequenceDiagram\nA->>B: job\n:::\n\n\
        ## The numbers\n\n:::chart \"p99 by worker count\" ms lower\n | ms\nNight | 96\n:::\n\nThe end.\n";

    fn part(id: &str) -> Part {
        parts_of(POST)
            .into_iter()
            .find(|part| part.id == id)
            .unwrap_or_else(|| panic!("no part {id}"))
    }

    #[test]
    fn parts_are_named_by_their_own_words_and_repeats_are_numbered() {
        let ids: Vec<_> = parts_of(POST).into_iter().map(|part| part.id).collect();

        assert_eq!(
            ids,
            [
                "why-retries-need-a-limit",
                "counting",
                "the-numbers",
                "p99-by-worker-count",
                "sequence",
                "the-numbers-2",
                "p99-by-worker-count-2"
            ]
        );
    }

    #[test]
    fn a_section_holds_its_subsections_and_stops_at_the_next_heading_like_it() {
        let retries = part("why-retries-need-a-limit");

        assert_eq!(retries.title, "Why retries need a limit");
        assert!(retries.text.contains("### Counting") && retries.text.ends_with(":::"));
        assert!(!part("counting").text.contains("The numbers"));
    }

    #[test]
    fn a_block_with_no_caption_is_called_by_the_section_it_stands_in() {
        let sequence = part("sequence");

        assert_eq!(
            (sequence.kind.as_str(), sequence.title.as_str()),
            ("sequence", "The numbers")
        );
        assert!(sequence.text.contains("A->>B"));
    }

    #[test]
    fn every_place_after_a_part_is_one_the_editing_tools_accept() {
        for part in parts_of(POST) {
            let quote = part
                .after
                .as_deref()
                .unwrap_or_else(|| panic!("{}", part.id));
            let edit = insert_after(POST, quote, "NEW")
                .unwrap_or_else(|error| panic!("{}: {error}", part.id));
            assert!(part.text.ends_with(&edit.quote), "{}", part.id);
        }
        let end = last_quote(POST).expect("a post with words has an end");
        assert_eq!(
            insert_after(POST, &end, "NEW")
                .map(|edit| edit.quote)
                .as_deref(),
            Ok("The end.")
        );
        assert_eq!(last_quote("\n\n"), None);
    }

    #[test]
    fn a_block_that_is_there_twice_word_for_word_offers_no_place_after_it() {
        let twice = ":::chart \"A\"\na | 1\n:::\n\n:::chart \"A\"\na | 1\n:::";

        assert!(parts_of(twice).iter().all(|part| part.after.is_none()));
    }
}
