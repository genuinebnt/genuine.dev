//! Finding words across everything written, and replacing the places the owner ticked (Author tools → Find and replace).
//!
//! Only what a reader reads is searched. Where a link leads, HTML tags, the names and options of `:::` blocks, footnote
//! names and fence headers are never part of a hit, because changing one breaks something the reader cannot see in the
//! sentence shown. Code (fences, `spans`, math, Mermaid) is searched only when asked.

use std::ops::Range;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// The most characters `find` or its replacement may have; the feature is for words, not passages.
const MAX_WORDS: usize = 200;
/// How much of the sentence is shown on each side of a hit.
const CONTEXT_CHARS: usize = 44;

/// What is looked for, and how strictly.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Search {
    pub find: String,
    #[serde(default)]
    pub match_capitals: bool,
    #[serde(default)]
    pub whole_words: bool,
    #[serde(default)]
    pub inside_code: bool,
}

/// One place the words stand, with the text around it for the owner to judge by.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Hit {
    pub before: String,
    pub found: String,
    pub after: String,
}

impl Search {
    pub fn parsed(mut self) -> Result<Self, DomainError> {
        self.find = self.find.split_whitespace().collect::<Vec<_>>().join(" ");
        if self.find.is_empty() {
            return Err(DomainError::Validation("type the words to find".to_owned()));
        }
        if self.find.chars().count() > MAX_WORDS {
            return Err(DomainError::Validation(format!(
                "find at most {MAX_WORDS} characters at a time"
            )));
        }
        Ok(self)
    }

    /// Every hit in Markdown, in order.
    pub fn in_markdown(&self, body: &str) -> Vec<Range<usize>> {
        let kept_out: Vec<Range<usize>> = regions(body)
            .into_iter()
            .filter(|region| !(self.inside_code && region.what == What::Code))
            .map(|region| region.at)
            .collect();
        self.places(body, &kept_out)
    }

    /// Every hit in a line without markup: a title, a summary.
    pub fn in_line(&self, text: &str) -> Vec<Range<usize>> {
        self.places(text, &[])
    }

    fn places(&self, text: &str, kept_out: &[Range<usize>]) -> Vec<Range<usize>> {
        let mut found = Vec::new();
        let mut from = 0;
        let mut region = 0;
        while from < text.len() {
            let next = from + text[from..].chars().next().map_or(1, char::len_utf8);
            while kept_out.get(region).is_some_and(|out| out.end <= from) {
                region += 1;
            }
            if let Some(end) = self.matches_at(text, from)
                && !kept_out.get(region).is_some_and(|out| out.start < end)
                && !(self.whole_words && in_a_longer_word(text, from, end))
            {
                found.push(from..end);
                from = end;
            } else {
                from = next;
            }
        }
        found
    }

    /// Where the words end when they stand at `from`. A space in them matches a line break too, since a paragraph's lines
    /// are one to a reader, but not the blank line between two.
    fn matches_at(&self, text: &str, from: usize) -> Option<usize> {
        let mut rest = text[from..].char_indices().peekable();
        let mut end = from;
        for wanted in self.find.chars() {
            if wanted == ' ' {
                let mut breaks = 0;
                let mut any = false;
                while let Some((at, space)) = rest.next_if(|(_, c)| c.is_whitespace()) {
                    breaks += usize::from(space == '\n');
                    any = true;
                    end = from + at + space.len_utf8();
                }
                if !any || breaks > 1 {
                    return None;
                }
                continue;
            }
            let (at, letter) = rest.next()?;
            let same = letter == wanted
                || !self.match_capitals && letter.to_lowercase().eq(wanted.to_lowercase());
            if !same {
                return None;
            }
            end = from + at + letter.len_utf8();
        }
        Some(end)
    }
}

/// `text` with the hits numbered in `ticked` (as [`Search::in_markdown`] or [`Search::in_line`] lists them) replaced.
pub fn replaced(text: &str, hits: &[Range<usize>], ticked: &[usize], with: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut from = 0;
    for (number, hit) in hits.iter().enumerate() {
        if ticked.contains(&number) {
            out.push_str(&text[from..hit.start]);
            out.push_str(with);
            from = hit.end;
        }
    }
    out.push_str(&text[from..]);
    out
}

/// A replacement the owner typed: one line, and it may be empty to take the words out.
pub fn parse_replacement(raw: &str) -> Result<String, DomainError> {
    if raw.contains(['\n', '\r']) || raw.chars().count() > MAX_WORDS {
        return Err(DomainError::Validation(format!(
            "replace with one line of at most {MAX_WORDS} characters"
        )));
    }
    Ok(raw.to_owned())
}

