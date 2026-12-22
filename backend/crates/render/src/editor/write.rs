//! The editor document → Markdown.
//!
//! A direct writer rather than comrak's CommonMark formatter: comrak's escapes conservatively
//! and walks its own AST, which had to be built first, and together they cost more than the
//! JavaScript serializer the editor used before (see `frontend/bench/editorCodec.mjs`). This
//! one writes each node once, and escapes only what would otherwise parse as syntax.
//!
//! Correctness is checked from the other side: reading the output back with
//! [`super::parse_markdown`] must give the same document, and every seed document must render
//! to the same HTML after a round trip (`infra::seed` tests).

use super::text::children;
use super::*;
use crate::formula;

/// Write the editor's document back as Markdown, ending in one newline.
pub fn to_markdown(doc: &EditorNode) -> String {
    let blocks = match doc {
        EditorNode::Doc { content } => content.as_slice(),
        other => std::slice::from_ref(other),
    };
    let mut out = write_blocks(blocks);
    out.truncate(out.trim_end().len());
    out.push('\n');
    out
}

/// Blocks separated by blank lines.
fn write_blocks(blocks: &[EditorNode]) -> String {
    let mut out = String::new();
    let mut previous: Option<&EditorNode> = None;
    for block in blocks {
        // Two lists in a row would merge into one when read back; a different marker keeps
        // them apart (CommonMark starts a new list when the bullet or delimiter changes).
        let alternate = previous.is_some_and(|p| same_list_kind(p, block));
        let written = write_block(block, alternate);
        if !out.is_empty() {
            out.push_str("\n\n");
        }
        out.push_str(&written);
        previous = Some(block);
    }
    out
}

fn same_list_kind(a: &EditorNode, b: &EditorNode) -> bool {
    matches!(
        (a, b),
        (
            EditorNode::BulletList { .. } | EditorNode::TaskList { .. },
            EditorNode::BulletList { .. } | EditorNode::TaskList { .. }
        ) | (
            EditorNode::OrderedList { .. },
            EditorNode::OrderedList { .. }
        )
    )
}

fn write_block(block: &EditorNode, alternate: bool) -> String {
    match block {
        EditorNode::Doc { content } => write_blocks(content),
        EditorNode::Paragraph { content } => paragraph(content),
        EditorNode::Heading { attrs, content } => {
            let level = attrs.level.clamp(1, 6) as usize;
            let text = escape_heading_end(&inline_text(content, Context::Line));
            let hashes = "#".repeat(level);
            if text.is_empty() {
                hashes
            } else {
                format!("{hashes} {text}")
            }
        }
        EditorNode::Blockquote { content } => prefix_lines(&write_blocks(content), "> ", "> "),
        EditorNode::BulletList { attrs, content } => {
            let bullet = if alternate { "*" } else { "-" };
            list(content, attrs.tight, |_| format!("{bullet} "))
        }
        EditorNode::OrderedList { attrs, content } => {
            let delimiter = if alternate { ')' } else { '.' };
            list(content, attrs.tight, |index| {
                format!("{}{delimiter} ", attrs.start + index)
            })
        }
        EditorNode::TaskList { content } => {
            let bullet = if alternate { "*" } else { "-" };
            task_list(content, bullet)
        }
        EditorNode::ListItem { content } | EditorNode::TaskItem { content, .. } => {
            item_body(content, true)
        }
        EditorNode::CodeBlock { attrs, content } => code_block(attrs, content),
        EditorNode::HorizontalRule => "---".to_owned(),
        EditorNode::Table { attrs, content } => table(attrs, content),
        EditorNode::Callout { attrs, content } => {
            let mut opener = String::from(":::callout");
            if let Some(variant) = attrs.variant.as_deref().filter(|v| !v.is_empty()) {
                opener.push(' ');
                opener.push_str(variant);
            }
            push_quoted(&mut opener, &attrs.title);
            container(&opener, content)
        }
        EditorNode::Aside { attrs, content } => {
            let mut opener = String::from(":::aside");
            if !attrs.avatar.is_empty() {
                opener.push(' ');
                opener.push_str(&attrs.avatar);
            }
            push_quoted(&mut opener, &attrs.title);
            container(&opener, content)
        }
        EditorNode::Directive {
            attrs: DirectiveAttrs { source, .. },
        }
        | EditorNode::RawBlock {
            attrs: SourceAttrs { source },
        } => source.trim_end_matches('\n').to_owned(),
        // An inline node where a block belongs: keep it, as a paragraph.
        inline_node => paragraph(std::slice::from_ref(inline_node)),
    }
}

fn paragraph(content: &[EditorNode]) -> String {
    let text = inline_text(content, Context::Line);
    let mut out = String::with_capacity(text.len() + 4);
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            out.push('\n');
        }
        escape_line_start(line, index > 0, &mut out);
    }
    out
}

/// Prefix the first line with `first` and every later non-empty line with `rest`.
fn prefix_lines(text: &str, first: &str, rest: &str) -> String {
    let mut out = String::with_capacity(text.len() + 16);
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            out.push('\n');
        }
        let prefix = if index == 0 { first } else { rest };
        if line.is_empty() {
            out.push_str(prefix.trim_end());
        } else {
            out.push_str(prefix);
            out.push_str(line);
        }
    }
    out
}

