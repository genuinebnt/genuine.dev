//! Typed block operations on a document's Markdown (docs/AGENT-PLAN.md §63 H5): wrap a block in a directive, change a
//! directive's arguments, move a block, start a new section at a block.
//!
//! A block is what the author sees as one unit: a paragraph, a list, a fenced code block, a whole `:::` directive with
//! everything inside it. Blocks are addressed by a quote, the same text-quote anchor `docs.replace_text` uses, because stable
//! ids in the Markdown were rejected (§39). Each operation returns an [`Edit`]: the exact text to replace and what to put
//! there, so the result is an ordinary change of a few blocks, and the rest of the document stays byte for byte as it was.
//! Nothing here saves; the tool that calls it proposes the edit.

/// A change of one stretch of the document: the exact words to replace and the words that replace them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Edit {
    pub quote: String,
    pub replacement: String,
}

/// Why an operation cannot be made, in words the model can act on.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum BlockError {
    #[error("`quote` is empty; give a few exact words from the block")]
    EmptyQuote,
    #[error("`{0}` is not in the document exactly as written; read it again and copy the words")]
    NotFound(String),
    #[error("{OVER_ESCAPED}")]
    OverEscaped,
    #[error("`{0}` appears {1} times; add neighbouring words so it matches one block")]
    Ambiguous(String, usize),
    #[error("`{0}` runs across more than one block; quote words from inside a single block")]
    AcrossBlocks(String),
    #[error("a directive name is a lowercase word, such as `callout`")]
    BadDirectiveName,
    #[error("the block at `{0}` is not a directive, so it has no arguments to change")]
    NotADirective(String),
    #[error("those two blocks are the same one")]
    SameBlock,
    #[error("the blocks are {0} characters apart; move one that is closer, or move it in steps")]
    TooFarApart(usize),
    #[error("a section title is one line of words")]
    BadTitle,
    #[error("`{0}` is already in the document")]
    NothingChanges(String),
}

/// What a model is told when its words are in the document but for a backslash before each quotation mark. Small models copy
/// `:::flow "Write path"` that way out of a JSON answer, and told only that the words are not there they send the same again.
pub const OVER_ESCAPED: &str = "the document has these words, but with plain quotation marks: leave out the backslash \
    before each quotation mark, and do the same in the text you want in their place";

/// Whether `quote` is in `body` once the backslashes before its quotation marks are gone.
pub fn is_over_escaped(body: &str, quote: &str) -> bool {
    quote.contains("\\\"") && body.contains(&quote.replace("\\\"", "\""))
}

/// The most text one edit may span, matching what a single `docs.replace_text` takes.
pub const MAX_SPAN_CHARS: usize = 4_000;

/// One block's place in the document, as byte offsets (`start..end` is the block's own text, without the blank lines
/// between it and its neighbours).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Span {
    pub start: usize,
    pub end: usize,
}

/// The top-level blocks of `body`: runs of lines separated by blank lines, except that a fenced code block and a `:::`
/// directive are one block however many blank lines they hold.
pub fn blocks(body: &str) -> Vec<Span> {
    let mut found = Vec::new();
    let mut open: Option<usize> = None;
    let mut last_end = 0;
    let mut fence: Option<(char, usize)> = None;
    let mut depth = 0usize;
    let mut offset = 0;
    for line in body.split_inclusive('\n') {
        let text = line.trim_end_matches(['\n', '\r']);
        let trimmed = text.trim();
        let here = offset;
        offset += line.len();
        if let Some((marker, length)) = fence {
            if closes_fence(trimmed, marker, length) {
                fence = None;
            }
            last_end = here + text.len();
            continue;
        }
        if let Some(opened) = fence_opener(trimmed) {
            fence = Some(opened);
            open.get_or_insert(here);
            last_end = here + text.len();
            continue;
        }
        if trimmed.starts_with(":::") && !trimmed.starts_with("\\:::") {
            if trimmed == ":::" {
                depth = depth.saturating_sub(1);
            } else {
                depth += 1;
            }
            open.get_or_insert(here);
            last_end = here + text.len();
            continue;
        }
        if trimmed.is_empty() && depth == 0 {
            if let Some(start) = open.take() {
                found.push(Span {
                    start,
                    end: last_end,
                });
            }
            continue;
        }
        open.get_or_insert(here);
        last_end = here + text.len();
    }
    if let Some(start) = open {
        found.push(Span {
            start,
            end: last_end,
        });
    }
    found
}