/// Each hit in Markdown with the words around it on its own line, as a reader sees them: without tags, link targets and
/// block names.
pub fn shown_in_markdown(body: &str, hits: &[Range<usize>]) -> Vec<Hit> {
    let machinery: Vec<Range<usize>> = regions(body)
        .into_iter()
        .filter(|region| region.what == What::Machinery)
        .map(|region| region.at)
        .collect();
    hits.iter().map(|at| hit_in(body, at, &machinery)).collect()
}

/// Each hit in a line of plain words (a title, a summary) with the words around it.
pub fn shown_in_line(text: &str, hits: &[Range<usize>]) -> Vec<Hit> {
    hits.iter().map(|at| hit_in(text, at, &[])).collect()
}

fn hit_in(text: &str, at: &Range<usize>, machinery: &[Range<usize>]) -> Hit {
    let line_start = text[..at.start].rfind('\n').map_or(0, |found| found + 1);
    let line_end = text[at.end..]
        .find('\n')
        .map_or(text.len(), |found| at.end + found);
    Hit {
        before: ending(&without(text, line_start..at.start, machinery)),
        found: text[at.clone()].to_owned(),
        after: beginning(&without(text, at.end..line_end, machinery)),
    }
}

/// The part of `text` at `at` without what lies in `left_out` (in order, no overlaps).
fn without(text: &str, at: Range<usize>, left_out: &[Range<usize>]) -> String {
    let mut out = String::with_capacity(at.len());
    let mut from = at.start;
    let first = left_out.partition_point(|region| region.end <= at.start);
    for region in left_out[first..]
        .iter()
        .take_while(|region| region.start < at.end)
    {
        out.push_str(&text[from..region.start.max(from)]);
        from = region.end.min(at.end);
    }
    out.push_str(&text[from..at.end]);
    out
}

/// The last words of a long run of text.
fn ending(text: &str) -> String {
    match text.char_indices().rev().nth(CONTEXT_CHARS) {
        Some((at, _)) => {
            let word = text[at..].find(' ').map_or(at, |space| at + space + 1);
            format!("…{}", &text[word..])
        }
        None => text.to_owned(),
    }
}

/// The first words of a long run of text.
fn beginning(text: &str) -> String {
    match text.char_indices().nth(CONTEXT_CHARS) {
        Some((at, _)) => format!("{}…", &text[..text[..at].rfind(' ').unwrap_or(at)]),
        None => text.to_owned(),
    }
}

/// The lines hits stand on, each with the numbers of its hits: a change to one of them is judged and made on its own, and
/// none holds words another one changes. Hits on one line, or running over a line break into it, share a passage.
pub fn passages(text: &str, hits: &[Range<usize>]) -> Vec<(Range<usize>, Vec<usize>)> {
    let mut found: Vec<(Range<usize>, Vec<usize>)> = Vec::new();
    for (number, hit) in hits.iter().enumerate() {
        let start = text[..hit.start].rfind('\n').map_or(0, |at| at + 1);
        let end = text[hit.end..]
            .find('\n')
            .map_or(text.len(), |at| hit.end + at);
        match found.last_mut() {
            Some((lines, numbers)) if start < lines.end => {
                lines.end = lines.end.max(end);
                numbers.push(number);
            }
            _ => found.push((start..end, vec![number])),
        }
    }
    found
}