fn list(items: &[EditorNode], tight: bool, marker: impl Fn(usize) -> String) -> String {
    let separator = if tight { "\n" } else { "\n\n" };
    items
        .iter()
        .enumerate()
        .map(|(index, item)| {
            let marker = marker(index);
            let body = match item {
                EditorNode::ListItem { content } => item_body(content, tight),
                other => write_block(other, false),
            };
            list_item(&marker, &body)
        })
        .collect::<Vec<_>>()
        .join(separator)
}

fn task_list(items: &[EditorNode], bullet: &str) -> String {
    items
        .iter()
        .map(|item| match item {
            EditorNode::TaskItem { attrs, content } => {
                let check = if attrs.checked { 'x' } else { ' ' };
                // The `[x] ` sits in the item's first paragraph; continuation lines indent to
                // the bullet's content column, not past the checkbox.
                let body = item_body(content, true);
                list_item(&format!("{bullet} "), &format!("[{check}] {body}"))
            }
            other => list_item(&format!("{bullet} "), &write_block(other, false)),
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn list_item(marker: &str, body: &str) -> String {
    if body.is_empty() {
        return marker.trim_end().to_owned();
    }
    prefix_lines(body, marker, &" ".repeat(marker.len()))
}

/// An item's blocks. In a tight list they sit on consecutive lines, except two paragraphs,
/// which would merge without a blank line between them.
fn item_body(blocks: &[EditorNode], tight: bool) -> String {
    let mut out = String::new();
    for (index, block) in blocks.iter().enumerate() {
        if index > 0 {
            let both_paragraphs = matches!(blocks[index - 1], EditorNode::Paragraph { .. })
                && matches!(block, EditorNode::Paragraph { .. });
            out.push_str(if tight && !both_paragraphs {
                "\n"
            } else {
                "\n\n"
            });
        }
        let alternate = index > 0 && same_list_kind(&blocks[index - 1], block);
        out.push_str(&write_block(block, alternate));
    }
    out
}

fn code_block(attrs: &CodeBlockAttrs, content: &[EditorNode]) -> String {
    let code = plain_text(content);
    let longest_run = longest_run(&code, '`');
    let fence = "`".repeat((longest_run + 1).max(3));
    format!("{fence}{}\n{code}\n{fence}", fence_info(attrs))
}

/// The info string for `attrs`, in the form the renderer reads.
fn fence_info(attrs: &CodeBlockAttrs) -> String {
    let mut info = attrs.language.clone().unwrap_or_default();
    let mut push = |key: &str, value: &str| {
        if !info.is_empty() {
            info.push(' ');
        }
        info.push_str(key);
        info.push_str("=\"");
        info.push_str(&value.replace('"', ""));
        info.push('"');
    };
    if let Some(filename) = attrs.filename.as_deref().filter(|f| !f.is_empty()) {
        push("filename", filename);
    }
    if let Some(highlight) = attrs.highlight.as_deref().filter(|h| !h.is_empty()) {
        push("highlight", highlight);
    }
    if attrs.wrap {
        push("wrap", "true");
    }
    if !attrs.line_numbers {
        push("linenos", "false");
    }
    if attrs.runnable {
        push("run", "true");
    }
    info
}

fn table(attrs: &TableAttrs, rows: &[EditorNode]) -> String {
    let rows: Vec<Vec<String>> =
        rows.iter()
            .filter_map(|row| match row {
                EditorNode::TableRow { content } => Some(
                    content
                        .iter()
                        .map(|cell| match cell {
                            EditorNode::TableCell { content }
                            | EditorNode::TableHeader { content } => cell_text(content),
                            _ => String::new(),
                        })
                        .collect(),
                ),
                _ => None,
            })
            .collect();
    let width = rows.iter().map(Vec::len).max().unwrap_or(0).max(1);
    let line = |cells: &[String]| {
        let mut out = String::from("|");
        for column in 0..width {
            out.push(' ');
            out.push_str(cells.get(column).map_or("", String::as_str));
            out.push_str(" |");
        }
        out
    };
    let delimiter = (0..width)
        .map(
            |column| match attrs.alignments.get(column).cloned().flatten().as_deref() {
                Some("left") => ":---",
                Some("center") => ":---:",
                Some("right") => "---:",
                _ => "---",
            },
        )
        .collect::<Vec<_>>();
    let mut out = line(rows.first().map_or(&[][..], Vec::as_slice));
    out.push('\n');
    out.push_str(&line(
        &delimiter
            .iter()
            .map(|d| (*d).to_owned())
            .collect::<Vec<_>>(),
    ));
    for row in rows.iter().skip(1) {
        out.push('\n');
        out.push_str(&line(row));
    }
    out
}

/// What stands between two lines of a cell: GFM gives a cell one line of source, and this is the only break it can hold.
const CELL_BREAK: &str = "<br>";

/// A cell is one line of source, and any `|` in it ends the cell unless escaped, in a code span or a link as much as in text.
fn cell_text(blocks: &[EditorNode]) -> String {
    let mut lines = Vec::new();
    cell_lines(blocks, &mut lines);
    lines.join(CELL_BREAK).replace('|', "\\|")
}

/// The lines of text in `blocks`. The editor only puts paragraphs in a cell; anything else is written as the words it holds,
/// because a cell has no Markdown for it and leaving it out would lose them.
fn cell_lines(blocks: &[EditorNode], lines: &mut Vec<String>) {
    for block in blocks {
        match block {
            EditorNode::Paragraph { content } | EditorNode::Heading { content, .. } => {
                lines.push(inline_text(content, Context::Cell));
            }
            EditorNode::CodeBlock { content, .. } => source_lines(&plain_text(content), lines),
            EditorNode::Directive {
                attrs: DirectiveAttrs { source, .. },
            }
            | EditorNode::RawBlock {
                attrs: SourceAttrs { source },
            } => source_lines(source, lines),
            other => cell_lines(children(other), lines),
        }
    }
}

fn source_lines(source: &str, lines: &mut Vec<String>) {
    lines.extend(source.lines().map(|line| {
        let mut written = String::new();
        escape_text(line, None, &mut written);
        settle_dollars(written)
    }));
}

fn push_quoted(opener: &mut String, title: &str) {
    if title.is_empty() {
        return;
    }
    // The argument grammar has no escape for `"`; a curly quote reads the same on the page.
    opener.push_str(" \"");
    opener.push_str(&title.replace('"', "\u{201d}"));
    opener.push('"');
}

fn container(opener: &str, content: &[EditorNode]) -> String {
    let body = write_blocks(content);
    if body.trim().is_empty() {
        format!("{opener}\n:::")
    } else {
        format!("{opener}\n{body}\n:::")
    }
}

// ── inline ──────────────────────────────────────────────────────────────────

/// Where inline text ends up, which decides what needs escaping.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Context {
    Line,
    /// Inside a table cell, where a newline ends the row.
    Cell,
}

fn inline_text(nodes: &[EditorNode], context: Context) -> String {
    let mut out = String::new();
    write_inlines(nodes, &[], context, Edges::default(), &mut out);
    settle_dollars(out)
}

/// The characters just outside a run of inlines, which decide whether an emphasis delimiter
/// at the run's edge works; while the run is written they are in another buffer.
#[derive(Clone, Copy, Default)]
struct Edges {
    before: Side,
    after: Side,
}

/// One side's neighbour, seen two ways.
#[derive(Clone, Copy, Default, PartialEq, Eq)]
struct Side {
    /// The character right there, which a delimiter of the same kind would merge with
    /// (`*a*` then `**b**` is a `***` run).
    touching: Option<char>,
    /// The character CommonMark's flanking rules see. comrak looks through strikethrough's
    /// `~` for it, so in `**~~#~~**` the bold flanks `#`.
    flanking: Option<char>,
}

impl Side {
    fn plain(c: Option<char>) -> Side {
        Side {
            touching: c,
            flanking: c,
        }
    }

    /// The side of `text` that faces the run: its last character when `text` comes before.
    fn facing(text: &str, before: bool) -> Option<Side> {
        let (touching, flanking) = if before {
            (
                text.chars().last(),
                text.trim_end_matches('~').chars().last(),
            )
        } else {
            (
                text.chars().next(),
                text.trim_start_matches('~').chars().next(),
            )
        };
        touching.map(|touching| Side {
            touching: Some(touching),
            flanking,
        })
    }

    /// `self`, where it's only a `~` delimiter, looked through to `beyond`.
    fn or_beyond(self, beyond: Side) -> Side {
        Side {
            touching: self.touching,
            flanking: self.flanking.or(beyond.flanking),
        }
    }

    fn differs_from(&self, other: &Side) -> bool {
        Neighbour::of(self.touching) != Neighbour::of(other.touching)
            || Neighbour::of(self.flanking) != Neighbour::of(other.flanking)
    }
}

impl Edges {
    /// Inside a construct that wraps its content in `delimiter`.
    fn delimited(delimiter: char) -> Edges {
        Edges {
            before: Side::plain(Some(delimiter)),
            after: Side::plain(Some(delimiter)),
        }
    }
}

/// The order marks nest in, outermost first. Links wrap emphasis; code is always a leaf.
fn mark_rank(mark: &Mark) -> u8 {
    match mark {
        Mark::Link { .. } => 0,
        Mark::Wikilink { .. } => 1,
        Mark::Bold => 2,
        Mark::Italic => 3,
        Mark::Strike => 4,
        Mark::Code => 5,
    }
}

fn marks_of(node: &EditorNode) -> &[Mark] {
    match node {
        EditorNode::Text { marks, .. }
        | EditorNode::HardBreak { marks }
        | EditorNode::Image { marks, .. } => marks,
        _ => &[],
    }
}

/// Write inline nodes, opening each mark once for the whole run that carries it:
/// `**a *b* c**`, never `**a*****b*****c**`.
fn write_inlines(
    nodes: &[EditorNode],
    open: &[Mark],
    context: Context,
    edges: Edges,
    out: &mut String,
) {
    // Whether a run's closing delimiter works depends on what's written after it, which is
    // predicted from the next node before that's written. Where the next run's own emphasis
    // turns out to have no Markdown and is left off, the prediction was wrong, so the line is
    // written again knowing what actually follows. Each pass corrects at least one run.
    let start = out.len();
    let mut corrections: Vec<(usize, Side)> = Vec::new();
    for pass in 0..=nodes.len() {
        let predictions = write_runs(nodes, open, context, edges, &corrections, out, start);
        let wrong: Vec<(usize, Side)> = predictions
            .into_iter()
            .filter_map(|prediction| {
                let actual = Side::facing(&out[prediction.at..], false)
                    .map_or(edges.after, |side| side.or_beyond(edges.after));
                actual
                    .differs_from(&prediction.after)
                    .then_some((prediction.next_index, actual))
            })
            .collect();
        if wrong.is_empty() || pass == nodes.len() {
            return;
        }
        corrections.retain(|(index, _)| wrong.iter().all(|(wrong_index, _)| wrong_index != index));
        corrections.extend(wrong);
        out.truncate(start);
    }
}

/// What follows a run, as far as its closing delimiter is concerned.
#[derive(PartialEq, Eq)]
enum Neighbour {
    Space,
    Star,
    Underscore,
    Punctuation,
    Word,
}

impl Neighbour {
    fn of(c: Option<char>) -> Neighbour {
        match c {
            None => Neighbour::Space,
            Some(c) if c.is_whitespace() => Neighbour::Space,
            Some('*') => Neighbour::Star,
            Some('_') => Neighbour::Underscore,
            Some(c) if is_punctuation(c) => Neighbour::Punctuation,
            Some(_) => Neighbour::Word,
        }
    }
}

/// The character a run was written expecting after it, and where in the output that is.
struct Prediction {
    next_index: usize,
    at: usize,
    after: Side,
}

fn write_runs(
    nodes: &[EditorNode],
    open: &[Mark],
    context: Context,
    edges: Edges,
    corrections: &[(usize, Side)],
    out: &mut String,
    start: usize,
) -> Vec<Prediction> {
    let mut predictions = Vec::new();
    let mut index = 0;
    while index < nodes.len() {
        let Some(mark) = mark_to_open(&nodes[index..], open) else {
            // Every mark this text carries is already open: write the whole stretch of such
            // text at once, so escaping sees across node boundaries (`<` then `b>` is a tag)
            // and adjacent code spans don't fuse into one longer fence (`` `a``b` ``).
            let code = |node: &EditorNode| marks_of(node).contains(&Mark::Code);
            let stretch: Vec<&str> = nodes[index..]
                .iter()
                .take_while(|node| {
                    marks_of(node)
                        .iter()
                        .all(|m| *m == Mark::Code || open.contains(m))
                })
                .map_while(|node| match node {
                    EditorNode::Text { text, .. } if code(node) == code(&nodes[index]) => {
                        Some(text.as_str())
                    }
                    _ => None,
                })
                .collect();
            match (stretch.is_empty(), code(&nodes[index])) {
                (true, _) => {
                    write_leaf(&nodes[index], context, out);
                    index += 1;
                }
                (false, is_code) => {
                    let text = stretch.concat();
                    if is_code {
                        code_span(&text, out);
                    } else {
                        let next_index = index + stretch.len();
                        let after = side_after(nodes, next_index, open, edges, corrections);
                        escape_text(&text, after.touching, out);
                        // What follows decides whether a dollar closes a formula.
                        if text.contains('$') && next_index < nodes.len() {
                            predictions.push(Prediction {
                                next_index,
                                at: out.len(),
                                after,
                            });
                        }
                    }
                    index += stretch.len();
                }
            }
            continue;
        };
        let run_end = index
            + nodes[index..]
                .iter()
                .take_while(|node| marks_of(node).contains(&mark))
                .count();
        let run_edges = Edges {
            before: Side::facing(&out[start..], true)
                .map_or(edges.before, |side| side.or_beyond(edges.before)),
            after: side_after(nodes, run_end, open, edges, corrections),
        };
        let mut inner_open = open.to_vec();
        inner_open.push(mark.clone());
        let run = Run {
            nodes: &nodes[index..run_end],
            open: &inner_open,
            context,
            edges: run_edges,
        };
        write_marked(&mark, &run, out);
        if run_end < nodes.len() {
            predictions.push(Prediction {
                next_index: run_end,
                at: out.len(),
                after: run_edges.after,
            });
        }
        index = run_end;
    }
    predictions
}

/// What is written from `next_index` on begins with: as an earlier pass found it, or as the next node predicts.
fn side_after(
    nodes: &[EditorNode],
    next_index: usize,
    open: &[Mark],
    edges: Edges,
    corrections: &[(usize, Side)],
) -> Side {
    match corrections.iter().find(|(next, _)| *next == next_index) {
        Some((_, actual)) => *actual,
        None if next_index < nodes.len() => leading_side(&nodes[next_index..], open),
        None => edges.after,
    }
}

/// A run of inlines that all carry one mark, with the marks already open around it.
struct Run<'a> {
    nodes: &'a [EditorNode],
    /// Every mark open inside the run, the run's own last.
    open: &'a [Mark],
    context: Context,
    edges: Edges,
}

impl Run<'_> {
    fn write(&self, edges: Edges, out: &mut String) {
        write_inlines(self.nodes, self.open, self.context, edges, out);
    }
}