/// Which paragraph of `body` holds `passage`, counted from 1 the way a reader would: headings, code, lists and other blocks
/// do not count. The passage is what someone read on the page, so marks such as `*` and line breaks make no difference.
pub fn paragraph_holding(body: &str, passage: &str) -> Option<usize> {
    let letters = |text: &str| -> String { text.chars().filter(|c| c.is_alphanumeric()).collect() };
    let wanted = letters(passage);
    if wanted.is_empty() {
        return None;
    }
    let mut paragraphs = 0;
    for span in blocks(body) {
        let text = &body[span.start..span.end];
        let is_paragraph = is_paragraph(text);
        paragraphs += usize::from(is_paragraph);
        if letters(text).contains(&wanted) {
            return is_paragraph.then_some(paragraphs);
        }
    }
    None
}

fn is_paragraph(block: &str) -> bool {
    let start = block.trim_start();
    let listed = start
        .trim_start_matches(|c: char| c.is_ascii_digit())
        .starts_with(". ")
        || ["- ", "* ", "+ "]
            .iter()
            .any(|mark| start.starts_with(mark));
    !listed
        && fence_opener(start).is_none()
        && !start.starts_with(['#', '>', '|', '<', ':', '!', '$'])
}

fn fence_opener(trimmed: &str) -> Option<(char, usize)> {
    let marker = trimmed.chars().next().filter(|c| *c == '`' || *c == '~')?;
    let length = trimmed.chars().take_while(|c| *c == marker).count();
    (length >= 3).then_some((marker, length))
}

fn closes_fence(trimmed: &str, marker: char, length: usize) -> bool {
    let run = trimmed.chars().take_while(|c| *c == marker).count();
    run >= length && trimmed.chars().all(|c| c == marker)
}

/// The one block that contains `quote`. The quote must be in the document once and inside one block.
pub fn block_with<'a>(body: &'a str, quote: &str) -> Result<(usize, Span, &'a str), BlockError> {
    if quote.trim().is_empty() {
        return Err(BlockError::EmptyQuote);
    }
    let mut hits = body.match_indices(quote);
    let first = hits.next().ok_or_else(|| {
        if is_over_escaped(body, quote) {
            BlockError::OverEscaped
        } else {
            BlockError::NotFound(shorten(quote))
        }
    })?;
    let count = 1 + hits.count();
    if count > 1 {
        return Err(BlockError::Ambiguous(shorten(quote), count));
    }
    let (at, end) = (first.0, first.0 + quote.len());
    let all = blocks(body);
    let (index, span) = all
        .iter()
        .enumerate()
        .find(|(_, span)| span.start <= at && at < span.end)
        .ok_or_else(|| BlockError::NotFound(shorten(quote)))?;
    if end > span.end {
        return Err(BlockError::AcrossBlocks(shorten(quote)));
    }
    Ok((index, span.clone(), &body[span.start..span.end]))
}

fn shorten(quote: &str) -> String {
    let words: String = quote.chars().take(60).collect();
    if quote.chars().count() > 60 {
        format!("{words}…")
    } else {
        words
    }
}

fn valid_directive_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 40
        && name.starts_with(|c: char| c.is_ascii_lowercase())
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// The opening line of a directive: `:::name` and its arguments.
fn opening_line(name: &str, args: &str) -> String {
    let args = args.trim();
    if args.is_empty() {
        format!(":::{name}")
    } else {
        format!(":::{name} {args}")
    }
}

