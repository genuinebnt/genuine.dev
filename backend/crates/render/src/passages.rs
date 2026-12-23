//! The words of a draft that a grammar checker can read, each with its place in the Markdown.
//!
//! A checker knows plain sentences. A draft is Markdown with `:::` blocks, whose opening lines, field separators, code and
//! drawings read as broken English. So the text is taken apart here, by the same parsers that render it, into passages: a
//! paragraph, a heading, a table cell, a block's title, one field of a `name | what it is` line. Inline code and formulas
//! become a noun that keeps the sentence whole. What is found in a passage is put back into the draft with
//! [`Passage::in_source`].

use comrak::Arena;
use comrak::nodes::{AstNode, NodeValue};
use serde::Serialize;

use crate::catalogue::{self, ArgKind, BodyWords, DirectiveSpec};
use crate::directive::{self, Block, Node};
use crate::editor::codec_options;
use crate::formula;

/// Stands in for inline code, a formula or raw HTML. It starts with a consonant, so "a `x`" is not told to be "an". The
/// editor uses the same word for its own text (`PLACEHOLDER` in `frontend/lib/editor/grammarMap.ts`).
pub const STAND_IN: &str = "thing";

/// All offsets count characters.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Passage {
    pub text: String,
    /// `[offset in text, offset in the draft, length]` of each run that is written the same way in both.
    pub runs: Vec<(usize, usize, usize)>,
    /// `[start, end]` in `text` of each stand-in.
    pub stand_ins: Vec<(usize, usize)>,
}

impl Passage {
    /// Where `start..end` of the text stands in the draft, or `None` when it covers more than words written there.
    pub fn in_source(&self, start: usize, end: usize) -> Option<(usize, usize)> {
        let place = |at: usize| {
            self.runs
                .iter()
                .find(|(text, _, len)| (*text..=text + len).contains(&at))
                .map(|(text, source, _)| source + at - text)
        };
        // The end of one run can be the start of the next, so each is looked for from its own side.
        let from = self
            .runs
            .iter()
            .find(|(text, _, len)| (*text..text + len).contains(&start))
            .map(|(text, source, _)| source + start - text)?;
        place(end)
            .map(|to| (from, to))
            .filter(|(from, to)| from < to)
    }
}

/// Every passage of `markdown`, in the order it is written.
pub fn passages(markdown: &str) -> Vec<Passage> {
    let draft = Draft::new(markdown);
    let (nodes, _) = directive::parse(markdown);
    let blocks: Vec<&Block> = nodes
        .iter()
        .filter_map(|node| match node {
            Node::Directive(block) => Some(block),
            Node::Text(_) | Node::Code(_) => None,
        })
        .collect();
    let mut found = Vec::new();
    draft.read_markdown(1, draft.lines.len(), &blocks, &mut found);
    for block in blocks {
        draft.read_block(block, false, &mut found);
    }
    found.sort_by_key(|passage| passage.runs.first().map_or(0, |(_, source, _)| *source));
    found
}

/// The draft with its lines at hand, 1-based as the directive parser counts them.
struct Draft<'a> {
    lines: Vec<Line<'a>>,
}

struct Line<'a> {
    text: &'a str,
    /// Characters of the draft before it.
    start: usize,
}

impl<'a> Draft<'a> {
    fn new(markdown: &'a str) -> Self {
        let mut start = 0;
        let lines = markdown
            .split_inclusive('\n')
            .map(|text| {
                let line = Line { text, start };
                start += text.chars().count();
                line
            })
            .collect();
        Self { lines }
    }