fn write_marked(mark: &Mark, run: &Run, out: &mut String) {
    match mark {
        Mark::Link { attrs } => {
            let text = plain_text(run.nodes);
            let is_autolink = text == attrs.href
                && attrs.title.is_none()
                && ["http://", "https://", "mailto:"]
                    .iter()
                    .any(|scheme| attrs.href.starts_with(scheme))
                && !attrs.href.contains(['<', '>', ' ']);
            if is_autolink {
                out.push('<');
                out.push_str(&attrs.href);
                out.push('>');
                return;
            }
            out.push('[');
            run.write(Edges::delimited('['), out);
            out.push_str("](");
            write_destination(&attrs.href, out);
            if let Some(title) = attrs.title.as_deref().filter(|t| !t.is_empty()) {
                out.push_str(" \"");
                out.push_str(&title.replace('\\', "\\\\").replace('"', "\\\""));
                out.push('"');
            }
            out.push(')');
        }
        Mark::Wikilink { attrs } => {
            let label = plain_text(run.nodes).replace("]]", "] ]");
            out.push_str("[[");
            out.push_str(&attrs.target);
            if label != attrs.target {
                out.push('|');
                out.push_str(&label);
            }
            out.push_str("]]");
        }
        Mark::Bold | Mark::Italic | Mark::Strike => write_emphasis(mark, run, out),
        Mark::Code => run.write(run.edges, out),
    }
}