/// Puts `block` on its own, just after the block that holds `quote`.
pub fn insert_after(body: &str, quote: &str, block: &str) -> Result<Edit, BlockError> {
    let (_, _, anchor) = block_with(body, quote)?;
    Ok(Edit {
        quote: anchor.to_owned(),
        replacement: format!("{anchor}\n\n{block}"),
    })
}

/// Wraps the block that holds `quote` in `:::directive args … :::`.
pub fn wrap_in_directive(
    body: &str,
    quote: &str,
    directive: &str,
    args: &str,
) -> Result<Edit, BlockError> {
    if !valid_directive_name(directive) {
        return Err(BlockError::BadDirectiveName);
    }
    let (_, _, block) = block_with(body, quote)?;
    if args.contains('\n') {
        return Err(BlockError::BadTitle);
    }
    Ok(Edit {
        quote: block.to_owned(),
        replacement: format!("{}\n{block}\n:::", opening_line(directive, args)),
    })
}

/// Changes the arguments on the opening line of the directive that holds `quote`, keeping its name and its body.
pub fn set_directive_args(body: &str, quote: &str, args: &str) -> Result<Edit, BlockError> {
    if args.contains('\n') {
        return Err(BlockError::BadTitle);
    }
    let (_, _, block) = block_with(body, quote)?;
    let (first, rest) = block.split_once('\n').unwrap_or((block, ""));
    let name = first
        .trim()
        .strip_prefix(":::")
        .map(|after| after.split_whitespace().next().unwrap_or(""))
        .filter(|name| !name.is_empty())
        .ok_or_else(|| BlockError::NotADirective(shorten(quote)))?;
    let opening = opening_line(name, args);
    if opening == first.trim() {
        return Err(BlockError::NothingChanges(opening));
    }
    let replacement = if rest.is_empty() {
        opening
    } else {
        format!("{opening}\n{rest}")
    };
    Ok(Edit {
        quote: block.to_owned(),
        replacement,
    })
}

/// Moves the block that holds `quote` to just after (or before) the block that holds `anchor`. The edit spans the two blocks
/// and what lies between them, so the blocks around them keep their places.
pub fn move_block(body: &str, quote: &str, anchor: &str, after: bool) -> Result<Edit, BlockError> {
    let (from_index, from, moved) = block_with(body, quote)?;
    let (to_index, to, target) = block_with(body, anchor)?;
    if from_index == to_index {
        return Err(BlockError::SameBlock);
    }
    let moving_down = from_index < to_index;
    let (first, last) = if moving_down {
        (&from, &to)
    } else {
        (&to, &from)
    };
    let span = &body[first.start..last.end];
    if span.chars().count() > MAX_SPAN_CHARS {
        return Err(BlockError::TooFarApart(span.chars().count()));
    }
    let between = body[first.end..last.start].trim_matches(['\n', '\r']);
    let order: [&str; 3] = match (moving_down, after) {
        (true, true) => [between, target, moved],
        (true, false) => [between, moved, target],
        (false, true) => [target, moved, between],
        (false, false) => [moved, target, between],
    };
    let replacement = order
        .iter()
        .filter(|part| !part.is_empty())
        .copied()
        .collect::<Vec<_>>()
        .join("\n\n");
    Ok(Edit {
        quote: span.to_owned(),
        replacement,
    })
}

/// Starts a new section at the block that holds `quote`: a heading of `level` (2 to 4) with `title`, just before it.
pub fn split_section(body: &str, quote: &str, title: &str, level: u8) -> Result<Edit, BlockError> {
    let title = title.trim();
    if title.is_empty() || title.contains('\n') || title.chars().count() > 120 {
        return Err(BlockError::BadTitle);
    }
    let (_, _, block) = block_with(body, quote)?;
    let level = level.clamp(2, 4);
    Ok(Edit {
        quote: block.to_owned(),
        replacement: format!("{} {title}\n\n{block}", "#".repeat(usize::from(level))),
    })
}