    fn line(&self, number: usize) -> &Line<'a> {
        &self.lines[number - 1]
    }

    /// `inherited_data` says that the block sits in one whose body is data, a frame of a stepped drawing for one.
    fn read_block(&self, block: &Block, inherited_data: bool, found: &mut Vec<Passage>) {
        let spec = catalogue::find(&block.name);
        self.read_opening(block, spec, found);
        let closed = block.end_line > block.line && self.line(block.end_line).text.trim() == ":::";
        let first = block.line + 1;
        let last = if closed {
            block.end_line - 1
        } else {
            block.end_line
        };
        let words = match spec {
            _ if inherited_data => BodyWords::Data,
            Some(spec) => spec.body_words(),
            // `- tag` lines, then what the card says: Markdown would read them as one sentence.
            None if block.name == "card" => BodyWords::Fields { skip: 0 },
            None => BodyWords::Sentences,
        };
        let children: Vec<&Block> = block.children.iter().collect();
        let own_lines = (first..=last).filter(|number| !is_inside(&children, *number));
        match words {
            BodyWords::Data => {}
            BodyWords::Sentences => self.read_markdown(first, last, &children, found),
            BodyWords::Fields { skip } => {
                for number in own_lines {
                    self.read_fields(number, skip, found);
                }
            }
            BodyWords::Settings => {
                for number in own_lines {
                    self.read_setting(number, found);
                }
            }
        }
        for child in children {
            self.read_block(child, words == BodyWords::Data, found);
        }
    }

    /// The titles on a block's opening line: its quoted arguments, or the words of one written without quotes.
    fn read_opening(&self, block: &Block, spec: Option<&DirectiveSpec>, found: &mut Vec<Passage>) {
        let line = self.line(block.line);
        let Some(arguments) = line.text.find(&block.arg).filter(|_| !block.arg.is_empty()) else {
            return;
        };
        // The name can hold the argument's letters, so the argument is looked for behind it.
        let behind_name = line.text.find(&block.name).unwrap_or(0) + block.name.len();
        let arguments = line.text[behind_name..]
            .find(&block.arg)
            .map_or(arguments, |at| behind_name + at);
        if block.arg.contains('"') {
            let mut at = arguments;
            for (index, part) in block.arg.split('"').enumerate() {
                let is_address = part.contains("://");
                if index % 2 == 1 && !is_address {
                    self.read_part(line, at, part, found);
                }
                at += part.len() + 1;
            }
        } else if spec.is_none_or(|spec| {
            spec.args.is_empty()
                || matches!(spec.args.last(), Some(arg) if matches!(arg.kind, ArgKind::Text))
        }) && !block.arg.contains('/')
        {
            self.read_part(line, arguments, &block.arg, found);
        }
    }

    /// `name | what it is`: each field is a passage of its own.
    fn read_fields(&self, number: usize, skip: usize, found: &mut Vec<Passage>) {
        let line = self.line(number);
        let mut at = 0;
        for (index, field) in line.text.split('|').enumerate() {
            if index >= skip && !is_tone(field.trim()) {
                // `*Rust` is a chip that stands out.
                let words = field.trim_start_matches('*');
                self.read_part(line, at + field.len() - words.len(), words, found);
            }
            at += field.len() + 1;
        }
    }

    /// `@about A sentence.` and `@step what it lights: A sentence.` in a `:::flow`; its other lines are boxes and arrows.
    fn read_setting(&self, number: usize, found: &mut Vec<Passage>) {
        let line = self.line(number);
        let sentence = match line.text.trim_start().split_once(' ') {
            Some(("@about", sentence)) => sentence,
            Some(("@step", step)) => step.split_once(':').map_or("", |(_, sentence)| sentence),
            _ => return,
        };
        self.read_part(line, line.text.len() - sentence.len(), sentence, found);
    }

    /// Reads `part`, which begins at byte `at` of `line`.
    fn read_part(&self, line: &Line<'_>, at: usize, part: &str, found: &mut Vec<Passage>) {
        let before = line.text[..at].chars().count();
        read_text(part, line.start + before, found);
    }

    /// Reads the lines `first..=last` as Markdown, the ones that belong to `blocks` left out.
    fn read_markdown(
        &self,
        first: usize,
        last: usize,
        blocks: &[&Block],
        found: &mut Vec<Passage>,
    ) {
        if first > last || first > self.lines.len() {
            return;
        }
        let mut text = String::new();
        for number in first..=last {
            let line = self.line(number).text;
            // A blank line of the same length keeps every offset right.
            if is_inside(blocks, number) || is_fence_marker(line) {
                text.extend(line.chars().map(|c| if c == '\n' { '\n' } else { ' ' }));
            } else {
                text.push_str(line);
            }
        }
        read_text(&text, self.line(first).start, found);
    }
}