/// Bold, italic or strikethrough: delimiters around the run, where Markdown can express them.
fn write_emphasis(mark: &Mark, run: &Run, out: &mut String) {
    // `*`, as the site's posts are written; `_` where `*` would merge with a neighbouring `*`
    // into one run (`*a***b**`), which parses by delimiter-length rules rather than as written.
    let delimiters: &[&str] = match mark {
        Mark::Bold => &["**", "__"],
        Mark::Italic => &["*", "_"],
        _ => &["~~"],
    };
    let start = out.len();
    for delimiter in delimiters {
        run.write(inner_edges(mark, delimiter, run.edges), out);
        if let Some((open_at, close_at)) = emphasis(delimiter, &out[start..], run.edges) {
            out.insert_str(start + close_at, delimiter);
            out.insert_str(start + open_at, delimiter);
            return;
        }
        out.truncate(start);
    }
    // There's no Markdown for this emphasis (`a*`x`*` is literal), so it's left off rather
    // than written as stray delimiters.
    run.write(run.edges, out);
}

fn inner_edges(mark: &Mark, delimiter: &str, outer: Edges) -> Edges {
    let delimiter = delimiter.chars().next();
    match mark {
        // Seen through, so what's inside strikethrough flanks what's outside it.
        Mark::Strike => Edges {
            before: Side {
                touching: delimiter,
                flanking: outer.before.flanking,
            },
            after: Side {
                touching: delimiter,
                flanking: outer.after.flanking,
            },
        },
        _ => Edges {
            before: Side::plain(delimiter),
            after: Side::plain(delimiter),
        },
    }
}