fn in_a_longer_word(text: &str, from: usize, end: usize) -> bool {
    let joins = |c: char| c.is_alphanumeric() || c == '_';
    let starts_word = text[from..].chars().next().is_some_and(joins);
    let ends_word = text[..end].chars().next_back().is_some_and(joins);
    starts_word && text[..from].chars().next_back().is_some_and(joins)
        || ends_word && text[end..].chars().next().is_some_and(joins)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum What {
    /// Never part of a hit.
    Machinery,
    /// Part of a hit only when the owner looks inside code too.
    Code,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Region {
    at: Range<usize>,
    what: What,
}

/// Blocks whose body is a language of its own.
const CODE_BLOCKS: [&str; 2] = ["mermaid", "math"];
/// Blocks whose opening line is a heading in plain words.
const WORDED_BLOCKS: [&str; 3] = ["section", "eyebrow", "decision"];
/// Options of a block that readers see.
const SHOWN_OPTIONS: [&str; 5] = ["title", "caption", "alt", "label", "summary"];

/// The parts of `body` that are not a reader's words, in order and without overlaps.
fn regions(body: &str) -> Vec<Region> {
    let mut out = Regions::default();
    let mut fence: Option<(char, usize)> = None;
    let mut code_block = false;
    // Inline marks may cross line breaks, never a blank line, so plain lines are read a paragraph at a time.
    let mut paragraph: Option<Range<usize>> = None;
    let mut offset = 0;
    for line in body.split_inclusive('\n') {
        let at = offset..offset + line.len();
        offset = at.end;
        let trimmed = line.trim();
        let marker = fence_marker(trimmed);
        let closes = |open: (char, usize)| {
            marker.is_some_and(|(c, n)| c == open.0 && n >= open.1)
                && trimmed.chars().all(|c| c == open.0)
        };
        let is_block_line = trimmed.starts_with(":::");
        let plain = fence.is_none()
            && marker.is_none()
            && !is_block_line
            && !code_block
            && !trimmed.is_empty();
        if plain {
            let start = paragraph.as_ref().map_or(at.start, |open| open.start);
            paragraph = Some(start..at.end);
            continue;
        }
        if let Some(open) = paragraph.take() {
            inline(body, open, &mut out);
        }
        match (fence, marker) {
            (Some(open), _) if closes(open) => {
                fence = None;
                out.add(at, What::Machinery);
            }
            (Some(_), _) => out.add(at, What::Code),
            (None, Some(open)) => {
                fence = Some(open);
                out.add(at, What::Machinery);
            }
            (None, None) if is_block_line => {
                let name = trimmed.trim_start_matches(':').split_whitespace().next();
                code_block = name.is_some_and(|name| CODE_BLOCKS.contains(&name));
                block_line(body, at, &mut out);
            }
            (None, None) if code_block => out.add(at, What::Code),
            (None, None) => {}
        }
    }
    if let Some(open) = paragraph {
        inline(body, open, &mut out);
    }
    out.0
}

#[derive(Default)]
struct Regions(Vec<Region>);

impl Regions {
    fn add(&mut self, at: Range<usize>, what: What) {
        if !at.is_empty() {
            self.0.push(Region { at, what });
        }
    }
}

fn fence_marker(trimmed: &str) -> Option<(char, usize)> {
    let marker = trimmed.chars().next().filter(|c| matches!(c, '`' | '~'))?;
    let length = trimmed.chars().take_while(|c| *c == marker).count();
    // A line such as ```x``` is a code span, not a fence.
    (length >= 3 && !(marker == '`' && trimmed[length..].contains('`'))).then_some((marker, length))
}

/// A `:::name options` line: only its quoted words, its shown options and a plain-worded heading are the reader's.
fn block_line(body: &str, line: Range<usize>, out: &mut Regions) {
    let text = &body[line.clone()];
    let colons = text.len() - text.trim_start().trim_start_matches(':').len();
    let name_end = text[colons..]
        .find(char::is_whitespace)
        .map_or(text.len(), |space| colons + space);
    if WORDED_BLOCKS.contains(&text[colons..name_end].trim()) {
        out.add(line.start..line.start + name_end, What::Machinery);
        return;
    }
    let mut from = 0;
    let mut quote: Option<usize> = None;
    for (at, _) in text.match_indices('"') {
        let Some(open) = quote.take() else {
            quote = Some(at);
            continue;
        };
        let key = text[..open].strip_suffix('=').map(|before| {
            before
                .rsplit(char::is_whitespace)
                .next()
                .unwrap_or_default()
        });
        if key.is_none_or(|key| SHOWN_OPTIONS.contains(&key)) {
            out.add(line.start + from..line.start + open + 1, What::Machinery);
            from = at;
        }
    }
    out.add(line.start + from..line.end, What::Machinery);
}

/// The code spans, link targets, tags and names inside a run of text lines.
fn inline(body: &str, run: Range<usize>, out: &mut Regions) {
    let text = &body[run.clone()];
    let mut from = 0;
    while let Some(rest) = text.get(from..).filter(|rest| !rest.is_empty()) {
        let at_line_start = from == 0 || text.as_bytes()[from - 1] == b'\n';
        let (length, what) = match mark_at(rest, at_line_start) {
            Some((skip, length, what)) => {
                from += skip;
                (length, Some(what))
            }
            None => (rest.chars().next().map_or(1, char::len_utf8), None),
        };
        if let Some(what) = what {
            out.add(run.start + from..run.start + from + length, what);
        }
        from += length;
    }
}

/// The mark `rest` starts with: how much of it to leave as words first, how long the mark is, and what it is.
fn mark_at(rest: &str, at_line_start: bool) -> Option<(usize, usize, What)> {
    let until =
        |from: usize, end: &str| rest[from..].find(end).map(|found| from + found + end.len());
    let whole = |length: usize, what: What| Some((0, length, what));
    match rest.as_bytes()[0] {
        b'\\' => {
            let escaped = rest[1..].chars().next().map_or(0, char::len_utf8);
            whole(1 + escaped, What::Machinery)
        }
        b'`' => {
            let ticks = rest.bytes().take_while(|byte| *byte == b'`').count();
            let mut from = ticks;
            while let Some(found) = rest[from..].find('`') {
                let start = from + found;
                let run = rest[start..]
                    .bytes()
                    .take_while(|byte| *byte == b'`')
                    .count();
                if run == ticks {
                    return whole(start + run, What::Code);
                }
                from = start + run;
            }
            whole(ticks, What::Machinery)
        }
        b'$' if rest.starts_with("$$") => whole(until(2, "$$")?, What::Code),
        b'$' => {
            let line = rest.lines().next()?;
            let close = 1 + line[1..].find('$')?;
            let inside = &line[1..close];
            let is_math = !inside.is_empty()
                && !inside.starts_with(char::is_whitespace)
                && !inside.ends_with(char::is_whitespace)
                && !line[close + 1..].starts_with(|c: char| c.is_ascii_digit());
            if is_math {
                whole(close + 1, What::Code)
            } else {
                None
            }
        }
        b'<' if rest[1..]
            .starts_with(|c: char| c.is_ascii_alphabetic() || c == '/' || c == '!') =>
        {
            whole(until(1, ">")?, What::Machinery)
        }
        b']' if rest.starts_with("](") => {
            let mut depth = 0usize;
            for (at, letter) in rest[1..].char_indices() {
                match letter {
                    '(' => depth += 1,
                    ')' => depth -= 1,
                    _ => {}
                }
                if depth == 0 {
                    return whole(1 + at + 1, What::Machinery);
                }
            }
            None
        }
        b'[' if rest.starts_with("[[") => {
            let end = until(2, "]]")?;
            let label = rest[..end].find('|').map_or(end, |bar| bar + 1);
            whole(label, What::Machinery)
        }
        b'[' if rest.starts_with("[^") => whole(until(2, "]")?, What::Machinery),
        // `[name]: address`, on a line of its own.
        b'[' if at_line_start => {
            let line = rest.split_inclusive('\n').next()?;
            let names_an_address = line
                .find("]:")
                .is_some_and(|close| !line[1..close].contains(']'));
            if names_an_address {
                whole(line.len(), What::Machinery)
            } else {
                None
            }
        }
        b'{' if rest.starts_with("{#") => whole(until(2, "}")?, What::Machinery),
        b'h' | b'w'
            if ["https://", "http://", "www."]
                .iter()
                .any(|start| rest.starts_with(start)) =>
        {
            let end = rest
                .find(|c: char| c.is_whitespace() || matches!(c, ')' | '>' | '<' | ']' | '"'))
                .unwrap_or(rest.len());
            whole(end, What::Machinery)
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn search(find: &str) -> Search {
        Search {
            find: find.to_owned(),
            match_capitals: false,
            whole_words: true,
            inside_code: false,
        }
    }

    fn all_replaced(body: &str, search: &Search, with: &str) -> String {
        let hits = search.in_markdown(body);
        let every: Vec<usize> = (0..hits.len()).collect();
        replaced(body, &hits, &every, with)
    }

    #[test]
    fn only_the_words_a_reader_reads_are_replaced() {
        let body = "A socket, see [the socket page](/writing/socket \"socket\") and https://x.dev/socket.\n\n\
                    <img alt=\"socket\" src=\"socket.png\"> [[socket]] [[socket|a socket]] note[^socket]\n\n\
                    [socket]: https://socket.dev\n";
        assert_eq!(
            all_replaced(body, &search("socket"), "WebSocket"),
            "A WebSocket, see [the WebSocket page](/writing/socket \"socket\") and https://x.dev/socket.\n\n\
             <img alt=\"socket\" src=\"socket.png\"> [[socket]] [[socket|a WebSocket]] note[^socket]\n\n\
             [socket]: https://socket.dev\n"
        );
    }

    #[test]
    fn code_is_left_alone_unless_asked_and_a_fence_header_always_is() {
        let body = "Use `rust` or rust.\n\n```rust\nlet rust = 1;\n```\n\n:::mermaid\nrust --> go\n:::\n\nMore rust, $rust$.\n";
        assert_eq!(
            all_replaced(body, &search("rust"), "zig"),
            "Use `rust` or zig.\n\n```rust\nlet rust = 1;\n```\n\n:::mermaid\nrust --> go\n:::\n\nMore zig, $rust$.\n"
        );
        let too = Search {
            inside_code: true,
            ..search("rust")
        };
        assert_eq!(
            all_replaced(body, &too, "zig"),
            "Use `zig` or zig.\n\n```rust\nlet zig = 1;\n```\n\n:::mermaid\nzig --> go\n:::\n\nMore zig, $zig$.\n"
        );
    }

    #[test]
    fn a_block_keeps_its_name_and_options_and_its_title_is_words() {
        let body = ":::concept rust \"Why rust\"\nIn rust.\n:::\n\n:::section rust first\n\n:::image src=\"/rust.png\" caption=\"A rust gear\"\n:::\n";
        assert_eq!(
            all_replaced(body, &search("rust"), "zig"),
            ":::concept rust \"Why zig\"\nIn zig.\n:::\n\n:::section zig first\n\n:::image src=\"/rust.png\" caption=\"A zig gear\"\n:::\n"
        );
    }

    #[test]
    fn words_match_over_a_line_break_but_not_over_two_paragraphs() {
        let body = "One Web\nsocket.\n\nweb\n\nsocket, websockets";
        assert_eq!(
            all_replaced(body, &search("web socket"), "WebSocket"),
            "One WebSocket.\n\nweb\n\nsocket, websockets"
        );
        let exact = Search {
            match_capitals: true,
            ..search("web socket")
        };
        assert!(exact.in_markdown(body).is_empty());
        let loose = Search {
            whole_words: false,
            ..search("websocket")
        };
        assert_eq!(loose.in_markdown(body).len(), 1);
    }

    #[test]
    fn only_the_ticked_hits_change_and_each_is_shown_in_its_sentence() {
        let body = "First é cat. Second cat.\nThe quick brown fox jumps over the lazy dog while the old cat sleeps.";
        let hits = search("cat").in_markdown(body);
        assert_eq!(hits.len(), 3);
        assert_eq!(
            replaced(body, &hits, &[0, 2], "dog"),
            "First é dog. Second cat.\nThe quick brown fox jumps over the lazy dog while the old dog sleeps."
        );
        let shown = shown_in_markdown(body, &hits).remove(2);
        assert_eq!(shown.before, "…fox jumps over the lazy dog while the old ");
        assert_eq!(
            (shown.found.as_str(), shown.after.as_str()),
            ("cat", " sleeps.")
        );
    }

    #[test]
    fn a_hit_is_shown_among_the_words_a_reader_sees() {
        let body = ":::step \"The cat waits\"\n<text x=\"1\">old [cat](/cat) food</text>";
        let shown = shown_in_markdown(body, &search("cat").in_markdown(body));
        let words: Vec<(&str, &str)> = shown
            .iter()
            .map(|hit| (hit.before.as_str(), hit.after.as_str()))
            .collect();
        assert_eq!(words, [("The ", " waits"), ("old [", " food")]);
    }

    #[test]
    fn hits_on_one_line_share_a_passage_and_other_lines_stay_apart() {
        let body = "a cat and a cat\nno hit\nold\ncat here";
        let found = passages(body, &search("cat").in_markdown(body));
        assert_eq!(
            found
                .iter()
                .map(|(lines, hits)| (&body[lines.clone()], hits.len()))
                .collect::<Vec<_>>(),
            [("a cat and a cat", 2), ("cat here", 1)]
        );
        let over_a_break = passages(body, &search("old cat").in_markdown(body));
        assert_eq!(&body[over_a_break[0].0.clone()], "old\ncat here");
    }

    #[test]
    fn marks_that_never_close_and_odd_letters_are_read_to_the_end() {
        for body in [
            "`open cat",
            "[x](cat",
            "<b cat",
            "$ cat",
            "\\",
            "[[cat",
            "ß İ cat",
            "costs $5 and cat $6",
        ] {
            let _ = search("cat").in_markdown(body);
        }
        assert_eq!(search("cat").in_markdown("costs $5 and cat $6").len(), 1);
    }
}