fn is_inside(blocks: &[&Block], line: usize) -> bool {
    blocks
        .iter()
        .any(|block| (block.line..=block.end_line).contains(&line))
}

/// A closing `:::` with nothing open, which the parser drops.
fn is_fence_marker(line: &str) -> bool {
    line.trim() == ":::"
}

/// A colour's name in a field: `Building | genuine.dev | the assistant | acc`.
fn is_tone(field: &str) -> bool {
    matches!(
        field,
        "acc" | "fnc" | "vio" | "grn" | "warn" | "bad" | "dim"
    )
}

/// Reads `markdown`, whose first character is character `start` of the draft.
fn read_text(markdown: &str, start: usize, found: &mut Vec<Passage>) {
    if markdown.trim().is_empty() {
        return;
    }
    let arena = Arena::new();
    let root = formula::parse(&arena, markdown, &codec_options());
    let characters: Vec<char> = markdown.chars().collect();
    let mut line_starts = vec![0];
    line_starts.extend(
        characters
            .iter()
            .enumerate()
            .filter(|(_, c)| **c == '\n')
            .map(|(at, _)| at + 1),
    );
    let mut reader = Reader {
        source: &characters,
        start,
        cursor: 0,
        end: 0,
        passage: Passage::default(),
        length: 0,
        removed: false,
        lost: true,
    };
    for block in root
        .descendants()
        .filter(|node| node.data().value.contains_inlines())
    {
        let lines = block.data().sourcepos;
        let line_start = |line: usize| line_starts.get(line).copied().unwrap_or(characters.len());
        reader.cursor = reader
            .cursor
            .max(line_start(lines.start.line.saturating_sub(1)));
        reader.end = line_start(lines.end.line.max(lines.start.line));
        for child in block.children() {
            reader.inline(child);
        }
        reader.length = 0;
        reader.lost = true;
        let passage = std::mem::take(&mut reader.passage);
        if !passage.runs.is_empty() {
            found.push(passage);
        }
    }
}

/// Builds one passage from the inline nodes of a block, following each word in the source behind the last one.
///
/// The parser's own positions are not used within a line: `formula::parse` adds backslashes to its copy of the text.
struct Reader<'a> {
    source: &'a [char],
    start: usize,
    cursor: usize,
    end: usize,
    passage: Passage,
    /// Characters in `passage.text`.
    length: usize,
    /// A footnote mark or a picture was just left out.
    removed: bool,
    /// The last word was not found, so the next one may stand anywhere behind it.
    lost: bool,
}