/// Where in `inner` the opening and closing `delimiter` go, or `None` where they wouldn't
/// open and close as written.
fn emphasis(delimiter: &str, inner: &str, edges: Edges) -> Option<(usize, usize)> {
    // Delimiters only work flush against the text they wrap (`** a**` is literal), so
    // surrounding spaces move outside the mark.
    let core = inner.trim_matches(' ');
    if core.is_empty() {
        return None;
    }
    let lead = &inner[..inner.len() - inner.trim_start_matches(' ').len()];
    let trail = &inner[inner.trim_end_matches(' ').len()..];
    let space = Side::plain(Some(' '));
    let before = if lead.is_empty() { edges.before } else { space };
    let after = if trail.is_empty() { edges.after } else { space };
    let delimiter_char = delimiter.chars().next()?;

    // A delimiter beside the same character, outside or in, merges with it into one longer
    // run (`*a***b**`, ` ***a** b*`), which parses by delimiter-length rules rather than as
    // written. Spaces moved out of the content can bring that about, so it's checked here.
    let merges = before.touching == Some(delimiter_char)
        || after.touching == Some(delimiter_char)
        || core.starts_with(delimiter_char)
        || core.ends_with(delimiter_char);
    // `_` can't open or close inside a word.
    let inside_word = delimiter_char == '_'
        && [before.flanking, after.flanking]
            .into_iter()
            .flatten()
            .any(|c| !is_punctuation(c) && !c.is_whitespace());
    if merges || inside_word {
        return None;
    }

    // Flanking: a delimiter run beside punctuation on its inside only opens (closes) with
    // whitespace or punctuation on its outside (`**Postgres `x`**,` closes; `a*`x`*` doesn't
    // open). And comrak looks through strikethrough's `~`, so `**~~#~~**` flanks as `**#**`.
    let inside_first = core.trim_start_matches('~').chars().next();
    let inside_last = core.trim_end_matches('~').chars().last();
    let loose = |c: Option<char>| c.is_none_or(|c| c.is_whitespace() || is_punctuation(c));
    let opens = !inside_first.is_some_and(is_punctuation) || loose(before.flanking);
    let closes = !inside_last.is_some_and(is_punctuation) || loose(after.flanking);
    (opens && closes).then_some((lead.len(), inner.len() - trail.len()))
}

/// CommonMark's "Unicode punctuation character": ASCII punctuation and the Unicode `P` and `S`
/// categories, approximated by "neither a letter, a digit nor whitespace".
fn is_punctuation(c: char) -> bool {
    !c.is_alphanumeric() && !c.is_whitespace()
}

/// The character a mark's Markdown starts with.
fn delimiter_char(mark: &Mark) -> char {
    match mark {
        Mark::Link { .. } | Mark::Wikilink { .. } => '[',
        Mark::Bold | Mark::Italic => '*',
        Mark::Strike => '~',
        Mark::Code => '`',
    }
}