/// One heading of a document and the words under it up to the next heading.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Section {
    /// 1 to 6.
    pub level: u8,
    pub title: String,
    /// 1-based line of the heading.
    pub line: usize,
    /// Words in the blocks under it, before the next heading of any level.
    pub words: usize,
    /// What it holds that is not running text, in order: a directive's name with its title, `code`, `table` or `picture`.
    pub shows: Vec<String>,
}

/// The document's headings in order, with the words before the first heading as `None` level-0 text counted separately.
/// A `#` inside a fenced block or a directive's body is not a heading.
pub fn outline(body: &str) -> (usize, Vec<Section>) {
    let mut intro_words = 0;
    let mut sections: Vec<Section> = Vec::new();
    for span in blocks(body) {
        let text = &body[span.start..span.end];
        let line = body[..span.start].matches('\n').count() + 1;
        match heading_of(text) {
            Some((level, title)) => sections.push(Section {
                level,
                title,
                line,
                words: 0,
                shows: Vec::new(),
            }),
            None => {
                let words = text.split_whitespace().count();
                match sections.last_mut() {
                    Some(section) => {
                        section.words += words;
                        section.shows.extend(shown_by(text));
                    }
                    None => intro_words += words,
                }
            }
        }
    }
    (intro_words, sections)
}

/// Part of a section, as it is written.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct SectionText {
    pub title: String,
    /// 1-based line of the document that `markdown` begins on.
    pub line: usize,
    pub markdown: String,
    /// The line to read on from when the section is longer than what was asked for.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_line: Option<usize>,
}

/// The source of the section under the heading `title`, with the smaller headings below it, from its heading or from
/// `from_line`: whole lines, at most `max_bytes` of them and at least one. An empty title is the text before the first
/// heading, and the title of a block is the section that holds it. `None` when there is neither.
pub fn section_text(
    body: &str,
    title: &str,
    from_line: Option<usize>,
    max_bytes: usize,
) -> Option<SectionText> {
    let (_, sections) = outline(body);
    let plain = |text: &str| text.trim_start_matches('#').trim().to_lowercase();
    let (title, first, next_heading) = if plain(title).is_empty() {
        (String::new(), 1, sections.first())
    } else {
        let holds_the_block = |section: &Section| {
            let named = format!("“{}”", plain(title));
            section
                .shows
                .iter()
                .any(|shown| shown.to_lowercase().ends_with(&named))
        };
        let at = sections
            .iter()
            .position(|section| plain(&section.title) == plain(title))
            .or_else(|| sections.iter().position(holds_the_block))?;
        let own = &sections[at];
        let next = sections[at + 1..]
            .iter()
            .find(|section| section.level <= own.level);
        (own.title.clone(), own.line, next)
    };
    let past_the_end = next_heading.map_or(usize::MAX, |section| section.line);
    let start = from_line.unwrap_or(first).max(first);
    let mut markdown = String::new();
    let mut next_line = None;
    for (index, line) in body.split_inclusive('\n').enumerate() {
        let number = index + 1;
        if number < start {
            continue;
        }
        if number >= past_the_end {
            break;
        }
        if !markdown.is_empty() && markdown.len() + line.len() > max_bytes {
            next_line = Some(number);
            break;
        }
        markdown.push_str(line);
    }
    Some(SectionText {
        title,
        line: start,
        markdown: markdown.trim_end().to_owned(),
        next_line,
    })
}

/// The name of what a block shows besides running text, with the title it was given: an ask names a drawing by its title.
fn shown_by(block: &str) -> Option<String> {
    let first = block.trim_start();
    if let Some(directive) = first.strip_prefix(":::") {
        let name = directive
            .trim_start_matches(':')
            .split_whitespace()
            .next()?;
        let title = directive
            .lines()
            .next()
            .and_then(|line| line.split('"').nth(1));
        return Some(match title {
            Some(title) if !title.trim().is_empty() => format!("{name} “{}”", title.trim()),
            _ => name.to_owned(),
        });
    }
    let kind = match first {
        _ if first.starts_with("```") || first.starts_with("~~~") => "code",
        _ if first.starts_with('|') => "table",
        _ if first.starts_with("![") => "picture",
        _ => return None,
    };
    Some(kind.to_owned())
}