impl Reader<'_> {
    fn inline<'n>(&mut self, node: &'n AstNode<'n>) {
        let value = node.data().value.clone();
        match value {
            NodeValue::Text(text) => self.words(&text),
            NodeValue::SoftBreak | NodeValue::LineBreak => self.push(" "),
            NodeValue::Code(code) => self.stand_in(&code.literal),
            NodeValue::Math(math) => self.stand_in(&math.literal),
            NodeValue::HtmlInline(html) => self.stand_in(&html),
            NodeValue::FootnoteReference(reference) => {
                self.skip_past(&reference.name);
                self.removed = true;
            }
            NodeValue::Image(link) => {
                self.skip_past(&link.url);
                self.removed = true;
            }
            NodeValue::Link(link) => {
                let is_address = node.first_child().is_some_and(|child| {
                    matches!(&child.data().value, NodeValue::Text(text) if link.url.ends_with(text.as_ref()))
                });
                if is_address {
                    self.stand_in(&link.url);
                    return;
                }
                self.children(node);
                // The address, or the name of one given further down.
                self.lost = true;
            }
            NodeValue::WikiLink(link) => {
                let target: Vec<char> = link.url.chars().chain(['|']).collect();
                if let Some(at) = self.find(&target) {
                    self.cursor = at + target.len();
                }
                self.children(node);
            }
            _ => self.children(node),
        }
    }

    fn children<'n>(&mut self, node: &'n AstNode<'n>) {
        for child in node.children() {
            self.inline(child);
        }
    }

    fn words(&mut self, text: &str) {
        let mut rest = text;
        while !rest.is_empty() {
            let space = rest.len() - rest.trim_start().len();
            if !(self.removed && self.passage.text.ends_with(' ')) {
                self.push(&rest[..space]);
            }
            rest = &rest[space..];
            if rest.is_empty() {
                break;
            }
            let word = &rest[..rest.find(char::is_whitespace).unwrap_or(rest.len())];
            self.word(word);
            rest = &rest[word.len()..];
        }
    }

    fn word(&mut self, word: &str) {
        let letters: Vec<char> = word.chars().collect();
        let lost = std::mem::replace(&mut self.lost, false);
        // Only signs of Markdown stand between two words of a sentence. A word further on is another one.
        let found = self.find(&letters).filter(|at| {
            lost || !self.source[self.cursor..*at]
                .iter()
                .any(|c| c.is_alphanumeric())
        });
        if std::mem::replace(&mut self.removed, false)
            && word.starts_with(['.', ',', ';', ':', '!', '?', ')'])
            && self.passage.text.ends_with(' ')
        {
            // "word [^1]." reads "word.", not "word .".
            self.passage.text.pop();
            self.length -= 1;
        }
        let Some(at) = found else {
            // Written another way in the draft (`\*`, `&amp;`): read, but with no place to underline.
            self.lost = true;
            self.push(word);
            return;
        };
        let place = self.start + at;
        // A run that goes on where the last one stopped, spaces included, is one run.
        match self.passage.runs.last_mut() {
            Some((text, source, len))
                if place >= *source && place - *source == self.length - *text =>
            {
                *len = self.length - *text + letters.len();
            }
            _ => self.passage.runs.push((self.length, place, letters.len())),
        }
        self.cursor = at + letters.len();
        self.push(word);
    }

    fn stand_in(&mut self, literal: &str) {
        self.skip_past(literal);
        if self
            .passage
            .stand_ins
            .last()
            .is_some_and(|(_, end)| *end == self.length)
        {
            return;
        }
        let from = self.length;
        self.push(STAND_IN);
        self.passage.stand_ins.push((from, self.length));
    }

    fn skip_past(&mut self, literal: &str) {
        let letters: Vec<char> = literal.chars().collect();
        if let Some(at) = self.find(&letters) {
            self.cursor = at + letters.len();
        }
    }

    fn find(&self, letters: &[char]) -> Option<usize> {
        let rest = self.source.get(self.cursor..self.end)?;
        if letters.is_empty() {
            return Some(self.cursor);
        }
        rest.windows(letters.len())
            .position(|window| window == letters)
            .map(|at| self.cursor + at)
    }

    fn push(&mut self, text: &str) {
        self.passage.text.push_str(text);
        self.length += text.chars().count();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(markdown: &str) -> Vec<String> {
        passages(markdown)
            .into_iter()
            .map(|passage| passage.text)
            .collect()
    }

    /// Every word a passage maps back must be that word in the draft.
    fn assert_places(markdown: &str) {
        let draft: Vec<char> = markdown.chars().collect();
        for passage in passages(markdown) {
            let text: Vec<char> = passage.text.chars().collect();
            for (at, source, len) in &passage.runs {
                let written: Vec<char> = draft[*source..source + len]
                    .iter()
                    .map(|c| if *c == '\n' { ' ' } else { *c })
                    .collect();
                assert_eq!(text[*at..at + len], written, "{passage:?}");
            }
        }
    }

    #[test]
    fn a_sentence_keeps_its_shape_around_code_formulas_links_and_footnotes() {
        let draft = "Café: call `push` with $n + 1$, see [the **docs**](https://a.b/docs \"docs\") or [[hp|hazard pointers]] once [^1].\n\n[^1]: A note.\n";
        assert_eq!(
            texts(draft),
            [
                "Café: call thing with thing, see the docs or hazard pointers once.",
                "A note."
            ]
        );
        assert_places(draft);
    }

    #[test]
    fn escapes_and_entities_do_not_lose_the_words_after_them() {
        let draft = "A snake\\_case name &amp; the rest of it.";
        let passage = &passages(draft)[0];
        assert_eq!(passage.text, "A snake_case name & the rest of it.");
        let at = passage.text.find("rest").unwrap();
        let (from, to) = passage.in_source(at, at + 4).unwrap();
        assert_eq!(&draft[from..to], "rest");
        assert_places(draft);
    }

    #[test]
    fn blocks_give_their_words_and_not_their_settings() {
        let draft = ":::callout warn \"Heads up\"\nIt waits.\n:::\n\
            :::icon-cards accent\nshield | Safe by default | Nothing is lost.\n:::\n\
            :::tabs\n:::tab \"Why\"\n:::concept micro \"The idea\"\nIt is small.\n:::\n:::\n:::\n\
            :::now-status\nBuilding | the assistant | acc\n:::\n\
            :::signals\n:::signal Decision made\nWhy.\n:::\n:::\n\
            :::section system architecture\n:::\n\
            :::flow \"A queue\"\n@about It holds jobs.\napi fnc: API\napi -> queue: push\n@step api, api -> queue: The API writes.\n:::\n";
        assert_eq!(
            texts(draft),
            [
                "Heads up",
                "It waits.",
                "Safe by default",
                "Nothing is lost.",
                "Why",
                "The idea",
                "It is small.",
                "Building",
                "the assistant",
                "Decision made",
                "Why.",
                "system architecture",
                "A queue",
                "It holds jobs.",
                "The API writes."
            ]
        );
        assert_places(draft);
    }

    #[test]
    fn code_and_data_give_only_their_titles() {
        let draft = ":::diagram-sequence wide\n:::step \"The client asks.\"\n<svg><text>srvr</text></svg>\n:::\n:::\n\
            :::chart \"Latency\" ms lower\nq | a\nMutx | 1\n:::\n\
            :::codebase \"A queue\"\n```rust filename=\"src/main.rs\"\nmod quue;\n```\n:::step src/main.rs 1\nIt starts here.\n:::\n:::\n\
            ```rust\n:::callout\nfn mian() {}\n```\n";
        assert_eq!(
            texts(draft),
            ["The client asks.", "Latency", "A queue", "It starts here."]
        );
        assert_places(draft);
    }

    #[test]
    fn every_example_in_the_catalogue_maps_back_to_itself() {
        for spec in catalogue::DIRECTIVES {
            assert_places(spec.example);
        }
    }

    #[test]
    fn an_unclosed_block_and_a_stray_end_are_read_without_a_panic() {
        assert_eq!(texts(":::callout\nStill here."), ["Still here."]);
        assert_eq!(texts(":::\nText.\n:::"), ["Text."]);
        assert_eq!(texts(":::callout"), Vec::<String>::new());
    }

    #[test]
    fn a_card_gives_its_title_and_line_but_not_its_address() {
        let card =
            ":::link-card \"https://exmaple.org/teh\" \"B-tree pages\"\nHow they split.\n:::\n";
        assert_eq!(texts(card), ["B-tree pages", "How they split."]);
    }

    #[test]
    fn a_tab_gives_its_text_and_not_its_code() {
        let tabs = ":::tabs side-by-side\n:::tab \"Before\"\nIt waits.\n\n```rust\nlet teh = 1;\n```\n:::\n:::tab \"After\"\nIt runs.\n:::\n:::\n";
        assert_eq!(texts(tabs), ["Before", "It waits.", "After", "It runs."]);
    }
}