/// The next mark to open at the start of `nodes`. Links first, since emphasis can nest in a
/// link but not straddle one; then whichever emphasis runs longest, so a mark that carries on
/// into the next node stays open across it (`~~*a*b~~`, not `~~*a*~~~~b~~`).
fn mark_to_open(nodes: &[EditorNode], open: &[Mark]) -> Option<Mark> {
    let run_length = |mark: &Mark| {
        nodes
            .iter()
            .take_while(|node| marks_of(node).contains(mark))
            .count()
    };
    marks_of(nodes.first()?)
        .iter()
        .filter(|mark| **mark != Mark::Code && !open.contains(mark))
        .min_by_key(|mark| {
            let is_link = matches!(mark, Mark::Link { .. } | Mark::Wikilink { .. });
            (!is_link, usize::MAX - run_length(mark), mark_rank(mark))
        })
        .cloned()
}

/// How the start of `nodes` will be written, given the marks already open: a delimiter, or
/// the first character of the content.
fn leading_side(nodes: &[EditorNode], open: &[Mark]) -> Side {
    match mark_to_open(nodes, open) {
        Some(Mark::Strike) => {
            let mut inside = open.to_vec();
            inside.push(Mark::Strike);
            Side {
                touching: Some('~'),
                flanking: leading_side(nodes, &inside).flanking,
            }
        }
        Some(mark) => Side::plain(Some(delimiter_char(&mark))),
        None => Side::plain(match nodes.first() {
            Some(EditorNode::Text { text, marks }) if marks.contains(&Mark::Code) => Some('`'),
            Some(EditorNode::Text { text, .. }) => text.chars().next(),
            Some(EditorNode::HardBreak { .. }) => Some('\\'),
            Some(EditorNode::Image { .. }) => Some('!'),
            Some(EditorNode::FootnoteReference { .. }) => Some('['),
            Some(EditorNode::RawInline { attrs }) => attrs.source.chars().next(),
            _ => None,
        }),
    }
}

fn write_destination(href: &str, out: &mut String) {
    if href.is_empty() || href.contains([' ', '(', ')', '<', '>']) {
        out.push('<');
        out.push_str(&href.replace('>', "%3E").replace('<', "%3C"));
        out.push('>');
    } else {
        out.push_str(href);
    }
}

fn write_leaf(node: &EditorNode, context: Context, out: &mut String) {
    match node {
        EditorNode::HardBreak { .. } => match context {
            Context::Line => out.push_str("\\\n"),
            Context::Cell => out.push_str(CELL_BREAK),
        },
        EditorNode::Image { attrs, .. } => {
            out.push_str("![");
            escape_text(attrs.alt.as_deref().unwrap_or_default(), Some(']'), out);
            out.push_str("](");
            write_destination(&attrs.src, out);
            if let Some(title) = attrs.title.as_deref().filter(|t| !t.is_empty()) {
                out.push_str(" \"");
                out.push_str(&title.replace('\\', "\\\\").replace('"', "\\\""));
                out.push('"');
            }
            out.push(')');
        }
        EditorNode::FootnoteReference { attrs } => {
            out.push_str("[^");
            out.push_str(&attrs.label);
            out.push(']');
        }
        EditorNode::RawInline { attrs } => out.push_str(&attrs.source),
        _ => {}
    }
}

fn code_span(text: &str, out: &mut String) {
    let text = text.replace('\n', " ");
    let ticks = "`".repeat(longest_run(&text, '`') + 1);
    // A space keeps a leading or trailing backtick from joining the fence; CommonMark strips
    // exactly one space from each side when both are present.
    let pad = text.starts_with('`')
        || text.ends_with('`')
        || (text.starts_with(' ') && text.ends_with(' ') && !text.trim().is_empty());
    out.push_str(&ticks);
    if pad {
        out.push(' ');
    }
    out.push_str(&text);
    if pad {
        out.push(' ');
    }
    out.push_str(&ticks);
}

/// Escape what would otherwise be read as inline syntax. `after` is the character that follows the text.
fn escape_text(text: &str, after: Option<char>, out: &mut String) {
    let special = |b: u8| {
        matches!(
            b,
            b'\\' | b'*' | b'`' | b'[' | b']' | b'~' | b'_' | b'<' | b'&' | b'$' | b'\n'
        )
    };
    if !text.bytes().any(special) {
        out.push_str(text);
        return;
    }
    let mut previous = out.chars().last();
    let mut chars = text.char_indices().peekable();
    while let Some((index, ch)) = chars.next() {
        if ch == '$' {
            let length = write_dollars(previous, &text[index..], after, out);
            previous = text[..index + length].chars().next_back();
            while chars.next_if(|&(at, _)| at < index + length).is_some() {}
            continue;
        }
        let next = chars.peek().map(|&(_, c)| c);
        let rest = &text[index + ch.len_utf8()..];
        let escape = match ch {
            '\\' | '*' | '`' | '[' | ']' | '~' => true,
            // `_` can't open or close emphasis inside a word: `snake_case` stays as typed.
            '_' => {
                !(previous.is_some_and(char::is_alphanumeric)
                    && next.is_some_and(char::is_alphanumeric))
            }
            // At the end of the text, what follows is written separately and could complete a
            // tag or an entity, so these are escaped there regardless. Trailing spaces count as
            // the end: the parser drops them at the end of a line, and the output must read
            // back to itself.
            '<' | '&' if rest.trim_start().is_empty() => true,
            '<' => next.is_some_and(|n| n.is_ascii_alphabetic() || matches!(n, '/' | '!' | '?')),
            '&' => may_form_entity(rest),
            _ => false,
        };
        if escape {
            out.push('\\');
        }
        out.push(if ch == '\n' { ' ' } else { ch });
        previous = Some(ch);
    }
}