/// `## Title` on a block of its own.
fn heading_of(block: &str) -> Option<(u8, String)> {
    if block.contains('\n') {
        return None;
    }
    let level = block.chars().take_while(|c| *c == '#').count();
    let title = block[level..].strip_prefix(' ')?.trim();
    ((1..=6).contains(&level) && !title.is_empty()).then(|| (level as u8, title.to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const DOC: &str = "Intro paragraph.\n\n```rust\nfn main() {\n\n    println!(\"hi\");\n}\n```\n\n:::callout info\nA note.\n\nWith two paragraphs.\n:::\n\n- one\n- two\n\nClosing words.\n";

    fn apply(body: &str, edit: &Edit) -> String {
        assert_eq!(body.matches(&edit.quote).count(), 1, "the quote is unique");
        body.replacen(&edit.quote, &edit.replacement, 1)
    }

    #[test]
    fn a_passage_is_found_in_its_paragraph_whatever_marks_it_carries() {
        let body = "# Title\n\nFirst one.\n\n```rust\nlet x = 1;\n```\n\nThe **latency**\nnumber, by region.\n\n- 1. a list\n";
        assert_eq!(paragraph_holding(body, "latency number"), Some(2));
        assert_eq!(paragraph_holding(body, "First one."), Some(1));
        assert_eq!(paragraph_holding(body, "let x = 1"), None);
        assert_eq!(paragraph_holding(body, "gone from the draft"), None);
        assert_eq!(paragraph_holding(body, ""), None);
    }

    fn texts(body: &str) -> Vec<&str> {
        blocks(body)
            .into_iter()
            .map(|span| &body[span.start..span.end])
            .collect()
    }

    #[test]
    fn a_fenced_block_and_a_directive_stay_one_block_across_their_blank_lines() {
        let found = texts(DOC);

        assert_eq!(found.len(), 5);
        assert!(found[1].starts_with("```rust") && found[1].ends_with("```"));
        assert!(found[2].starts_with(":::callout") && found[2].ends_with(":::"));
        assert_eq!(found[4], "Closing words.");
    }

    #[test]
    fn wrapping_a_block_changes_only_that_block() {
        let edit =
            wrap_in_directive(DOC, "Closing words", "callout", "warn \"Heads up\"").expect("edit");

        let after = apply(DOC, &edit);

        assert!(after.ends_with("\n\n:::callout warn \"Heads up\"\nClosing words.\n:::\n"));
        assert_eq!(
            after.replace(
                ":::callout warn \"Heads up\"\nClosing words.\n:::",
                "Closing words."
            ),
            DOC
        );
    }

    #[test]
    fn a_quote_that_is_missing_repeated_or_spans_blocks_is_refused_with_why() {
        assert_eq!(
            block_with(DOC, "no such words").unwrap_err(),
            BlockError::NotFound("no such words".to_owned())
        );
        assert_eq!(
            block_with(
                ":::flow \"Write path\"\na -> b\n:::",
                r#":::flow \"Write path\""#
            )
            .unwrap_err(),
            BlockError::OverEscaped
        );
        assert!(matches!(
            block_with(DOC, "paragraph").unwrap_err(),
            BlockError::Ambiguous(_, 2)
        ));
        assert!(matches!(
            block_with(DOC, "Intro paragraph.\n\n```rust").unwrap_err(),
            BlockError::AcrossBlocks(_)
        ));
        assert_eq!(block_with(DOC, "  ").unwrap_err(), BlockError::EmptyQuote);
    }

    #[test]
    fn changing_a_directives_arguments_keeps_its_name_and_body() {
        let edit = set_directive_args(DOC, "A note.", "warn \"Careful\"").expect("edit");

        let after = apply(DOC, &edit);

        assert!(
            after.contains(":::callout warn \"Careful\"\nA note.\n\nWith two paragraphs.\n:::")
        );
        assert!(matches!(
            set_directive_args(DOC, "Closing words.", "x").unwrap_err(),
            BlockError::NotADirective(_)
        ));
        assert!(matches!(
            set_directive_args(DOC, "A note.", "info").unwrap_err(),
            BlockError::NothingChanges(_)
        ));
    }

    #[test]
    fn moving_a_block_reorders_it_and_leaves_every_other_block_alone() {
        let down = move_block(DOC, "Intro paragraph.", "With two paragraphs.", true).expect("edit");
        let up = move_block(DOC, "Closing words.", "Intro paragraph.", false).expect("edit");

        let moved_down = apply(DOC, &down);
        let moved_up = apply(DOC, &up);

        let mut before: Vec<&str> = texts(DOC);
        let mut after_down: Vec<&str> = texts(&moved_down);
        let mut after_up: Vec<&str> = texts(&moved_up);
        assert_eq!(texts(&moved_down).last().copied(), Some("Closing words."));
        assert_eq!(
            texts(&moved_down)[2],
            "Intro paragraph.",
            "after the directive, before the list"
        );
        assert_eq!(texts(&moved_up)[0], "Closing words.");
        assert_eq!(texts(&moved_up)[1], "Intro paragraph.");
        before.sort_unstable();
        after_down.sort_unstable();
        after_up.sort_unstable();
        assert_eq!(before, after_down, "no block was lost or changed");
        assert_eq!(before, after_up);
        assert_eq!(
            move_block(DOC, "A note.", "With two paragraphs.", true).unwrap_err(),
            BlockError::SameBlock
        );
    }

    #[test]
    fn a_section_is_found_by_the_title_of_a_drawing_in_it() {
        let body = "## One\n\nWords.\n\n## Two\n\n:::flow \"The timer thread\"\na -> b\n:::\n";

        assert_eq!(outline(body).1[1].shows, ["flow “The timer thread”"]);
        let read = section_text(body, "the timer thread", None, 1000).expect("a section");
        assert_eq!(read.title, "Two");
    }

    #[test]
    fn a_section_is_read_as_it_is_written_up_to_the_next_heading_of_its_level() {
        let body = "Opening.\n\n## One\n\n```sh\n# not a heading\n```\n\n### Under it\n\nMore.\n\n## Two\n\nEnd.\n";
        let read = |title, from, max| section_text(body, title, from, max);

        let one = read("## one", None, 1_000).expect("found");
        assert_eq!((one.line, one.next_line), (3, None));
        assert_eq!(
            one.markdown,
            "## One\n\n```sh\n# not a heading\n```\n\n### Under it\n\nMore."
        );
        assert_eq!(read("", None, 1_000).expect("found").markdown, "Opening.");
        assert_eq!(read("Three", None, 1_000), None);

        let start = read("One", None, 14).expect("found");
        assert_eq!(start.next_line, Some(6));
        let rest = read("One", start.next_line, 1_000).expect("found");
        assert_eq!(
            rest.markdown,
            "# not a heading\n```\n\n### Under it\n\nMore."
        );
    }

    #[test]
    fn the_outline_lists_headings_with_their_lines_and_the_words_under_each() {
        let body = "Opening words here.\n\n## One\n\nthree little words\n\n```\n# not a heading\n```\n\n### Two\n\nfour small words here\n";

        let (intro, sections) = outline(body);

        assert_eq!(intro, 3);
        let seen: Vec<(u8, &str, usize, usize)> = sections
            .iter()
            .map(|s| (s.level, s.title.as_str(), s.line, s.words))
            .collect();
        assert_eq!(seen, [(2, "One", 3, 9), (3, "Two", 11, 4)]);
    }

    #[test]
    fn a_new_section_starts_just_before_the_block_it_is_asked_at() {
        let edit = split_section(DOC, "Closing words.", "Wrapping up", 2).expect("edit");

        let after = apply(DOC, &edit);

        assert!(after.ends_with("- two\n\n## Wrapping up\n\nClosing words.\n"));
        assert_eq!(
            split_section(DOC, "Closing words.", "  ", 2).unwrap_err(),
            BlockError::BadTitle
        );
    }
}