/// Writes the dollars `text` begins with and gives how much of `text` that covers: a whole formula exactly as it stands, or
/// the dollars alone, each as an [`OPEN_DOLLAR`].
fn write_dollars(
    previous: Option<char>,
    text: &str,
    after: Option<char>,
    out: &mut String,
) -> usize {
    let Some(length) = formula::length_at_start(previous, text, after) else {
        let count = text.bytes().take_while(|&byte| byte == b'$').count();
        out.extend(std::iter::repeat_n(OPEN_DOLLAR, count));
        return count;
    };
    out.push_str(&text[..length].replace('\n', " "));
    length
}

/// Stands for a dollar that is not part of a formula until its line is whole: only then is it known whether another one, past
/// the end of some bold say, would make a formula with it. No text holds this character: a parser replaces it.
const OPEN_DOLLAR: char = '\0';

/// Turns every [`OPEN_DOLLAR`] into a dollar, escaped where the parser would begin a formula with it. The ones before that
/// are escaped too: they would look past it for a partner.
fn settle_dollars(line: String) -> String {
    if !line.contains(OPEN_DOLLAR) {
        return line;
    }
    let read = line.replace(OPEN_DOLLAR, "$");
    let mut unescaped_from = 0;
    let mut at = 0;
    while let Some(next) = line[at..].find(OPEN_DOLLAR) {
        at += next;
        let before = read[..at].chars().next_back();
        if formula::length_at_start(before, &read[at..], None).is_some() {
            at += 1;
            unescaped_from = at;
        } else {
            at += line[at..].chars().take_while(|&c| c == OPEN_DOLLAR).count();
        }
    }
    line[..unescaped_from].replace(OPEN_DOLLAR, "\\$") + &read[unescaped_from..]
}

/// Whether an `&` before `rest` is, or could become, a character reference such as `&amp;` or
/// `&#38;`. A name that runs to the end of the text counts: the next run is written straight
/// after it (`&#1` then a `;` whose bold has no Markdown would read back as one character).
fn may_form_entity(rest: &str) -> bool {
    match rest
        .bytes()
        .position(|b| !(b.is_ascii_alphanumeric() || b == b'#'))
    {
        Some(name) => name > 0 && rest.as_bytes()[name] == b';',
        None => true,
    }
}

/// Escape a paragraph line that would otherwise start a block: a heading, quote, list item,
/// fence, table row or directive. `continuation` lines (after a hard break) also must not turn
/// the line above into a setext heading.
fn escape_line_start(line: &str, continuation: bool, out: &mut String) {
    // Leading spaces are dropped by the parser anyway, and four of them would start code.
    let line = line.trim_start_matches(' ');
    let digits = line.bytes().take_while(u8::is_ascii_digit).count();
    let ordered_marker = (1..=9).contains(&digits)
        && matches!(line.as_bytes().get(digits), Some(b'.' | b')'))
        && line[digits + 1..]
            .chars()
            .next()
            .is_none_or(char::is_whitespace);
    // A line can't start a backtick fence: literal backticks are escaped, and a code span's
    // closing backticks make an info string a fence can't have.
    let escape_at = match line.as_bytes().first() {
        _ if line.starts_with(":::") => Some(0),
        Some(b'#' | b'>' | b'-' | b'+' | b'|') => Some(0),
        Some(b'=') if continuation => Some(0),
        _ if ordered_marker => Some(digits),
        _ => None,
    };
    match escape_at {
        Some(at) => {
            out.push_str(&line[..at]);
            out.push('\\');
            out.push_str(&line[at..]);
        }
        None => out.push_str(line),
    }
}

/// A heading ending in ` #` would lose it as a closing sequence.
fn escape_heading_end(text: &str) -> String {
    let trimmed = text.trim_end_matches('#');
    if trimmed.len() < text.len() && (trimmed.is_empty() || trimmed.ends_with(' ')) {
        format!("{trimmed}\\{}", &text[trimmed.len()..])
    } else {
        text.to_owned()
    }
}

fn longest_run(text: &str, ch: char) -> usize {
    let (mut longest, mut current) = (0, 0);
    for c in text.chars() {
        current = if c == ch { current + 1 } else { 0 };
        longest = longest.max(current);
    }
    longest
}

fn plain_text(content: &[EditorNode]) -> String {
    let mut text = String::new();
    for node in content {
        match node {
            EditorNode::Text { text: t, .. } => text.push_str(t),
            EditorNode::HardBreak { .. } => text.push('\n'),
            _ => {}
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    /// One character and the marks it carries; how a paragraph reads, independent of how its
    /// text nodes happen to be split.
    type MarkedChar = (char, bool, bool, bool, bool);

    fn marked_chars(content: &[EditorNode]) -> Vec<MarkedChar> {
        let mut chars = Vec::new();
        for node in content {
            let EditorNode::Text { text, marks } = node else {
                continue;
            };
            let has = |mark: Mark| marks.contains(&mark);
            let code = has(Mark::Code);
            for c in text.chars() {
                // Emphasis can't start or end on a space, so the writer moves edge spaces
                // outside it: a space's emphasis isn't part of the contract, its code mark is.
                let styled = !c.is_whitespace();
                chars.push((
                    c,
                    styled && has(Mark::Bold),
                    styled && has(Mark::Italic),
                    styled && has(Mark::Strike),
                    code,
                ));
            }
        }
        chars
    }

    fn paragraph_of(doc: &EditorNode) -> Vec<EditorNode> {
        match doc {
            EditorNode::Doc { content } => match content.as_slice() {
                [EditorNode::Paragraph { content }] => content.clone(),
                other => panic!("expected one paragraph, got {other:?}"),
            },
            other => panic!("expected a document, got {other:?}"),
        }
    }

    fn text_node(alphabet: &'static str, with_code: bool) -> impl Strategy<Value = EditorNode> {
        let text = proptest::string::string_regex(alphabet).unwrap();
        (text, any::<[bool; 4]>()).prop_map(move |(text, [bold, italic, strike, code])| {
            let code = code && with_code;
            // Emphasis on code next to other code can be inexpressible (its backticks are
            // punctuation) and the spans then fuse; that's covered, mark by mark, below.
            let (bold, italic, strike) = if code {
                (false, false, false)
            } else {
                (bold, italic, strike)
            };
            let marks = [
                (bold, Mark::Bold),
                (italic, Mark::Italic),
                (strike, Mark::Strike),
                (code, Mark::Code),
            ]
            .into_iter()
            .filter_map(|(on, mark)| on.then_some(mark))
            .collect();
            EditorNode::Text { text, marks }
        })
    }

    /// The characters Markdown gives meaning to, plus enough plain ones to form words.
    const SYNTAX: &str = r"[a-z1 *_`~\[\]()<>!#&;|\\:=+.\-é$]{1,8}";
    /// Space-separated words: emphasis can't always close against a word character (`~~*a*~~b`
    /// has no Markdown), so these runs are bounded by spaces; inside words is tested by name.
    const WORDS: &str = r" [a-zé1]{1,6} ";

    fn paragraph(content: Vec<EditorNode>) -> EditorNode {
        EditorNode::Doc {
            content: vec![EditorNode::Paragraph { content }],
        }
    }

    fn trimmed(mut chars: Vec<MarkedChar>) -> Vec<MarkedChar> {
        while chars.first().is_some_and(|c| c.0 == ' ' && !c.4) {
            chars.remove(0);
        }
        while chars.last().is_some_and(|c| c.0 == ' ' && !c.4) {
            chars.pop();
        }
        chars
    }

    fn letters(chars: &[MarkedChar]) -> String {
        chars.iter().map(|c| c.0).collect()
    }

    #[test]
    fn an_entity_split_across_marks_reads_back_as_text() {
        let text = |text: &str, marks: Vec<Mark>| EditorNode::Text {
            text: text.to_owned(),
            marks,
        };
        for (first, second) in [("&#1", ";"), ("&am", "p;"), ("&", "lt;")] {
            let content = vec![text(first, vec![]), text(second, vec![Mark::Bold])];
            let markdown = to_markdown(&paragraph(content.clone()));
            let read_back = paragraph_of(&parse_markdown(&markdown));
            assert_eq!(
                letters(&marked_chars(&read_back)),
                letters(&marked_chars(&content)),
                "markdown: {markdown:?}"
            );
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(2000))]

        /// Whatever the text, it reads back character for character, and saves settle. (Emphasis Markdown can't express, such as italic code right after
        /// a letter, is the one thing allowed to be lost.)
        #[test]
        fn any_text_reads_back_as_written(content in proptest::collection::vec(text_node(SYNTAX, true), 1..6)) {
            let expected = trimmed(marked_chars(&content));
            prop_assume!(!expected.is_empty());
            let markdown = to_markdown(&paragraph(content));
            let read_back = parse_markdown(&markdown);
            prop_assert_eq!(letters(&marked_chars(&paragraph_of(&read_back))), letters(&expected), "markdown: {:?}", markdown);
            // Escaping at node boundaries is conservative, and emphasis Markdown can't express
            // is dropped, which joins nodes; so a save of what was read back can differ, in
            // escapes only. Saving once more after that changes nothing.
            let mut saved = to_markdown(&read_back);
            for _ in 0..2 {
                let again = to_markdown(&parse_markdown(&saved));
                if again == saved {
                    break;
                }
                saved = again;
            }
            prop_assert_eq!(to_markdown(&parse_markdown(&saved)), saved.clone(), "markdown: {:?}", saved);
        }

        /// Between words, every combination of emphasis survives exactly. (Code is left out: its
        /// backticks are punctuation, so e.g. bold code against a letter has no Markdown.)
        #[test]
        fn marks_on_words_read_back_exactly(content in proptest::collection::vec(text_node(WORDS, false), 1..6)) {
            let expected = trimmed(marked_chars(&content));
            prop_assume!(!expected.is_empty());
            let markdown = to_markdown(&paragraph(content));
            let read_back = parse_markdown(&markdown);
            prop_assert_eq!(marked_chars(&paragraph_of(&read_back)), expected, "markdown: {:?}", markdown);
        }
    }
}
