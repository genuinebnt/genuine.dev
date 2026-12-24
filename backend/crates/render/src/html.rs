//! Markdown renderer (comrak, plus syntect where the `highlight` feature is on) with a
//! directive preprocessor.
//!
//! Custom `:::directive` fences are pre-processed before the Comrak pass.
//! Each registered handler takes the fence name, an optional argument line,
//! and the inner markdown body — it returns raw HTML that is stitched back
//! into the document before the comrak + syntect pass runs on the rest.
//!
//! Directives supported (mirrors `ui_mockups.html`):
//!   aside, callout, cards (+ card), matrix (+ mrow), accordion (+ phase),
//!   grid (+ gitem), signals (+ signal), tabs (+ tab, tab-panel), timeline, icon-cards,
//!   uses-section, now-status, now-progress, now-chips, now-reading,
//!   eyebrow, meta-pills, mermaid, math (display math block for client KaTeX; `$…$` in a sentence is comrak's).
//!
//! Fenced code blocks are parsed together with the directives (`directive::FencedCode`), then
//! highlighted with syntect and emitted as raw `.code` HTML (filename header, copy button,
//! per-line numbers, highlighted lines) so the frontend can attach copy-button handlers.
//!
//! ` ```ansi `/` ```terminal ` fences are the one exception to syntect: real
//! captured terminal output (`cargo build --color=always 2>&1`, `cargo test`,
//! …) gets its SGR escape codes converted to theme-aware colors/weights
//! instead of being tokenized as a language — see `render_ansi_block`.

use std::borrow::Cow;
use std::collections::HashSet;
use std::sync::Arc;

use comrak::nodes::{Ast, AstNode, NodeHtmlBlock, NodeValue};
use comrak::{Arena, Options, format_html};

use crate::catalogue;
use crate::directive::{self, Args, Block, FencedCode, Node};
use crate::escape::{encode_attr_value, escape_html, push_escaped};
use crate::formula;
use crate::highlight;
use crate::kept::Kept;
use crate::line_marks::{LineMarks, LineSet};
use crate::page;
use crate::prose_only::{blank_directives, closes_fence, fence_marker};
use crate::svg::figure::{self, Measure};
use crate::types::{CodeBlock, Diagnostic, LinkTargets, Rendered, Renderer, WikiLinkRef};

/// Bump whenever rendering output changes in a way stored documents should pick
/// up: markup, a directive, or a new derived output. Startup re-renders the
/// corpus once when it changes (`infra::rerender`).
pub const RENDERER_VERSION: i64 = 48;

/// Free to make: the grammars its code is coloured with are loaded once, for every renderer, when the first one is needed.
pub struct MarkdownRenderer {
    /// Off only for [`MarkdownRenderer::as_written`].
    makes_safe: bool,
}

impl MarkdownRenderer {
    pub fn new() -> Self {
        Self { makes_safe: true }
    }

    /// The same renderer with nothing taken out, for judging what a text would have put on the page
    /// ([`crate::proposal`]). Its HTML is never shown.
    pub(crate) fn as_written(&self) -> Self {
        Self { makes_safe: false }
    }
}

impl Default for MarkdownRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl Renderer for MarkdownRenderer {
    #[tracing::instrument(skip_all, fields(markdown_len = markdown.len()))]
    fn render(&self, markdown: &str, targets: &dyn LinkTargets) -> Rendered {
        // Fences are parsed with the directives, so one scanner decides what is code and every
        // diagnostic already carries the line the author wrote.
        let (nodes, mut diagnostics) = directive::parse(markdown);
        let code = document_code(&nodes);
        let code_blocks = code.iter().map(|f| f.code_block()).collect();
        let preprocessed = self.render_nodes(&nodes, &code, &mut diagnostics);
        // A directive body is parsed a second time to render the fences inside it, so a problem in
        // it can be reported by both passes.
        let mut seen = HashSet::new();
        diagnostics.retain(|d| seen.insert((d.line, d.message.clone())));

        let mut options = Options::default();
        options.extension.table = true;
        options.extension.strikethrough = true;
        options.extension.tasklist = true;
        options.extension.footnotes = true;
        options.extension.autolink = true;
        // Slugified ids on headings so the frontend can build an anchored TOC.
        options.extension.header_id_prefix = Some(String::new());
        // `[[slug]]` / `[[slug|label]]` — Obsidian's order, target first. Left
        // to comrak rather than a pre-pass of our own so the syntax inherits
        // the inline parser's rules for free: a `[[…]]` inside a code span
        // stays literal, which a regex over the raw source would happily
        // rewrite into a link.
        options.extension.wikilinks_title_after_pipe = true;
        // Allow the raw HTML emitted by our preprocessors to pass through.
        options.render.r#unsafe = true;

        let arena = Arena::new();
        let root = formula::parse(&arena, &preprocessed, &options);
        let links = resolve_wikilinks(root, &arena, targets, &mut diagnostics);
        frame_tables(root, &arena);
        caption_images(root, &arena);
        keep_short_links_whole(root, &arena);
        break_long_code_spans(root, &arena);

        let mut html = String::new();
        format_html(root, &options, &mut html).expect("formatting into a String cannot fail");

        let mut html = name_task_boxes(crate::uploads::enhance_upload_images(&html));
        if self.makes_safe {
            let (safe, stopped) = page::make_safe(&html);
            html = safe;
            diagnostics.extend(stopped.into_iter().map(|stop| Diagnostic {
                line: line_of(markdown, &stop.found_by),
                message: stop.message,
            }));
        }

        Rendered {
            html,
            reading_min: reading_time(markdown),
            diagnostics,
            links,
            code_blocks,
        }
    }
}

/// The first line of `markdown` that holds `what`, however its letters are cased; the first line when none does.
fn line_of(markdown: &str, what: &str) -> usize {
    let what = what.to_ascii_lowercase();
    markdown
        .lines()
        .position(|line| line.to_ascii_lowercase().contains(&what))
        .map_or(1, |index| index + 1)
}

/// A task's box says whether the task is done: comrak writes it with nothing a screen reader could name it by.
fn name_task_boxes(html: String) -> String {
    // Few pages have a task list, and looking for the boxes copies the page.
    if !html.contains(r#"<input type="checkbox" "#) {
        return html;
    }
    html.replace(
        r#"<input type="checkbox" checked="" disabled="" />"#,
        r#"<input type="checkbox" checked="" disabled="" aria-label="done" />"#,
    )
    .replace(
        r#"<input type="checkbox" disabled="" />"#,
        r#"<input type="checkbox" disabled="" aria-label="to do" />"#,
    )
}

// ── Tables ────────────────────────────────────────────────────────────────────

/// Wraps every table in the frame the boards draw (`.tbl-x`: the border, the rounded
/// corners and the sideways scroll). A frame on the `<table>` itself is not safe: WebKit
/// draws a block-level table's border twice, once on it and once on its inner table box.
fn frame_tables<'a>(root: &'a AstNode<'a>, arena: &'a Arena<'a>) {
    // Collected up front: inserting siblings mid-walk would disturb the traversal.
    let tables: Vec<&'a AstNode<'a>> = root
        .descendants()
        .filter(|node| matches!(node.data().value, NodeValue::Table(_)))
        .collect();
    for table in tables {
        wrap_block(table, arena, &table_frame("tbl-x", table), "</div>");
    }
}

/// How many letters of a table's text a phone holds side by side, and how many the space between two columns takes from that.
const PHONE_TABLE_CHARS: usize = 46;
const COLUMN_GAP_CHARS: usize = 3;
/// A longer cell is broken over lines before its column gets any wider.
const READABLE_CELL_CHARS: usize = 26;

/// How many letters of an entry's text fit on a phone's line, and how many the space after a column's name takes from that.
const ENTRY_LINE_CHARS: usize = 40;
const NAME_GAP_CHARS: usize = 2;
/// The longest column name with a place of its own beside the values.
const NAME_BESIDE_CHARS: usize = 16;
/// How much of a line a name and a short value may take between them with one at each end of it.
const ACROSS_CHARS: usize = 36;
/// A first cell this short says nothing without its column's name, so the two share a line: `Poll 3`.
const SHORT_KEY_CHARS: usize = 3;

/// Where a stacked entry has a column's name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum NamePlace {
    /// In a column of its own, as wide as the longest name.
    Beside,
    /// At the line's start, with the value at its end: a long name of a short value.
    Across,
    /// On a line of its own over the value, which has the whole width: a long name, or values that would break beside it.
    Above,
}

impl NamePlace {
    /// Whichever keeps every name in one piece and takes the fewest lines. `cells` are the letters of each value and of its column's name.
    fn of(cells: &[(usize, usize)], longest_name: usize) -> Self {
        let lines = |room: usize| -> usize {
            cells
                .iter()
                .map(|(_, value)| value.div_ceil(room).max(1))
                .sum()
        };
        let fits_beside = longest_name <= NAME_BESIDE_CHARS;
        let beside = lines(ENTRY_LINE_CHARS - longest_name.min(NAME_BESIDE_CHARS) - NAME_GAP_CHARS);
        if fits_beside && beside == cells.len() {
            Self::Beside
        } else if cells
            .iter()
            .all(|(name, value)| name + value <= ACROSS_CHARS)
        {
            Self::Across
        } else if !fits_beside || cells.len() + lines(ENTRY_LINE_CHARS) <= beside {
            Self::Above
        } else {
            Self::Beside
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Beside => "beside",
            Self::Across => "across",
            Self::Above => "above",
        }
    }
}

/// The opening tag of a table's frame. A table a phone has no width for is marked `stack`: there every row is an entry of its own with
/// the column's name at each value, which the stylesheet takes from here (`--c2` is the second column's name, `--name-chars` the letters
/// of the longest, `data-names` its place). A column's name breaks over lines between its words, so in a table it asks for the room of
/// its longest one.
fn table_frame<'a>(class: &str, table: &'a AstNode<'a>) -> String {
    let rows: Vec<Vec<String>> = table
        .children()
        .map(|row| row.children().map(cell_text).collect())
        .collect();
    let columns = rows.first().map_or(0, Vec::len);
    let width: usize = (0..columns)
        .map(|column| {
            let words_of_name = rows[0][column].split_whitespace();
            let cells = rows.iter().skip(1).filter_map(|row| row.get(column));
            let longest = words_of_name
                .chain(cells.map(|cell| cell.trim()))
                .map(|text| text.chars().count())
                .max();
            longest.unwrap_or(0).min(READABLE_CELL_CHARS) + COLUMN_GAP_CHARS
        })
        .sum();
    if columns < 3 || width <= PHONE_TABLE_CHARS {
        return format!(r#"<div class="{class}">"#);
    }
    let names: String = rows[0]
        .iter()
        .enumerate()
        .filter(|(_, name)| !name.trim().is_empty())
        .map(|(at, name)| format!("--c{}:{};", at + 1, css_string(name.trim())))
        .collect();
    let letters = |text: &str| text.trim().chars().count();
    let longest_name = rows[0].iter().skip(1).map(|name| letters(name)).max();
    let longest_name = longest_name.unwrap_or(0);
    let cells: Vec<(usize, usize)> = rows
        .iter()
        .skip(1)
        .flat_map(|row| row.iter().zip(&rows[0]).skip(1))
        .map(|(value, name)| (letters(name), letters(value)))
        .collect();
    let place = NamePlace::of(&cells, longest_name).name();
    let short_keys = rows.iter().skip(1).all(|row| {
        row.first()
            .is_some_and(|key| letters(key) <= SHORT_KEY_CHARS)
    });
    format!(
        r#"<div class="{class} stack" data-names="{place}"{} style="{}--name-chars:{longest_name}">"#,
        if short_keys { " data-short-keys" } else { "" },
        escape_html(&names)
    )
}

/// What a table's cell says, its code included.
fn cell_text<'a>(cell: &'a AstNode<'a>) -> String {
    cell.descendants()
        .map(|node| match &node.data().value {
            NodeValue::Text(text) => text.to_string(),
            NodeValue::Code(code) => code.literal.clone(),
            _ => String::new(),
        })
        .collect()
}

/// `text` as a CSS string. A character that could end the string, or that `safe_css` takes for the start of markup, gives way to its
/// typographic twin: an escape is refused there too, because it can spell anything.
fn css_string(text: &str) -> String {
    let quoted: String = text
        .chars()
        .map(|letter| match letter {
            '\'' => '\u{2019}',
            '"' => '\u{201d}',
            '\\' => '\u{ff3c}',
            '<' => '\u{2039}',
            '&' => '\u{ff06}',
            _ if letter.is_control() => ' ',
            _ => letter,
        })
        .collect();
    format!("'{quoted}'")
}

/// Puts HTML of ours before and after a block.
fn wrap_block<'a>(node: &'a AstNode<'a>, arena: &'a Arena<'a>, before: &str, after: &str) {
    let line = node.data().sourcepos.start;
    let html_block = |html: &str| {
        arena.alloc(AstNode::new(std::cell::RefCell::new(Ast::new(
            NodeValue::HtmlBlock(NodeHtmlBlock::new(format!("{html}\n"))),
            line,
        ))))
    };
    node.insert_before(html_block(before));
    node.insert_after(html_block(after));
}

// ── Images ────────────────────────────────────────────────────────────────────

/// An image that is a paragraph of its own and has a title (`![alt](/u/a.png "Caption")`) becomes a figure with that caption,
/// numbered with the other figures. An image inside a sentence keeps its title as a tooltip.
fn caption_images<'a>(root: &'a AstNode<'a>, arena: &'a Arena<'a>) {
    let captioned: Vec<(&'a AstNode<'a>, String)> = root
        .descendants()
        .filter(|node| matches!(node.data().value, NodeValue::Paragraph))
        .filter_map(|paragraph| {
            let image = paragraph
                .first_child()
                .filter(|only| only.next_sibling().is_none())?;
            match &mut image.data_mut().value {
                NodeValue::Image(link) if !link.title.trim().is_empty() => {
                    Some((paragraph, std::mem::take(&mut link.title)))
                }
                _ => None,
            }
        })
        .collect();
    for (paragraph, caption) in captioned {
        wrap_block(
            paragraph,
            arena,
            r#"<figure class="shot" data-figure>"#,
            &format!(
                "<figcaption>{}</figcaption></figure>",
                escape_html(caption.trim())
            ),
        );
    }
}

// ── Formulas ──────────────────────────────────────────────────────────────────

/// Markdown as HTML with `$…$` and `$$…$$` as formulas, for the text inside a directive; the browser typesets them
/// (`DocInteractive`).
fn markdown_html(markdown: &str, options: &Options<'_>) -> String {
    let arena = Arena::new();
    let root = formula::parse(&arena, markdown, options);
    caption_images(root, &arena);
    keep_short_links_whole(root, &arena);
    let mut html = String::new();
    format_html(root, options, &mut html).expect("formatting into a String cannot fail");
    html
}

// ── Inline code ───────────────────────────────────────────────────────────────

/// A code span longer than this gets places to wrap; shorter ones stay whole, so `Vec<T>` never splits.
const BREAKABLE_CODE_SPAN_CHARS: usize = 16;

/// The span's HTML with a `<wbr>` after each `::`, `_`, `.` and `<`: without them a long path or type
/// name is one unbreakable word that either overflows a phone's column or leaves a ragged right edge. A number keeps its
/// decimals.
fn code_span_with_break_points(literal: &str) -> String {
    format!("<code>{}</code>", with_break_points(literal))
}

fn with_break_points(literal: &str) -> String {
    let mut html = String::with_capacity(literal.len() * 2);
    let mut chars = literal.chars().peekable();
    let mut digit_before = false;
    while let Some(c) = chars.next() {
        push_escaped(&mut html, c.encode_utf8(&mut [0; 4]));
        let colon_pair = c == ':' && chars.peek() == Some(&':');
        let decimal_point =
            c == '.' && digit_before && chars.peek().is_some_and(char::is_ascii_digit);
        digit_before = c.is_ascii_digit();
        if colon_pair {
            html.push(':');
            chars.next();
        }
        if colon_pair || matches!(c, '_' | '<') || (c == '.' && !decimal_point) {
            html.push_str("<wbr>");
        }
    }
    html
}

/// Gives every long inline code span its break points (plan M22).
fn break_long_code_spans<'a>(root: &'a AstNode<'a>, arena: &'a Arena<'a>) {
    let spans: Vec<&'a AstNode<'a>> = root
        .descendants()
        .filter(|node| matches!(&node.data().value, NodeValue::Code(code) if code.literal.chars().count() > BREAKABLE_CODE_SPAN_CHARS))
        .collect();
    for span in spans {
        let (html, line) = {
            let data = span.data();
            let NodeValue::Code(ref code) = data.value else {
                continue;
            };
            (
                code_span_with_break_points(&code.literal),
                data.sourcepos.start,
            )
        };
        let replacement = arena.alloc(AstNode::new(std::cell::RefCell::new(Ast::new(
            NodeValue::HtmlInline(html),
            line,
        ))));
        span.insert_before(replacement);
        span.detach();
    }
}

// ── Links ─────────────────────────────────────────────────────────────────────

/// A link of this many characters or fewer stays on one line. It is drawn as a small button, and two words of a button on
/// two lines look like two buttons.
const WHOLE_LINK_CHARS: usize = 24;

fn is_short_link(label: &str) -> bool {
    label.chars().count() <= WHOLE_LINK_CHARS
}

/// Marks the words of every short link, so the page can keep them together. A link around a picture is left as it is.
fn keep_short_links_whole<'a>(root: &'a AstNode<'a>, arena: &'a Arena<'a>) {
    let links: Vec<&'a AstNode<'a>> = root
        .descendants()
        .filter(|node| matches!(node.data().value, NodeValue::Link(_)))
        .filter(|link| {
            let mut label = String::new();
            for part in link.descendants() {
                match &part.data().value {
                    NodeValue::Text(text) => label.push_str(text),
                    NodeValue::Code(code) => label.push_str(&code.literal),
                    NodeValue::Image(_) => return false,
                    _ => {}
                }
            }
            !label.is_empty() && is_short_link(&label)
        })
        .collect();
    for link in links {
        let line = link.data().sourcepos.start;
        let inline = |html: &str| {
            arena.alloc(AstNode::new(std::cell::RefCell::new(Ast::new(
                // Raw, because a directive's text is formatted with raw HTML turned off.
                NodeValue::Raw(html.to_owned()),
                line,
            ))))
        };
        link.prepend(inline(r#"<span class="whole">"#));
        link.append(inline("</span>"));
    }
}

// ── Wikilinks ─────────────────────────────────────────────────────────────────

/// Rewrites every `[[wikilink]]` in the tree into an anchor pointing at the
/// resolved page, and returns the outgoing links in source order,
/// deduplicated by target.
///
/// Comrak's own wikilink output is `<a href="{raw slug}">` — the raw slug is
/// not a URL on this site, so each node is replaced with inline HTML built
/// from the resolved target instead. Replacing rather than editing the node
/// in place is what buys the two states: an unresolved link renders as a
/// `<span>`, because a link to a page that does not exist has nowhere to go
/// and should not be clickable.
fn resolve_wikilinks<'a>(
    root: &'a AstNode<'a>,
    arena: &'a Arena<'a>,
    targets: &dyn LinkTargets,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<WikiLinkRef> {
    let mut links: Vec<WikiLinkRef> = Vec::new();

    // Collected up front: detaching a node mid-walk would cut the traversal
    // off from the rest of the tree.
    let wikilinks: Vec<&'a AstNode<'a>> = root
        .descendants()
        .filter(|node| matches!(node.data().value, NodeValue::WikiLink(_)))
        .collect();

    for node in wikilinks {
        let (target_slug, line) = {
            let data = node.data();
            let NodeValue::WikiLink(ref wikilink) = data.value else {
                unreachable!("filtered to wikilinks above");
            };
            (wikilink.url.trim().to_owned(), data.sourcepos.start)
        };
        let label = {
            let text = collect_text(node);
            if text.trim().is_empty() {
                target_slug.clone()
            } else {
                text
            }
        };

        let resolved = targets.resolve(&target_slug);
        let html = match &resolved {
            Some(target) => {
                // A link with no label of its own reads as the page's title, not its slug.
                let words = if label == target_slug {
                    &target.title
                } else {
                    &label
                };
                let shown = if is_short_link(words) {
                    format!(r#"<span class="whole">{}</span>"#, escape_html(words))
                } else {
                    escape_html(words).into_owned()
                };
                format!(
                    r#"<a class="wikilink" href="{}" data-wikilink="{}" title="{}">{shown}</a>"#,
                    escape_html(&target.href),
                    escape_html(&target_slug),
                    escape_html(&target.title),
                )
            }
            None => format!(
                r#"<span class="wikilink is-unresolved" data-wikilink="{}" title="No page with slug “{}” yet">{}</span>"#,
                escape_html(&target_slug),
                escape_html(&target_slug),
                escape_html(&label),
            ),
        };

        let replacement = arena.alloc(AstNode::new(std::cell::RefCell::new(Ast::new(
            NodeValue::HtmlInline(html),
            line,
        ))));
        node.insert_before(replacement);
        node.detach();

        if resolved.is_none() {
            diagnostics.push(Diagnostic {
                line: line.line,
                message: format!("`[[{target_slug}]]` links to a page that doesn't exist yet"),
            });
        }
        // First mention wins the label: a page linked twice is one edge, and
        // the graph names it by the first thing the author called it.
        if !links.iter().any(|l| l.target_slug == target_slug) {
            links.push(WikiLinkRef {
                target_slug,
                label,
                resolved: resolved.is_some(),
            });
        }
    }

    links
}

/// The visible text under `node`, which for a wikilink is its label.
fn collect_text<'a>(node: &'a AstNode<'a>) -> String {
    let mut out = String::new();
    for descendant in node.descendants() {
        if let NodeValue::Text(ref text) = descendant.data().value {
            out.push_str(text);
        }
    }
    out
}

// ── Directive preprocessor ────────────────────────────────────────────────────

/// Emit HTML for a parsed document. Text passes through untouched; directives and fences are
/// rendered from the tree, so nesting is resolved once, by the parser.
impl MarkdownRenderer {
    fn render_nodes(
        &self,
        nodes: &[Node],
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let mut out = String::new();
        for node in nodes {
            match node {
                Node::Text(text) => out.push_str(text),
                Node::Directive(block) => {
                    out.push_str(&self.render_directive(block, code, diagnostics));
                    out.push('\n');
                }
                Node::Code(fenced) => {
                    let run_index = code
                        .iter()
                        .find(|f| f.fenced.line == fenced.line)
                        .and_then(|f| f.run_index);
                    let attrs = parse_code_fence(&fenced.info);
                    out.push_str(&self.render_code_block(attrs, &fenced.body, run_index));
                    out.push('\n');
                }
            }
        }
        out
    }

    /// Renders a directive's body as markdown with its fences drawn as code blocks, the way a
    /// fence in the page itself is. Plain `markdown_to_html` would leave a bare `<pre>`: no
    /// filename, copy button, line numbers or sideways scroll.
    fn render_markdown_body(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let nodes = body_nodes(block, diagnostics);
        self.render_body_nodes(&nodes, code, diagnostics)
    }

    pub(crate) fn render_body_nodes(
        &self,
        nodes: &[Node],
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let with_code = self.render_nodes(nodes, code, diagnostics);
        let mut options = Options::default();
        options.extension.table = true;
        options.extension.strikethrough = true;
        // The code blocks are HTML this renderer wrote, the same raw HTML the page itself passes through.
        options.render.r#unsafe = true;
        markdown_html(with_code.trim(), &options)
    }
}

/// What a block holds, in order, with every line number the one the author wrote and not a position inside the body.
pub(crate) fn body_nodes(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> Vec<Node> {
    let (nodes, problems) = directive::parse_from(block.line + 1, &block.body);
    diagnostics.extend(problems);
    nodes
}

/// A fence found anywhere in the document, with its attributes and its place among the
/// runnable ones.
pub(crate) struct DocumentFence<'a> {
    pub(crate) fenced: &'a FencedCode,
    attrs: CodeFence,
    /// The `:::codebase` block the fence is a file of, if it is one.
    project: Option<&'a Block>,
    /// The Run button names its block by position among the runnable ones, which is how
    /// `runnable_sources` numbers them when the API looks the source up.
    pub(crate) run_index: Option<usize>,
}

impl DocumentFence<'_> {
    fn code_block(&self) -> CodeBlock {
        CodeBlock {
            language: self.attrs.language.clone(),
            filename: self.attrs.filename.clone(),
            code: self.fenced.body.clone(),
            runnable: self.run_index.is_some(),
        }
    }
}

/// Every fence in document order, nested ones included, numbering the runnable ones. A file of a
/// `:::codebase` project is searchable like any fence but never runnable on its own: a project
/// runs as a whole (`mod queue;` means nothing without its sibling files), so its entry fence carries
/// the project's one place among the runnable blocks.
fn document_code(nodes: &[Node]) -> Vec<DocumentFence<'_>> {
    fn collect<'a>(nodes: &'a [Node], out: &mut Vec<(&'a FencedCode, Option<&'a Block>)>) {
        for node in nodes {
            match node {
                Node::Code(fenced) => out.push((fenced, None)),
                Node::Directive(block) => collect_block(block, out),
                Node::Text(_) => {}
            }
        }
    }
    fn collect_block<'a>(block: &'a Block, out: &mut Vec<(&'a FencedCode, Option<&'a Block>)>) {
        let project = (block.name == "codebase").then_some(block);
        // A toy is part of the page, not a sample of code to search or test.
        let shown = |fenced: &&FencedCode| block.name != "toy" || !crate::toy::is_html(fenced);
        out.extend(
            block
                .code
                .iter()
                .filter(shown)
                .map(|fenced| (fenced, project)),
        );
        for child in &block.children {
            collect_block(child, out);
        }
    }
    let mut fences = Vec::new();
    collect(nodes, &mut fences);
    fences.sort_by_key(|(f, _)| f.line);
    let mut runnable = 0;
    fences
        .into_iter()
        .map(|(fenced, project)| {
            let attrs = parse_code_fence(&fenced.info);
            let runs = match project {
                None => attrs.runnable,
                Some(block) => crate::codebase::project_run(block)
                    .is_some_and(|run| run.entry_line == fenced.line),
            };
            let run_index = runs.then(|| {
                runnable += 1;
                runnable - 1
            });
            DocumentFence {
                fenced,
                attrs,
                project,
                run_index,
            }
        })
        .collect()
}

/// Render a container's children, reporting any child it doesn't understand.
fn render_children<F>(
    block: &Block,
    child: &str,
    diagnostics: &mut Vec<Diagnostic>,
    render_item: F,
) -> String
where
    F: Fn(&Block, &mut Vec<Diagnostic>) -> String,
{
    block.diagnose_unexpected_children(&[child], diagnostics);
    let children: Vec<&Block> = block.children_named(child).collect();
    children
        .into_iter()
        .map(|c| render_item(c, diagnostics))
        .collect()
}

/// The small glyph before a callout's title, one per variant (the Post board's set).
fn callout_icon(variant: &str) -> String {
    let paths = match variant {
        "info" | "note" => r#"<circle cx="8" cy="8" r="6"/><path d="M8 7.5v3.5M8 5v.01"/>"#,
        "tip" => r#"<path d="M6 13.5h4M8 2a4 4 0 0 0-2.5 7.1V11h5V9.1A4 4 0 0 0 8 2z"/>"#,
        "success" => r#"<circle cx="8" cy="8" r="6"/><path d="m5.5 8.2 1.8 1.8 3.4-3.6"/>"#,
        _ => r#"<path d="M8 2 14.5 13.5h-13z"/><path d="M8 6.5v3M8 11.5v.01"/>"#,
    };
    format!(
        r#"<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">{paths}</svg>"#
    )
}

impl MarkdownRenderer {
    /// Draws a block with the function its registry entry names.
    fn render_directive(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        match catalogue::find(&block.name) {
            Some(spec) => (spec.render)(self, block, code, diagnostics),
            None => {
                // Unknown directive: the name is markup, not content, so only the body is kept (as
                // ordinary markdown) and the diagnostic tells the editor what was dropped. A retired
                // directive such as `:::home-divider` therefore leaves nothing on the page.
                diagnostics.push(Diagnostic {
                    line: block.line,
                    message: format!(
                        "unknown directive `:::{}` — only its body is rendered",
                        block.name
                    ),
                });
                block.body.clone()
            }
        }
    }

    /// `:::aside 🦀 "Ferris' hot tip"`
    /// Renders the character aside used for personality callouts.
    pub(crate) fn render_aside(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let args = Args::parse(&block.arg, block.line, diagnostics);
        let emoji = args.word(0).unwrap_or("🦀");
        let title = match args.quoted(1) {
            Some(quoted) => quoted.to_owned(),
            None if args.len() > 1 => args.rest(1),
            None => "Ferris' hot tip".to_owned(),
        };
        let body_html = self.render_markdown_body(block, code, diagnostics);
        format!(
            r#"<div class="aside"><div class="avatar">{emoji}</div><div><div class="who">{title}</div><div class="say">{body_html}</div></div></div>"#,
            emoji = escape_html(emoji),
            title = inline_label(&title),
        )
    }

    /// `:::callout "Gotcha"` or, with a color family, `:::callout info "Heads up"`.
    /// A leading variant keyword picks the accent colour (the only signal — no icon,
    /// no label); absent → `warn` (the historical amber look).
    pub(crate) fn render_callout(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        const VARIANTS: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];
        let args = Args::parse(&block.arg, block.line, diagnostics);

        // A leading variant keyword picks the accent; anything else is part of the title.
        let variant = args
            .word(0)
            .filter(|w| VARIANTS.contains(w))
            .unwrap_or("warn");
        let skip = usize::from(args.word(0).is_some_and(|w| VARIANTS.contains(&w)));

        // The title is the first quoted argument; a legacy leading icon token is ignored.
        let title = match (0..args.len()).find_map(|i| args.quoted(i)) {
            Some(quoted) => quoted.to_owned(),
            None => args.rest(skip),
        };
        let body_html = self.render_markdown_body(block, code, diagnostics);
        format!(
            r#"<div class="callout callout-{variant}"><div class="ctitle">{icon}{title}</div>{body_html}</div>"#,
            icon = callout_icon(variant),
            title = inline_label(&title),
        )
    }

    /// `:::quote "Ada Lovelace — Notes, 1843"` — pull quote with optional attribution.
    /// Body is rendered as markdown so emphasis/links work inside the quote.
    pub(crate) fn render_quote(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let attribution = block.arg.trim().trim_matches('"');
        let inner = self.render_markdown_body(block, code, diagnostics);
        let cite = if attribution.is_empty() {
            String::new()
        } else {
            format!(
                r#"<figcaption class="pullquote-cite">{}</figcaption>"#,
                inline_label(attribution)
            )
        };
        format!(r#"<figure class="pullquote"><blockquote>{inner}</blockquote>{cite}</figure>"#)
    }

    /// `:::details "Show the exploit"` — native `<details>` disclosure (no JS needed).
    /// Body is markdown; doubles as the spoiler primitive for CTF write-ups.
    pub(crate) fn render_details(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let summary = block.arg.trim().trim_matches('"');
        let summary = if summary.is_empty() {
            "Details"
        } else {
            summary
        };
        let inner = self.render_markdown_body(block, code, diagnostics);
        format!(
            r#"<details class="details"><summary>{}</summary><div class="details-body">{inner}</div></details>"#,
            inline_label(summary)
        )
    }
}

/// `:::section label` — a small label above a group of blocks.
pub(crate) fn render_section(label: &str) -> String {
    format!(
        r#"<div class="section-label">{}</div>"#,
        inline_label(label)
    )
}

pub(crate) fn render_eyebrow(text: &str) -> String {
    format!(r#"<div class="eyebrow">{}</div>"#, inline_label(text))
}

/// Opens a figure in the viewer. It is in the markup, beside the drawing and never over it, so the page does not move when
/// `DocInteractive` wires it; the stylesheet shows it on a phone.
pub(crate) const OPEN_FIGURE: &str = r#"<button type="button" class="fig-open" aria-label="Open the diagram larger"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/></svg></button>"#;

/// `:::mermaid`, drawn. A chart that cannot be is shown as it was written, and reported on the block's line.
#[cfg(feature = "charts")]
pub(crate) fn render_mermaid(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    static KEPT: Kept<Result<String, String>> = Kept::new();
    let drawn = KEPT.of(block.body.trim().to_owned(), |source| {
        let drawn = crate::mermaid::figure(source);
        let bytes = drawn.as_ref().map_or_else(String::len, String::len);
        (drawn, bytes)
    });
    match drawn.as_ref() {
        Ok(figure) => figure.clone(),
        Err(problem) => {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: format!("`:::mermaid` cannot be drawn: {problem}"),
            });
            format!(
                r#"<div class="mermaid-wrap"><pre class="mermaid" data-as-written>{}</pre></div>"#,
                escape_html(block.body.trim())
            )
        }
    }
}

/// `:::mermaid` for the editor, where Mermaid draws it in the browser (`lib/mermaidBlocks.ts`).
#[cfg(not(feature = "charts"))]
pub(crate) fn render_mermaid(block: &Block, _: &mut Vec<Diagnostic>) -> String {
    format!(
        r#"<div class="mermaid-wrap"><div class="fig-strip"><pre class="mermaid">{}</pre></div>{OPEN_FIGURE}</div>"#,
        escape_html(block.body.trim())
    )
}

pub(crate) fn render_math(source: &str) -> String {
    format!(
        r#"<div class="math-block" data-math="display">{}</div>"#,
        escape_html(source.trim())
    )
}

pub(crate) fn without_blank_lines(svg: &str) -> String {
    svg.lines()
        .filter(|line| !line.trim().is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

/// The strip a drawing scrolls in where the column is narrower than the width at which its text can be read. `phone` holds the sizes
/// of the layouts for a phone among the `drawings`, where there are any.
fn figure_strip(sizes: &[Measure], phone: &[Measure], drawings: &str) -> String {
    let (class, style) = if phone.is_empty() {
        ("fig-strip", figure::size_style(sizes))
    } else {
        ("fig-strip two", figure::both_sizes_style(sizes, phone))
    };
    format!(r#"<div class="{class}"{style}>{drawings}</div>"#)
}

impl MarkdownRenderer {
    /// The drawing of a block, made safe to publish ([`crate::svg::publishable`]) and with no blank line, which would end the raw
    /// HTML block it travels in. What was taken out is reported on the block's line; a body that cannot be read shows nothing.
    fn published_drawing(
        &self,
        block: &Block,
        diagnostics: &mut Vec<Diagnostic>,
    ) -> Arc<Published> {
        static KEPT: Kept<Published> = Kept::new();
        if !self.makes_safe {
            return Arc::new(Published {
                drawing: Some(Drawing::of(&block.body)),
                phone: None,
                problems: Vec::new(),
            });
        }
        let published = KEPT.of(block.body.clone(), |body| {
            let published = Published::of(body);
            let drawings = published.drawing.iter().chain(&published.phone);
            let bytes = drawings.map(|drawing| drawing.svg.len()).sum();
            (published, bytes)
        });
        diagnostics.extend(published.problems.iter().map(|problem| Diagnostic {
            line: block.line,
            message: format!("`:::{}`: {problem}", block.name),
        }));
        published
    }

    /// `:::diagram` / `:::svg` — hand-authored inline SVG, framed like the other block figures. Authors use CSS
    /// vars (`var(--acc)`, `var(--mono)`, …), which resolve inside SVG presentation attributes, so diagrams are
    /// theme-adaptive.
    ///
    /// A caption (`:::diagram "The CAS loop"`) makes it a numbered figure: the page numbers
    /// the captioned diagrams in order and turns "Figure 3" in the text into a link to it.
    pub(crate) fn render_diagram(
        &self,
        block: &Block,
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let published = self.published_drawing(block, diagnostics);
        (published.drawing.as_ref())
            .map(|drawing| frame_drawing(&block.arg, drawing, published.phone.as_ref()))
            .unwrap_or_default()
    }

    /// `:::diagram-sequence` — an ordered run of `:::step "caption"` SVGs a reader
    /// steps through, drawn as the player block: a stage, a line saying what the
    /// current step shows, Back / Next / Play / Restart, and a tick per step. No
    /// inline JS handlers; `DocInteractive` wires the controls by class, same
    /// approach as `render_tabs`.
    pub(crate) fn render_diagram_sequence(
        &self,
        block: &Block,
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        block.diagnose_unexpected_children(&["step"], diagnostics);
        let steps: Vec<&Block> = block.children_named("step").collect();
        if steps.is_empty() {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: "diagram-sequence needs at least one :::step".to_owned(),
            });
            return String::new();
        }
        let count = steps.len();

        let drawn: Vec<_> = steps
            .iter()
            .map(|step| self.published_drawing(step, diagnostics))
            .collect();
        let for_phone = drawn.iter().filter(|step| step.phone.is_some()).count();
        if for_phone > 0 && for_phone < count {
            let without = drawn.iter().position(|step| step.phone.is_none());
            let at = without.unwrap_or_default();
            diagnostics.push(Diagnostic {
                line: steps[at].line,
                message: format!(
                    "step {} has no drawing for a phone, so a phone shows the wide ones: give every step one or none",
                    at + 1
                ),
            });
        }

        let mut stage = String::new();
        let mut told = Vec::with_capacity(count);
        let mut sizes = Vec::new();
        let mut phone_sizes = Vec::new();
        for (i, (step, published)) in steps.iter().zip(&drawn).enumerate() {
            let args = Args::parse(&step.arg, step.line, diagnostics);
            let on_class = if i == 0 { " on" } else { "" };
            let n = i + 1;
            let mut svgs = String::new();
            if let Some(drawing) = &published.drawing {
                sizes.extend(drawing.size);
                svgs.push_str(&drawing.scoped(&format!("s{n}")));
            }
            if let Some(drawing) = published.phone.as_ref().filter(|_| for_phone == count) {
                phone_sizes.extend(drawing.size);
                svgs.push_str(&drawing.scoped(&format!("s{n}")));
            }
            stage.push_str(&format!(
                r#"<div class="pl-step{on_class}" data-index="{i}">{svgs}</div>"#
            ));
            told.push(PlayerStep {
                caption: inline_label(args.text(0)),
                lights: Vec::new(),
            });
        }
        player(&figure_strip(&sizes, &phone_sizes, &stage), &told, None)
    }
}

/// A drawing as the page holds it.
struct Drawing {
    svg: String,
    size: Option<Measure>,
}

impl Drawing {
    fn of(svg: &str) -> Self {
        let svg = without_blank_lines(svg);
        Self {
            size: figure::measure(&svg),
            svg,
        }
    }

    /// The drawing with ids no other one on the page has. They are named after what is drawn, not after its line: the editor re-wraps
    /// the text above, and the page must not change with it.
    fn scoped(&self, name: &str) -> String {
        let scope = format!("{name}-{:08x}-", figure::fingerprint(&self.svg));
        figure::scope_ids(&self.svg, &scope)
    }
}

/// The drawing of a block made safe, with what was taken out of it; without one when it cannot be read.
struct Published {
    drawing: Option<Drawing>,
    /// The layout for a phone, where the block has one.
    phone: Option<Drawing>,
    problems: Vec<String>,
}

impl Published {
    fn of(source: &str) -> Self {
        match crate::svg::publishable(source) {
            Ok(made) => {
                let phone = made.phone.as_deref().map(Drawing::of);
                let mut problems = made.problems;
                let fits = |drawing: &Drawing| drawing.size.is_some_and(|size| size.fits_a_phone());
                if phone.as_ref().is_some_and(|drawing| !fits(drawing)) {
                    problems.push(
                        "the drawing for a phone needs a viewBox of 400 or less across".to_owned(),
                    );
                }
                Self {
                    drawing: Some(Drawing::of(&made.svg)),
                    phone,
                    problems,
                }
            }
            Err(error) => Self {
                drawing: None,
                phone: None,
                problems: vec![error.to_string()],
            },
        }
    }
}

/// One step of a player as its page shows it.
pub(crate) struct PlayerStep {
    pub(crate) caption: String,
    /// The parts of the one drawing on the stage that this step lights, by `data-part`. Empty where each step has a drawing of its own.
    pub(crate) lights: Vec<String>,
}

/// The step player: a stage, a line saying what the current step shows, Back / Next / Play / Restart, and a tick per step. With a
/// `caption` it is a numbered figure. `DocInteractive` wires the controls by class.
pub(crate) fn player(stage: &str, steps: &[PlayerStep], caption: Option<&str>) -> String {
    let count = steps.len();
    let mut captions = String::new();
    let mut ticks = String::new();
    for (i, step) in steps.iter().enumerate() {
        let (on_class, tick_class) = if i == 0 { (" on", " now") } else { ("", "") };
        let n = i + 1;
        let lights = if step.lights.is_empty() {
            String::new()
        } else {
            format!(r#" data-lights="{}""#, step.lights.join(" "))
        };
        captions.push_str(&format!(
            r#"<div class="pl-line{on_class}"{lights}><b>STEP {n}</b><span>{}</span></div>"#,
            step.caption
        ));
        ticks.push_str(&format!(
            r#"<button type="button" class="pl-tick{tick_class}" data-index="{i}" aria-label="Step {n}"></button>"#,
        ));
    }
    let numbered = if caption.is_some() {
        " data-figure"
    } else {
        ""
    };
    let caption = caption
        .map(|caption| format!("\n<figcaption>{caption}</figcaption>"))
        .unwrap_or_default();
    format!(
        r#"<figure class="pl" data-count="{count}"{numbered} tabindex="0" aria-label="Diagram, {count} steps">
<div class="pl-h">{OPEN_FIGURE}<span class="lab">diagram · {count} steps</span></div>
<div class="pl-body solo"><div class="pl-stage">{stage}</div></div>
<div class="pl-say" aria-live="polite">{captions}</div>
<div class="pl-foot"><div class="pl-ctl"><button type="button" class="pl-back" disabled>{STEP_BACK}</button><button type="button" class="pl-next"{next_disabled}>{STEP_NEXT}</button><button type="button" class="pl-play">Play</button><button type="button" class="pl-restart">{STEP_RESTART}</button></div><span class="n">step 1 of {count}</span><div class="pl-ticks" role="group" aria-label="Steps">{ticks}</div><span class="pl-keys"><kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play</span></div>{caption}
</figure>"#,
        next_disabled = if count == 1 { " disabled" } else { "" },
    )
}

fn frame_drawing(arg: &str, drawing: &Drawing, phone: Option<&Drawing>) -> String {
    let caption = arg.trim().trim_matches('"').trim();
    let strip = figure_strip(
        drawing.size.as_slice(),
        phone.map_or(&[], |phone| phone.size.as_slice()),
        &phone.map_or_else(
            || drawing.svg.clone(),
            |phone| drawing.svg.clone() + &phone.scoped("tall"),
        ),
    );
    if caption.is_empty() {
        return format!(r#"<div class="diagram-wrap">{strip}{OPEN_FIGURE}</div>"#);
    }
    format!(
        r#"<figure class="diagram-wrap" data-figure>{strip}{OPEN_FIGURE}<figcaption>{}</figcaption></figure>"#,
        inline_label(caption)
    )
}

/// `:::safe-svg "Caption"`: the same figure as `:::diagram`, holding only what the SVG sanitizer keeps. A body it
/// cannot read is not shown at all.
pub(crate) fn render_safe_svg(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let mut report = |message: String| {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: format!("`:::safe-svg`: {message}"),
        });
    };
    match crate::svg::sanitize(&block.body) {
        Ok(drawing) => {
            drawing.problems.into_iter().for_each(&mut report);
            frame_drawing(&block.arg, &Drawing::of(&drawing.svg), None)
        }
        Err(error) => {
            report(error.to_string());
            String::new()
        }
    }
}

/// What stands in the buttons of a step player, the diagram's and the code project's. The words are elements of their own: where the
/// row is too short for all of them the stylesheet leaves the icon and keeps the word for a screen reader.
pub(crate) const STEP_BACK: &str = r#"<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5"/></svg><span>Back</span>"#;
pub(crate) const STEP_NEXT: &str = r#"<span>Next</span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 2.5 8 6 4.5 9.5"/></svg>"#;
pub(crate) const STEP_RESTART: &str = r#"<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M4.6 1.6v2.7h2.7"/></svg><span>Restart</span>"#;

/// `:::stack` — tech-stack grid (reuses the portfolio `.stack-grid` styling).
/// Body lines: `name | role`.
pub(crate) fn render_stack(body: &str) -> String {
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let (name, role) = line
            .split_once('|')
            .map(|(a, b)| (a.trim(), b.trim()))
            .unwrap_or((line, ""));
        items.push_str(&format!(
            r#"<div class="stack-item"><div class="stack-crate">{}</div><div class="stack-role">{}</div></div>"#,
            identifier_label(name),
            inline_label(role),
        ));
    }
    format!(r#"<div class="stack-grid">{items}</div>"#)
}

/// A name that may be one long identifier, which then breaks where it has a joint and not in the middle of a word.
fn identifier_label(name: &str) -> String {
    let is_identifier = name.chars().count() > BREAKABLE_CODE_SPAN_CHARS
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | ':' | '-'));
    if is_identifier {
        with_break_points(name)
    } else {
        inline_label(name)
    }
}

/// `:::cards` — service / bounded-context card grid.
/// Inner body may contain `:::card color "Name" "Owns" "tags..."` sub-directives.
pub(crate) fn render_cards(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "card", diagnostics, render_card_item);
    format!(r#"<div class="service-grid">{inner}</div>"#)
}

fn render_card_item(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `color "Name" "Owns"`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let color = escape_html(args.word(0).unwrap_or_default());
    let name = inline_label(args.quoted(1).unwrap_or_default());
    let owns = inline_label(args.quoted(2).unwrap_or_default());
    let body = &block.body;
    // Tags from body: one per line starting with `-`
    let tags: String = body
        .lines()
        .filter(|l| l.trim_start().starts_with('-'))
        .map(|l| {
            format!(
                r#"<span class="svc-tag">{}</span>"#,
                inline_label(l.trim_start_matches([' ', '-']).trim())
            )
        })
        .collect();
    // Details: remaining non-tag lines
    let details = inline_label(
        &body
            .lines()
            .filter(|l| !l.trim_start().starts_with('-') && !l.trim().is_empty())
            .collect::<Vec<_>>()
            .join(" "),
    );
    format!(
        r#"<div class="svc-card {color}"><div class="svc-name">{name}</div><div class="svc-owns">{owns}</div><div class="svc-tags">{tags}</div><div class="svc-details">{details}</div></div>"#
    )
}

/// A longer entry in a matrix's first column is a sentence, not a name.
const WHOLE_NAME_CHARS: usize = 36;

/// A matrix keeps the names in its first column on one line. Sentences there would take the width of every other column, so they are
/// marked to break over lines like the rest.
fn matrix_class<'a>(table: &'a AstNode<'a>) -> &'static str {
    let sentences = table
        .children()
        .skip(1)
        .filter_map(|row| row.first_child())
        .any(|cell| cell_text(cell).trim().chars().count() > WHOLE_NAME_CHARS);
    if sentences {
        "comm-matrix-wrap long-names"
    } else {
        "comm-matrix-wrap"
    }
}

/// `:::matrix` — communication matrix. Body is a markdown table.
pub(crate) fn render_matrix(body: &str) -> String {
    // The body must be rendered to an HTML `<table>` here: the outer `<div>` makes
    // this a raw HTML block in the main pass, which comrak would otherwise leave
    // un-parsed (the table markdown would render as literal text).
    let mut options = Options::default();
    options.extension.table = true;
    options.render.escape = true;
    let arena = Arena::new();
    let root = formula::parse(&arena, body, &options);
    let frame = root
        .children()
        .find(|node| matches!(node.data().value, NodeValue::Table(_)))
        .map_or_else(
            || r#"<div class="comm-matrix-wrap">"#.to_owned(),
            |table| table_frame(matrix_class(table), table),
        );
    let mut table_html = String::new();
    format_html(root, &options, &mut table_html).expect("formatting into a String cannot fail");
    format!("{frame}{table_html}</div>")
}

/// `:::accordion 1 "Phase title" "subtitle" [color] [open]`
pub(crate) fn render_accordion(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `1 "Phase title" "subtitle" [color] [open]`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let num: u32 = args.word(0).and_then(|w| w.parse().ok()).unwrap_or(0);
    let title = inline_label(args.quoted(1).unwrap_or("Phase"));
    let subtitle = inline_label(args.quoted(2).unwrap_or_default());
    // A trailing `open` renders the phase expanded, as the hand-built portfolio pages do
    // for their first phase.
    let expanded = (0..args.len()).any(|i| args.word(i) == Some("open"));
    let open = if expanded { " open" } else { "" };
    // An optional bare color word (`blue`/`purple`/`pink`/`green`/`warn`) picks a
    // `.phase-num` variant, mirroring `:::card`'s color arg — omit it for the default accent.
    let color = escape_html(args.word(3).filter(|w| *w != "open").unwrap_or_default());

    let inner = render_children(block, "decision", diagnostics, render_decision_item);
    // A native disclosure: it opens without a script, from the keyboard, and says so to a screen reader.
    format!(
        r#"<details class="phase"{open}><summary class="phase-header"><span class="phase-num {color}">{num:02}</span><span class="phase-text"><span class="phase-title">{title}</span><span class="phase-sub">{subtitle}</span></span></summary><div class="phase-body"><div class="decision-grid">{inner}</div></div></details>"#
    )
}

/// The title of a child block whose argument is free text (`:::decision Title`). It is used as
/// written rather than tokenised, but surrounding quotes are dropped (the quoted form is what
/// every other directive's title takes, so it is what writers reach for).
fn free_text_title(arg: &str) -> String {
    inline_label(arg.trim().trim_matches('"'))
}

/// `:::decision Title` / `:::signal Title`.
fn render_decision_item(block: &Block, _diagnostics: &mut Vec<Diagnostic>) -> String {
    let arg = free_text_title(&block.arg);
    let words = inline_label(&block.body);
    format!(r#"<div class="decision"><div class="decision-title">{arg}</div><p>{words}</p></div>"#)
}

/// `:::grid` — infra / coverage grid.
pub(crate) fn render_grid(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "gitem", diagnostics, render_grid_item);
    format!(r#"<div class="coverage-grid">{inner}</div>"#)
}

/// `:::gitem Service name` — free text argument.
fn render_grid_item(block: &Block, _diagnostics: &mut Vec<Diagnostic>) -> String {
    let arg = free_text_title(&block.arg);
    let words = inline_label(&block.body);
    format!(
        r#"<div class="cov-item"><div class="cov-service">{arg}</div><div class="cov-impl">{words}</div></div>"#
    )
}

/// `:::signals` — design-decision signals grid.
pub(crate) fn render_signals(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "signal", diagnostics, render_signal_item);
    format!(r#"<div class="decision-grid">{inner}</div>"#)
}

fn render_signal_item(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    render_decision_item(block, diagnostics)
}

/// Words before a concept's name that only pick its colour. Any other word is a tag the reader sees.
const CONCEPT_COLOURS: [&str; 4] = ["dist", "micro", "rust", "perf"];

pub(crate) fn render_concept_card(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `colour "Card name"` or `tag "Card name"`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let word = args.word(0).unwrap_or_default();
    let (colour, tag) = if CONCEPT_COLOURS.contains(&word) {
        (format!(" {word}"), String::new())
    } else if word.is_empty() {
        (String::new(), String::new())
    } else {
        let tag = escape_html(word);
        (
            String::new(),
            format!(r#"<span class="concept-domain">{tag}</span>"#),
        )
    };
    let card_name = inline_label(args.quoted(1).unwrap_or(&block.arg));
    let words = inline_label(&block.body);
    format!(
        r#"<div class="concept-card{colour}">{tag}<div class="concept-name">{card_name}</div><div class="concept-desc">{words}</div></div>"#
    )
}

/// `:::timeline` — chronological entries.
/// Each line: `YEAR Title — description`
/// Separators accepted between a timeline entry's title and its description.
/// The em dash is the canonical form, but it is hard to type — accepting the hyphen
/// and en dash means the common typo renders correctly instead of silently dropping
/// the description into the title.
const TIMELINE_SEPARATORS: [&str; 3] = [" — ", " – ", " - "];

/// Icons a directive entry may carry, as inner SVG for a 24-grid stroke icon.
///
/// A fixed vocabulary rather than author-supplied SVG: the entry is markdown the
/// owner types, and accepting arbitrary markup there would put raw HTML into the
/// rendered page from a field that is otherwise plain text. Shared by
/// `:::timeline` and `:::icon-cards` so one name means one glyph everywhere.
const DIRECTIVE_ICONS: [(&str, &str); 11] = [
    (
        "home",
        r#"<path d="M3 12l2-2 7-7 7 7 2 2"/><path d="M5 10v10a1 1 0 001 1h12a1 1 0 001-1V10"/><path d="M9 21v-6h6v6"/>"#,
    ),
    (
        "work",
        r#"<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M8 8V6a4 4 0 018 0v2"/>"#,
    ),
    (
        "layers",
        r#"<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>"#,
    ),
    (
        "book",
        r#"<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>"#,
    ),
    (
        "shield",
        r#"<path d="M12 2l8 4v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-4z"/>"#,
    ),
    (
        "terminal",
        r#"<path d="M4 17l6-5-6-5"/><path d="M12 19h8"/>"#,
    ),
    ("flag", r#"<path d="M4 22V4h13l-2 4 2 4H4"/>"#),
    (
        "star",
        r#"<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>"#,
    ),
    (
        "chip",
        r#"<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>"#,
    ),
    (
        "network",
        r#"<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v5m0 0L6.8 17M12 12.5L17.2 17"/>"#,
    ),
    (
        "clock",
        r#"<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>"#,
    ),
];

/// The icon names a directive entry may use, for the catalogue's drift test.
#[cfg(test)]
pub(crate) fn directive_icon_names() -> impl Iterator<Item = &'static str> {
    DIRECTIVE_ICONS.iter().map(|(key, _)| *key)
}

fn directive_icon(name: &str) -> Option<&'static str> {
    DIRECTIVE_ICONS
        .iter()
        .find(|(key, _)| *key == name)
        .map(|(_, svg)| *svg)
}

/// Renders one 24-grid stroke icon.
fn icon_svg(svg: &str) -> String {
    format!(
        r#"<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{svg}</svg>"#
    )
}

/// `:::icon-cards` — a stack of `icon | Title | Description` cards.
///
/// `:::icon-cards accent` tints the icons with the page accent, which is what
/// separates a single "Currently" card from a list of equal-weight ones.
pub(crate) fn render_icon_cards(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let flag = block.arg.trim();
    let accent = flag == "accent";
    if !flag.is_empty() && !accent {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: format!(
                "icon-cards takes no argument other than `accent`, so `{flag}` has no effect"
            ),
        });
    }
    let mut cards = String::new();

    for (offset, raw) in block.body.lines().enumerate() {
        let entry = raw.trim();
        if entry.is_empty() {
            continue;
        }
        let line = block.line + offset + 1;
        let fields: Vec<&str> = entry.split('|').map(str::trim).collect();
        let (icon_name, title, desc) = match fields.as_slice() {
            [i, t, d, ..] => (*i, *t, *d),
            [i, t] => (*i, *t, ""),
            _ => {
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "icon-cards entry `{entry}` needs `icon | Title | Description`, e.g. `clock | Currently | What I am working on.`"
                    ),
                });
                continue;
            }
        };

        // A wrong icon name shouldn't delete the card's content, so an unknown
        // one is reported and the card renders with an empty icon well.
        let icon = match directive_icon(icon_name) {
            Some(svg) => icon_svg(svg),
            None => {
                let known: Vec<&str> = DIRECTIVE_ICONS.iter().map(|(k, _)| *k).collect();
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "icon-cards entry `{entry}`: unknown icon `{icon_name}` — expected one of {}",
                        known.join(", ")
                    ),
                });
                String::new()
            }
        };

        cards.push_str(&format!(
            r#"<div class="icard"><div class="icard-icon">{icon}</div><div class="icard-body"><h3 class="icard-title">{title}</h3>{desc}</div></div>"#,
            title = inline_label(title),
            desc = if desc.is_empty() {
                String::new()
            } else {
                format!(r#"<p class="icard-desc">{}</p>"#, inline_label(desc))
            }
        ));
    }

    format!(
        r#"<div class="icard-stack{accent}">{cards}</div>"#,
        accent = if accent { " is-accent" } else { "" }
    )
}

/// One parsed timeline entry, before it is turned into markup.
struct TimelineEntry {
    year: String,
    title: String,
    desc: String,
    icon: Option<&'static str>,
    current: bool,
}

/// Splits one entry line into its fields.
///
/// Two forms, because the richer one arrived after people had already written
/// timelines in the plain one:
///   - `2026 genuine.dev — built this site`            (year, then free text)
///   - `2026 | genuine.dev | Built this site. | home | current`  (pipe fields,
///     the same convention `:::uses-section` and `:::now-status` already use)
///
/// The pipe form is detected by the presence of a `|`, so a description
/// containing an em dash can't be mistaken for the other form.
fn parse_timeline_entry(
    entry: &str,
    line: usize,
    diagnostics: &mut Vec<Diagnostic>,
) -> Option<TimelineEntry> {
    if entry.contains('|') {
        let fields: Vec<&str> = entry.split('|').map(str::trim).collect();
        let year = fields[0];
        let title = fields.get(1).copied().unwrap_or("");
        if year.is_empty() || title.is_empty() {
            diagnostics.push(Diagnostic {
                line,
                message: format!(
                    "timeline entry `{entry}` needs a year and a title, e.g. `2026 | genuine.dev | Built this site. | home | current`"
                ),
            });
            return None;
        }

        let desc = fields.get(2).copied().unwrap_or("");
        let mut icon = None;
        let mut current = false;
        for field in fields.iter().skip(3).filter(|f| !f.is_empty()) {
            if *field == "current" {
                current = true;
            } else if let Some(svg) = directive_icon(field) {
                icon = Some(svg);
            } else {
                let known: Vec<&str> = DIRECTIVE_ICONS.iter().map(|(k, _)| *k).collect();
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "timeline entry `{entry}`: unknown field `{field}` — expected `current` or an icon ({})",
                        known.join(", ")
                    ),
                });
            }
        }

        return Some(TimelineEntry {
            year: year.to_owned(),
            title: title.to_owned(),
            desc: desc.to_owned(),
            icon,
            current,
        });
    }

    let Some((year, rest)) = entry.split_once(' ') else {
        diagnostics.push(Diagnostic {
            line,
            message: format!(
                "timeline entry `{entry}` needs a year and a title, e.g. `2026 genuine.dev — built this site`"
            ),
        });
        return None;
    };

    // A description is optional — an em-dash-separated entry gets one, a bare
    // `year title` entry is equally valid and renders with just the title.
    let (title, desc) = TIMELINE_SEPARATORS
        .iter()
        .find_map(|sep| rest.split_once(sep))
        .unwrap_or((rest, ""));

    Some(TimelineEntry {
        year: year.to_owned(),
        title: title.trim().to_owned(),
        desc: desc.trim().to_owned(),
        icon: None,
        current: false,
    })
}

/// `:::timeline` — one entry per line, newest first.
///
/// The first entry is highlighted as the current one unless another is explicitly
/// marked `current`: a timeline's top row is where the reader looks for "and now",
/// and making that automatic means an existing timeline gains it without an edit.
pub(crate) fn render_timeline(
    body: &str,
    open_line: usize,
    diagnostics: &mut Vec<Diagnostic>,
) -> String {
    let mut entries: Vec<TimelineEntry> = body
        .lines()
        .enumerate()
        .filter(|(_, raw)| !raw.trim().is_empty())
        // Entries start on the line after the opening `:::timeline`.
        .filter_map(|(offset, raw)| {
            parse_timeline_entry(raw.trim(), open_line + offset + 1, diagnostics)
        })
        .collect();

    if !entries.iter().any(|e| e.current)
        && let Some(first) = entries.first_mut()
    {
        first.current = true;
    }

    let items: String = entries
        .iter()
        .map(|entry| {
            let icon = entry.icon.unwrap_or_else(|| {
                directive_icon(if entry.current { "star" } else { "layers" }).unwrap_or("")
            });
            format!(
                r#"<div class="tl-item{current}"><div class="tl-icon">{icon}</div><div class="tl-body"><div class="tl-top"><span class="tl-title">{title}</span><span class="tl-year">{year}</span></div>{desc}</div></div>"#,
                current = if entry.current { " current" } else { "" },
                icon = icon_svg(icon),
                title = inline_label(&entry.title),
                year = escape_html(&entry.year),
                desc = if entry.desc.is_empty() {
                    String::new()
                } else {
                    format!(r#"<p class="tl-desc">{}</p>"#, inline_label(&entry.desc))
                }
            )
        })
        .collect();

    format!(r#"<div class="timeline">{items}</div>"#)
}

/// `:::trace <hash> "Caption"`: where the reader's browser puts a recorded run. The run itself is fetched by its hash when the
/// block scrolls into view (`frontend/lib/traceBlock.ts`); the renderer only checks the hash is shaped like one.
pub(crate) fn render_trace(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let hash = args.word(0).unwrap_or("");
    if hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: "trace needs the 64-character hash a run export gives, then an optional quoted caption".to_owned(),
        });
        return String::new();
    }
    let caption = args.quoted(1).unwrap_or("A recorded assistant run");
    format!(
        r#"<figure class="trace" data-trace="{hash}" aria-label="Recorded assistant run"><figcaption>{caption}</figcaption><div class="trace-body"><p class="trace-note">A recorded run of the assistant. It replays here when the page's scripts have loaded; nothing runs again.</p></div></figure>"#,
        hash = hash.to_ascii_lowercase(),
        caption = inline_label(caption),
    )
}

/// One line of author text rendered as inline markdown (emphasis, code, links) without a wrapping `<p>`.
/// A type such as `Vec<Node>` written without backticks is shown as typed, not dropped as unknown HTML.
fn inline_markdown(text: &str) -> String {
    let mut options = Options::default();
    options.render.escape = true;
    let html = markdown_html(text, &options);
    let html = html.trim();
    html.strip_prefix("<p>")
        .and_then(|inner| inner.strip_suffix("</p>"))
        .unwrap_or(html)
        .to_owned()
}

/// One field of a directive as HTML: a title, a caption, a cell, the sentence of a card. Every author text that is not a whole
/// markdown body goes through here, so `Pin<P>` is shown as typed instead of opening a tag, code in backticks is code, and a
/// line that starts like a block (`>99% uptime`, `1. parse`) is still only words. Line breaks in it are only wrapping.
pub(crate) fn inline_label(text: &str) -> String {
    let text = &text.split_whitespace().collect::<Vec<_>>().join(" ");
    let html = inline_markdown(text);
    let is_block = ["<blockquote", "<ol", "<ul", "<h", "<pre"]
        .iter()
        .any(|tag| html.starts_with(tag));
    if is_block {
        escape_html(text).into_owned()
    } else {
        html
    }
}

/// `:::uses-section #f0703c Languages` — gear list for `/uses`.
/// Body lines: `Name | Description | frequency-tag`
pub(crate) fn render_uses_section(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `#f0703c Security and bug bounty` — a colour, then the title as free text.
    // `rsplit_once(' ')` used to title this section "bounty".
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let (color, title) = match args.len() {
        0 => ("var(--acc)".to_owned(), String::new()),
        1 => ("var(--acc)".to_owned(), args.text(0).to_owned()),
        _ => (args.text(0).to_owned(), args.rest(1)),
    };
    let (color, title) = (color.as_str(), title.as_str());
    let body = &block.body;
    let id = slug_id(title);
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(3, '|').map(str::trim).collect();
        let (name, desc, tag) = match parts.as_slice() {
            [n, d, t] => (*n, *d, *t),
            [n, d] => (*n, *d, ""),
            _ => continue,
        };
        items.push_str(&format!(
            r#"<div class="uses-item"><div class="ui-name">{}</div><div class="ui-desc">{}</div><span class="ui-tag">{}</span></div>"#,
            inline_label(name),
            inline_label(desc),
            inline_label(tag),
        ));
    }
    format!(
        r#"<div id="{id}"><h2 class="uses-h2"><div class="uses-h2-bar" style="background:{color}"></div>{title}</h2>{items}</div>"#,
        color = escape_html(color),
        title = inline_label(title),
    )
}

/// `:::now-status` — two-up status cards on `/now`.
/// Lines: `label | value | sub | purple|warn|acc`
pub(crate) fn render_now_status(body: &str) -> String {
    let mut cards = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(4, '|').map(str::trim).collect();
        let (label, value, sub, variant) = match parts.as_slice() {
            [l, v, s, var] => (*l, *v, *s, *var),
            [l, v, s] => (*l, *v, *s, "acc"),
            _ => continue,
        };
        let val_class = match variant {
            "acc" => " nsc-val-acc",
            "purple" => " nsc-val-purple",
            "warn" => " nsc-val-warn",
            _ => "",
        };
        cards.push_str(&format!(
            r#"<div class="now-status-card"><div class="nsc-label">{}</div><div class="nsc-val{val_class}">{}</div><div class="nsc-sub">{}</div></div>"#,
            inline_label(label),
            inline_label(value),
            inline_label(sub),
        ));
    }
    format!(r#"<div class="now-status-grid">{cards}</div>"#)
}

/// `:::now-progress` — roadmap progress bars on `/now`.
/// Lines: `label | percent | acc|blue|purple|warn`. Optional first line `# title` overrides the section label.
pub(crate) fn render_now_progress(body: &str) -> String {
    let mut lines: Vec<&str> = body
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    let mut title = "roadmap progress";
    if let Some(first) = lines.first()
        && let Some(rest) = first.strip_prefix('#')
    {
        title = rest.trim();
        lines.remove(0);
    }

    let mut items = String::new();
    for line in lines {
        let parts: Vec<&str> = line.splitn(3, '|').map(str::trim).collect();
        if parts.len() < 2 {
            continue;
        }
        let label = parts[0];
        let pct = parts[1]
            .trim_end_matches('%')
            .parse::<u32>()
            .unwrap_or(0)
            .min(100);
        let color = named_hue(parts.get(2).copied().unwrap_or("acc")).unwrap_or("var(--acc)");
        items.push_str(&format!(
            r#"<div class="now-prog-item"><span class="npi-label">{label}</span>{bar}</div>"#,
            label = inline_label(label),
            bar = share_bar(pct, color),
        ));
    }

    format!(
        r#"<div class="now-prog-block"><div class="now-prog-label">{title}</div><div class="now-prog-list">{items}</div></div>"#,
        title = inline_label(title),
    )
}

/// The theme colour a directive's colour word stands for.
fn named_hue(name: &str) -> Option<&'static str> {
    match name {
        "acc" => Some("var(--acc)"),
        "blue" => Some("var(--fnc)"),
        "purple" => Some("var(--vio)"),
        "warn" => Some("var(--warn)"),
        _ => None,
    }
}

/// A share as a bar and its number. The smallest share still shows as a dot of colour.
fn share_bar(percent: u32, color: &str) -> String {
    let width = match percent {
        0 => "0".to_owned(),
        share => format!("max(3px, {share}%)"),
    };
    format!(
        r#"<div class="npi-bar-wrap"><div class="npi-bar" style="width:{width};background:{color};"></div></div><span class="npi-pct">{percent}%</span>"#
    )
}

/// `:::now-chips` — pill row; prefix line with `*` for accent styling.
pub(crate) fn render_now_chips(body: &str) -> String {
    let mut chips = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let (accent, text) = if let Some(rest) = line.strip_prefix('*') {
            (true, rest.trim())
        } else {
            (false, line)
        };
        let class = if accent {
            "now-chip now-acc"
        } else {
            "now-chip"
        };
        chips.push_str(&format!(
            r#"<span class="{class}">{}</span>"#,
            inline_label(text)
        ));
    }
    format!(r#"<div class="now-chip-row">{chips}</div>"#)
}

/// `:::now-reading` — book rows. Lines: `color | title | author | progress`, where the progress is a
/// share (`60`, `60%`) or words (`ch. 4`), and the colour is one of the names above or any CSS colour.
pub(crate) fn render_now_reading(body: &str) -> String {
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(4, '|').map(str::trim).collect();
        if parts.len() < 4 {
            continue;
        }
        let color = named_hue(parts[0]).map_or_else(|| escape_html(parts[0]), Cow::Borrowed);
        let progress = match parts[3].trim_end_matches('%').parse::<u32>() {
            Ok(share) if share <= 100 => share_bar(share, &color),
            _ => inline_label(parts[3]),
        };
        items.push_str(&format!(
            r#"<div class="now-reading"><div class="nr-spine" style="background:{color}"></div><div class="nr-words"><div class="nr-title">{title}</div><div class="nr-author">{author}</div><div class="nr-progress">{progress}</div></div></div>"#,
            title = inline_label(parts[1]),
            author = inline_label(parts[2]),
        ));
    }
    if items.is_empty() {
        return items;
    }
    format!(r#"<div class="now-reading-list">{items}</div>"#)
}

/// `:::meta-pills` — label | value rows rendered as `.meta-pill` spans.
pub(crate) fn render_meta_pills(body: &str) -> String {
    let mut pills = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(2, '|').map(str::trim).collect();
        let (label, value) = match parts.as_slice() {
            [l, v] => (*l, *v),
            [l] => (*l, ""),
            _ => continue,
        };
        pills.push_str(&format!(
            r#"<span class="meta-pill"><strong>{}</strong> {}</span>"#,
            inline_label(label),
            inline_label(value),
        ));
    }
    format!(r#"<div class="meta-row">{pills}</div>"#)
}

// ── Sub-directive helper ──────────────────────────────────────────────────────

// ── Fenced code blocks (syntect) ──────────────────────────────────────────────

impl MarkdownRenderer {
    /// The numbered, highlighted lines of `code`, one `.ln` span each, ready to sit in a `<pre>`.
    pub(crate) fn highlighted_lines(
        &self,
        code: &str,
        language: &str,
        marks: &LineMarks,
    ) -> String {
        // A line's frame is about 90 bytes, and its colours come to about as much again as its text.
        let mut out = String::with_capacity(code.len() * 4);
        let mut line_no = 0;
        highlight::each_line(code, language, |html| {
            line_no += 1;
            marks.push_line(&mut out, line_no, html);
        });
        out
    }

    pub(crate) fn render_code_block(
        &self,
        fence: CodeFence,
        code: &str,
        run_index: Option<usize>,
    ) -> String {
        let CodeFence {
            language,
            filename,
            marks,
            wrap,
            line_numbers,
            runnable: _,
        } = fence;

        if language.eq_ignore_ascii_case("ansi") || language.eq_ignore_ascii_case("terminal") {
            return render_ansi_block(code, filename, &marks, wrap, line_numbers);
        }

        let code = code.trim_end_matches('\n');
        let line_count = code.lines().count().max(1);
        let ln_width = line_count.to_string().len().max(2);

        let pre = self.highlighted_lines(code, &language, &marks);
        let pre = pre.trim_end_matches('\n');

        code_block_shell(
            CodeShell {
                filename: filename.as_deref(),
                language: &language,
                wrap,
                line_numbers,
                ln_width,
                run_index,
            },
            code,
            pre,
        )
    }
}

/// Renders a ` ```ansi `/` ```terminal ` fence — real captured terminal output
/// (`cargo build --color=always 2>&1`, `cargo test`, etc.), not a language
/// syntect knows how to tokenize. Same `.chead`/gutter/`<pre>` shell as
/// `render_code_block` for visual consistency, but each line's SGR escape
/// codes are converted to real color/weight/decoration instead of being
/// syntax-highlighted.
///
/// Colors resolve through the site's own theme tokens (`ansi-to-html`'s
/// default output is `color:var(--red,#a00)` etc. — the CSS variable names
/// it emits for the 16 ANSI colors are aliased onto `--red`/`--warn`/`--acc`/
/// etc. in `_tokens.scss`), so a pasted `rustc` error picks up the reader's
/// active theme instead of hardcoded ANSI hex that might not read well
/// against it.
///
/// Deliberately per-line, not whole-block: converting the entire block in one
/// pass would let an unclosed SGR sequence's styling bleed across a line
/// boundary, but splitting *that* HTML back into `.code-line` wrappers (for
/// the shared gutter/highlight-line machinery) risks cutting a still-open
/// `<span>` in half — the same problem `render_code_block`'s `carry_open`
/// solves for syntect, which isn't reproducible against a black-box
/// converter. In practice this is a non-issue: well-behaved CLI output
/// (`rustc`, `cargo`, `clippy`) resets styling before every newline.
fn render_ansi_block(
    code: &str,
    filename: Option<String>,
    marks: &LineMarks,
    wrap: bool,
    line_numbers: bool,
) -> String {
    let code = code.trim_end_matches('\n');
    let line_count = code.lines().count().max(1);
    let ln_width = line_count.to_string().len().max(2);

    let mut pre = String::new();
    for (i, raw_line) in code.lines().enumerate() {
        // A malformed/unsupported escape sequence degrades to plain escaped
        // text for that line rather than failing the whole block — consistent
        // with every other directive here: a rendering hiccup is never fatal.
        let converted =
            ansi_to_html::convert(raw_line).unwrap_or_else(|_| escape_html(raw_line).into_owned());
        let body = if converted.trim().is_empty() {
            "<span>&nbsp;</span>".to_owned()
        } else {
            converted
        };
        marks.push_line(&mut pre, i + 1, &body);
    }

    // Copy button grabs the plain text a reader would actually want to paste
    // (into a search, an issue, a shell) — not raw ANSI escape bytes.
    let plain = strip_ansi_escapes::strip_str(code);
    code_block_shell(
        CodeShell {
            filename: filename.as_deref(),
            language: "terminal",
            wrap,
            line_numbers,
            ln_width,
            run_index: None,
        },
        &plain,
        &pre,
    )
}

/// How a code block's frame is drawn, from its fence attributes.
struct CodeShell<'a> {
    filename: Option<&'a str>,
    language: &'a str,
    wrap: bool,
    line_numbers: bool,
    ln_width: usize,
    /// Position among the document's runnable blocks; `Some` draws the Run button.
    run_index: Option<usize>,
}

/// The frame every code block shares: a header with the file name (when the fence
/// names one), the language and a copy button, then the lines.
///
/// Presentation flags carried by the fence attrs (`wrap`, `linenos`) become classes the
/// frontend CSS reacts to: `.wrap` soft-wraps long lines, `.nolines` hides the gutter.
fn code_block_shell(shell: CodeShell<'_>, copy_text: &str, pre: &str) -> String {
    let mut classes = String::from("cb");
    if shell.wrap {
        classes.push_str(" wrap");
    }
    if !shell.line_numbers {
        classes.push_str(" nolines");
    }
    let run_button = match shell.run_index {
        Some(index) => {
            classes.push_str(" runnable");
            format!(
                r#"<button type="button" class="k-btn go xs" data-run="{index}">▶ Run</button>"#
            )
        }
        None => String::new(),
    };
    let file = shell
        .filename
        .map(|name| format!(r#"<span class="fn">{}</span>"#, escape_html(name)))
        .unwrap_or_default();
    let language = if shell.language.is_empty() {
        String::new()
    } else {
        format!(
            r#"<span class="lang">{}</span>"#,
            escape_html(shell.language)
        )
    };
    // Raw source lives in `data-copy` so the copy button never grabs line numbers.
    // Newlines must be entity-encoded — literal breaks in attributes split comrak's HTML pass.
    format!(
        r#"<figure class="{classes}" data-lang="{lang}"><div class="cb-h">{file}{language}<span class="sp"></span>{run_button}<button type="button" class="cb-cp" data-copy="{copy}">Copy</button></div><pre style="--code-ln-col:{ln_width}ch">{pre}</pre></figure>"#,
        lang = escape_html(shell.language),
        copy = encode_attr_value(copy_text),
        ln_width = shell.ln_width,
    )
}

pub(crate) struct CodeFence {
    pub(crate) language: String,
    pub(crate) filename: Option<String>,
    pub(crate) marks: LineMarks,
    wrap: bool,
    pub(crate) line_numbers: bool,
    pub(crate) runnable: bool,
}

/// Parse a fence info string: `rust filename="queue.rs" highlight="1,3-5" wrap="true" linenos="false"`.
pub(crate) fn parse_code_fence(info: &str) -> CodeFence {
    let language = info
        .split_whitespace()
        .next()
        .filter(|t| !t.contains('='))
        .unwrap_or("")
        .to_owned();

    CodeFence {
        language,
        filename: fence_attr(info, "filename"),
        marks: LineMarks {
            highlighted: line_range_attr(info, "highlight"),
            inserted: line_range_attr(info, "ins"),
            deleted: line_range_attr(info, "del"),
            ..LineMarks::default()
        },
        wrap: fence_attr(info, "wrap").as_deref() == Some("true"),
        // Line numbers are on by default; only an explicit `linenos="false"` hides them.
        line_numbers: fence_attr(info, "linenos").as_deref() != Some("false"),
        runnable: fence_attr(info, "run").as_deref() == Some("true"),
    }
}

/// Every fenced code block, in document order, without rendering anything.
pub fn code_blocks(markdown: &str) -> Vec<CodeBlock> {
    let (nodes, _) = directive::parse(markdown);
    document_code(&nodes)
        .iter()
        .map(|f| f.code_block())
        .collect()
}

/// What the API can run: a lone code block, or a whole `:::codebase` project.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RunnableSource {
    Block(CodeBlock),
    Project(RunnableProject),
}

/// A project to run: every file and the entry, with the entry's language token.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunnableProject {
    pub language: String,
    pub entry: String,
    /// Path and text of every file, in the project's order.
    pub files: Vec<(String, String)>,
}

/// The runnable blocks and projects in document order, without rendering anything. The API runs one
/// of these by its position (the Run button's `data-run`), so a reader can only ever run what the
/// author published.
pub fn runnable_sources(markdown: &str) -> Vec<RunnableSource> {
    runnable_entries(markdown)
        .into_iter()
        .map(|entry| entry.source)
        .collect()
}

/// A runnable block or project and the fence that follows it in the document, so a caller that tests code can
/// find the expected output the author wrote under it. The following fence is only the next one in the page: what
/// it means (an `output` fence, a sibling file of a project, another example) is the caller's to decide.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunnableEntry {
    pub source: RunnableSource,
    pub next_fence: Option<CodeBlock>,
}

/// Like [`runnable_sources`] (same order, same numbering), with the next fence of each.
pub fn runnable_entries(markdown: &str) -> Vec<RunnableEntry> {
    let (nodes, _) = directive::parse(markdown);
    let fences = document_code(&nodes);
    fences
        .iter()
        .enumerate()
        .filter(|(_, f)| f.run_index.is_some())
        .filter_map(|(at, f)| {
            Some(RunnableEntry {
                source: source_of(f)?,
                next_fence: fence_after(&fences, at),
            })
        })
        .collect()
}

/// The fence as something to run: itself, or the whole project it is a file of.
fn source_of(fence: &DocumentFence<'_>) -> Option<RunnableSource> {
    match fence.project {
        None => Some(RunnableSource::Block(fence.code_block())),
        Some(block) => crate::codebase::project_to_try(block).map(|run| {
            RunnableSource::Project(RunnableProject {
                language: run.language,
                entry: run.entry,
                files: run.files,
            })
        }),
    }
}

/// The next fence after the one at `at` that is not another file of the same project.
fn fence_after(fences: &[DocumentFence<'_>], at: usize) -> Option<CodeBlock> {
    let project = fences[at].project.map(|block| block.line);
    fences[at + 1..]
        .iter()
        .find(|later| project.is_none() || later.project.map(|block| block.line) != project)
        .map(DocumentFence::code_block)
}

/// One code fence or `:::codebase` project of a document, whether or not readers can run it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CodeEntry {
    /// The line of the document it starts on, 1-based.
    pub line: usize,
    /// Whether the page draws a Run button on it.
    pub runnable: bool,
    pub source: RunnableSource,
    pub next_fence: Option<CodeBlock>,
}

/// Every code fence and project in document order, so a caller can try code that the page does not run. A project
/// with no entry marked starts from its `main` or `index` file, else from its first.
pub fn code_entries(markdown: &str) -> Vec<CodeEntry> {
    let (nodes, _) = directive::parse(markdown);
    let fences = document_code(&nodes);
    let mut seen_projects = HashSet::new();
    fences
        .iter()
        .enumerate()
        .filter(|(_, f)| {
            f.project
                .is_none_or(|block| seen_projects.insert(block.line))
        })
        .filter_map(|(at, f)| {
            Some(CodeEntry {
                line: f.project.map_or(f.fenced.line, |block| block.line),
                runnable: match f.project {
                    None => f.run_index.is_some(),
                    Some(block) => crate::codebase::project_run(block).is_some(),
                },
                source: source_of(f)?,
                next_fence: fence_after(&fences, at),
            })
        })
        .collect()
}

fn line_range_attr(info: &str, key: &str) -> LineSet {
    fence_attr(info, key)
        .map(|spec| LineSet::parse(&spec))
        .unwrap_or_default()
}

/// Pull a `key="value"` attribute out of a fence info string. The key must start a word, so
/// `del` does not match inside `model="…"`.
pub(crate) fn fence_attr(info: &str, key: &str) -> Option<String> {
    let needle = format!("{key}=\"");
    let at = info
        .match_indices(&needle)
        .map(|(at, _)| at)
        .find(|&at| at == 0 || info[..at].ends_with(char::is_whitespace))?;
    let start = at + needle.len();
    let len = info[start..].find('"')?;
    Some(info[start..start + len].to_owned())
}

// ── Utilities ─────────────────────────────────────────────────────────────────

pub(crate) fn slug_id(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .to_owned()
}

const SECONDS_PER_WORD: f64 = 60.0 / 200.0;
/// A line of code is taken in at a glance, and nobody goes through all of a long listing.
const SECONDS_PER_CODE_LINE: f64 = 2.0;
const LONGEST_LOOK_AT_A_LISTING: f64 = 90.0;

/// Whole minutes, at least 1: the words at 200 a minute and a look at each listing. Marks such as `|` and `:::`, and the source of a
/// drawing, are not read, so they do not count.
fn reading_time(markdown: &str) -> i32 {
    let mut seconds = 0.0;
    let mut in_drawing = false;
    // The character of the fence a listing is in, and what looking at it takes so far.
    let mut listing: Option<(char, f64)> = None;
    for line in blank_directives(markdown).lines() {
        let trimmed = line.trim();
        match listing {
            Some((fence, look)) if closes_fence(trimmed, fence) => {
                seconds += look.min(LONGEST_LOOK_AT_A_LISTING);
                listing = None;
            }
            Some((fence, look)) => {
                let line_takes = if trimmed.is_empty() {
                    0.0
                } else {
                    SECONDS_PER_CODE_LINE
                };
                listing = Some((fence, look + line_takes));
            }
            None => {
                listing = fence_marker(trimmed).map(|fence| (fence, 0.0));
                in_drawing |= trimmed.starts_with("<svg");
                if listing.is_none() && !in_drawing {
                    let words = trimmed
                        .split_whitespace()
                        .filter(|word| word.contains(char::is_alphanumeric));
                    seconds += words.count() as f64 * SECONDS_PER_WORD;
                }
                in_drawing &= !trimmed.contains("</svg>");
            }
        }
    }
    ((seconds / 60.0).ceil() as i32).max(1)
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod wikilink_tests {
    use super::*;
    use crate::types::{LinkTarget, NoLinkTargets};

    /// Knows one page, so every test can exercise both the resolved and the
    /// unresolved branch without a second fixture.
    struct OnePage;

    impl LinkTargets for OnePage {
        fn resolve(&self, slug: &str) -> Option<LinkTarget> {
            (slug == "ownership").then(|| LinkTarget {
                href: "/wiki/rust/ownership".to_owned(),
                title: "Ownership".to_owned(),
            })
        }
    }

    fn render(markdown: &str) -> Rendered {
        MarkdownRenderer::new().render(markdown, &OnePage)
    }

    #[test]
    fn a_resolved_wikilink_without_a_label_reads_as_the_page_title() {
        let out = render("See [[ownership]] for details.");
        assert!(
            out.html
                .contains(r#"<a class="wikilink" href="/wiki/rust/ownership""#),
            "{}",
            out.html
        );
        assert!(out.html.contains(">Ownership</span></a>"), "{}", out.html);
        assert!(out.diagnostics.is_empty());
    }

    #[test]
    fn a_label_after_the_pipe_is_what_the_reader_sees() {
        let out = render("See [[ownership|how borrowing works]].");
        assert!(
            out.html.contains(">how borrowing works</span></a>"),
            "{}",
            out.html
        );
        assert_eq!(out.links[0].target_slug, "ownership");
        assert_eq!(out.links[0].label, "how borrowing works");
    }

    #[test]
    fn an_unresolved_wikilink_is_not_clickable_and_reports_a_diagnostic() {
        let out = render("See [[not-written-yet]].");
        assert!(
            out.html.contains(r#"<span class="wikilink is-unresolved"#),
            "{}",
            out.html
        );
        assert!(
            !out.html.contains(r#"href="not-written-yet"#),
            "{}",
            out.html
        );
        assert_eq!(out.diagnostics.len(), 1);
        assert!(out.diagnostics[0].message.contains("not-written-yet"));
        assert!(!out.links[0].resolved);
    }

    #[test]
    fn a_wikilink_inside_a_code_span_stays_literal() {
        // The whole reason wikilinks are parsed by comrak rather than by a
        // pass of our own: a post *about* wikilink syntax must be able to
        // show the syntax without it turning into a link.
        let out = render("Write `[[ownership]]` to link a page.");
        assert!(!out.html.contains("class=\"wikilink\""), "{}", out.html);
        assert!(out.links.is_empty());
    }

    #[test]
    fn a_wikilink_inside_a_fenced_code_block_stays_literal() {
        let out = render("```md\n[[ownership]]\n```\n");
        assert!(!out.html.contains("class=\"wikilink\""), "{}", out.html);
        assert!(out.links.is_empty());
    }

    #[test]
    fn the_same_target_twice_is_one_outgoing_link() {
        let out = render("[[ownership]] and again [[ownership|second time]].");
        assert_eq!(out.links.len(), 1);
        // First mention wins the label — the edge is named once.
        assert_eq!(out.links[0].label, "ownership");
    }

    #[test]
    fn a_wikilink_label_is_escaped_rather_than_injected_as_html() {
        let out = render("[[ownership|<script>alert(1)</script>]]");
        assert!(!out.html.contains("<script>"), "{}", out.html);
        assert!(out.html.contains("&lt;script&gt;"), "{}", out.html);
    }

    #[test]
    fn without_a_corpus_every_wikilink_is_an_unresolved_stub() {
        let out = MarkdownRenderer::new().render("[[ownership]]", &NoLinkTargets);
        assert!(out.html.contains("is-unresolved"), "{}", out.html);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::NoLinkTargets;

    #[test]
    fn a_table_too_wide_for_a_phone_names_its_columns_for_the_stacked_entries() {
        let html = MarkdownRenderer::new()
            .render("| Mode | What it does | When to use it |\n|---|---|---|\n| fast | skips the check for a held lock | reads that may be stale |", &NoLinkTargets)
            .html;
        assert!(
            html.starts_with(r#"<div class="tbl-x stack" data-names="beside" style="--c1:'"#),
            "{html}"
        );
        assert!(html.contains("What it does"), "{html}");
    }

    fn stacked(table: &str) -> String {
        let html = MarkdownRenderer::new().render(table, &NoLinkTargets).html;
        html[..html.find('>').expect("a frame")].to_owned()
    }

    #[test]
    fn a_stacked_table_puts_the_names_of_its_columns_where_they_take_the_fewest_lines() {
        let short = stacked(
            "| Structure | Insert | Cancel | Find next one |\n|---|---|---|---|\n| binary heap | O(log n) | marks it only | O(1), look at the top |",
        );
        assert!(short.contains(r#"data-names="beside""#), "{short}");
        assert!(short.contains("--name-chars:13"), "{short}");
        let long_name = stacked(
            "| Scheme | Arbitrary node removal | Reads per lookup |\n|---|---|---|\n| a ring of virtual nodes | yes | one, sometimes two |",
        );
        assert!(long_name.contains(r#"data-names="across""#), "{long_name}");
        let prose = stacked(
            "| Surface | What to try | Common oversight |\n|---|---|---|\n| Read | Fetch the other account's object | Detail view checked, export or PDF not |",
        );
        assert!(prose.contains(r#"data-names="above""#), "{prose}");
    }

    #[test]
    fn a_first_column_of_numbers_shares_a_line_with_its_name() {
        let numbered = stacked(
            "| Poll | What happens | Queue afterwards |\n|---|---|---|\n| 1 | prints step 1, yields to it | b, p, a, and then the rest |",
        );
        assert!(numbered.contains("data-short-keys"), "{numbered}");
    }

    #[test]
    fn long_column_names_over_short_values_stay_a_table() {
        let html = MarkdownRenderer::new()
            .render(
                "| Block | Immediate dominator | Dominance frontier |\n|---|---|---|\n| B1 | B0 | B1, B4 |",
                &NoLinkTargets,
            )
            .html;
        assert!(html.starts_with("<div class=\"tbl-x\">"), "{html}");
    }

    #[test]
    fn a_table_a_phone_has_room_for_stays_a_table() {
        let html = MarkdownRenderer::new()
            .render(
                "| Queue | Reads | P95 |\n|---|---|---|\n| mutex | 1,204 | 18 ms |",
                &NoLinkTargets,
            )
            .html;
        assert!(html.starts_with("<div class=\"tbl-x\">"), "{html}");
    }

    #[test]
    fn a_column_name_cannot_leave_its_css_string() {
        assert_eq!(css_string("a';b\\"), "'a\u{2019};b\u{ff3c}'");
    }

    #[test]
    fn a_column_name_with_punctuation_stays_on_a_stacked_table() {
        let out = MarkdownRenderer::new().render(
            "| Value | in, pass 1 | short-range & \"rest\" | a < b |\n|---|---|---|---|\n| the one that is read twice | yes, it is | only the first of them | no |",
            &NoLinkTargets,
        );
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        assert!(out.html.contains("--c2:'in, pass 1';"), "{}", out.html);
    }

    #[test]
    fn a_quoted_title_on_a_free_text_child_loses_its_quotes_and_is_escaped() {
        let source = ":::signals\n:::signal \"Cache <hot> & cold\"\nWhy.\n:::\n:::\n\n:::grid\n:::gitem \"Api\"\nWhat.\n:::\n:::";
        let html = MarkdownRenderer::new().render(source, &NoLinkTargets).html;
        assert!(
            html.contains(r#"<div class="decision-title">Cache &lt;hot&gt; &amp; cold</div>"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<div class="cov-service">Api</div>"#),
            "{html}"
        );
    }

    #[test]
    fn a_short_link_is_kept_whole_and_a_long_one_or_a_picture_is_not() {
        let html = |markdown: &str| {
            MarkdownRenderer::new()
                .render(markdown, &NoLinkTargets)
                .html
        };
        let short = html("See [Envoy's `retry_budget`](https://envoyproxy.io).");
        assert!(
            short.contains(r#"<span class="whole">Envoy's <code>retry_budget</code></span></a>"#),
            "{short}"
        );
        let long = html("See [the paper on tail latency at scale](https://example.com).");
        assert!(!long.contains("whole"), "{long}");
        let picture = html("[![Logo](/u/a.png)](https://example.com)");
        assert!(!picture.contains("whole"), "{picture}");
    }

    #[test]
    fn an_image_alone_with_a_title_is_a_figure_with_that_caption() {
        let html = MarkdownRenderer::new()
            .render(
                "![Lookup time](/u/a.png \"p99 of <Vec> & \\\"HashMap\\\"\")",
                &NoLinkTargets,
            )
            .html;
        assert!(
            html.contains(r#"<figure class="shot" data-figure>"#),
            "{html}"
        );
        assert!(
            html.contains(
                "<figcaption>p99 of &lt;Vec&gt; &amp; &quot;HashMap&quot;</figcaption></figure>"
            ),
            "{html}"
        );
        assert!(!html.contains("title="), "{html}");
    }

    #[test]
    fn an_image_without_a_title_or_inside_a_sentence_is_no_figure() {
        for source in [
            "![Lookup time](/u/a.png)",
            "Press ![the gear](/u/gear.png \"Settings\") to begin.",
        ] {
            let html = MarkdownRenderer::new().render(source, &NoLinkTargets).html;
            assert!(!html.contains("<figure"), "{html}");
        }
    }

    #[test]
    fn a_formula_in_a_sentence_keeps_its_tex_wherever_words_can_stand() {
        let html = |source: &str| MarkdownRenderer::new().render(source, &NoLinkTargets).html;
        let span = r#"<span data-math-style="inline">O(n\,\log_2 n_1)</span>"#;
        for source in [
            r"Sorting takes $O(n\,\log_2 n_1)$ steps.",
            r"- $O(n\,\log_2 n_1)$",
            "| a |\n|---|\n| $O(n\\,\\log_2 n_1)$ |",
            ":::callout info \"Cost\"\n$O(n\\,\\log_2 n_1)$ steps.\n:::",
            ":::tabs\n:::tab \"X\"\n:::concept rust \"X\"\n$O(n\\,\\log_2 n_1)$\n:::\n:::\n:::",
        ] {
            assert!(html(source).contains(span), "{source}: {}", html(source));
        }
        assert!(
            html("It is $$a < b$$ here.")
                .contains(r#"<span data-math-style="display">a &lt; b</span>"#)
        );
    }

    #[test]
    fn dollars_of_prices_hashes_and_variables_stay_text() {
        for source in [
            "It costs $5 and $10 a month.",
            "Stored as $argon2id$v=19$m=65536,t=3,p=4$salt$hash in the row.",
            "Append to $HOME:$PATH and stop.",
            "The key is `$x$` in the code.",
            "Set $HOME and `$PATH` first.",
        ] {
            let html = MarkdownRenderer::new().render(source, &NoLinkTargets).html;
            assert!(!html.contains("data-math-style"), "{html}");
            assert_eq!(
                html.matches('$').count(),
                source.matches('$').count(),
                "{html}"
            );
        }
    }

    #[test]
    fn what_stands_between_dollars_of_words_is_still_markdown() {
        let html = MarkdownRenderer::new()
            .render("Set $HOME, **then** `$PATH` or $A:*b*:$C.", &NoLinkTargets)
            .html;
        assert_eq!(
            html.trim(),
            "<p>Set $HOME, <strong>then</strong> <code>$PATH</code> or $A:<em>b</em>:$C.</p>"
        );
    }

    #[test]
    fn frames_each_table_in_one_wrapper() {
        let out =
            MarkdownRenderer::new().render("| a | b |\n|---|---|\n| 1 | 2 |\n", &NoLinkTargets);
        let html = out.html.trim();
        assert!(html.starts_with("<div class=\"tbl-x\">\n<table>"), "{html}");
        assert!(html.ends_with("</table>\n</div>"), "{html}");
    }

    #[test]
    #[cfg(feature = "highlight")]
    fn highlights_fenced_code() {
        let out = MarkdownRenderer::new().render("```rust\nlet x = 1;\n```", &NoLinkTargets);
        // Tokens carry the kit's classes (themed via CSS, not inline colors); our wrapper
        // adds the `.cb` frame around them.
        assert!(out.html.contains("class=\"cb\""));
        assert!(out.html.contains("class=\"cb-cp\""));
        assert!(out.html.contains("class=\"ln\""));
        assert!(
            out.html.contains(r#"<span class="k-kw">let</span>"#),
            "{}",
            out.html
        );
        assert!(
            out.html.contains(r#"<span class="k-num">1</span>"#),
            "{}",
            out.html
        );
        assert!(!out.html.contains("style=\"color:#"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_converts_sgr_color_codes_to_theme_variables() {
        let md = "```ansi\n\x1b[31merror[E0502]\x1b[0m: cannot borrow\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("var(--red"), "{}", out.html);
        assert!(out.html.contains("error[E0502]"), "{}", out.html);
        // The escape bytes themselves must never reach the page.
        assert!(!out.html.contains('\x1b'), "{}", out.html);
    }

    #[test]
    fn ansi_fence_bold_becomes_a_real_tag_not_a_color_hack() {
        let md = "```ansi\n\x1b[1mbold text\x1b[0m\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<b>bold text</b>"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_reuses_the_same_chrome_as_a_regular_code_block() {
        let md = "```ansi filename=\"cargo build\"\nplain line\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<span class="fn">cargo build</span>"#));
        assert!(out.html.contains("class=\"cb-cp\""));
        assert!(out.html.contains("class=\"ln\""));
    }

    #[test]
    fn terminal_is_an_alias_for_ansi() {
        let md = "```terminal\n\x1b[32mok\x1b[0m\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("var(--green"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_copy_button_gets_plain_text_not_escape_codes() {
        let md = "```ansi\n\x1b[31merror\x1b[0m: bad thing\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html.contains(r#"data-copy="error: bad thing""#),
            "{}",
            out.html
        );
    }

    #[test]
    fn ansi_fence_highlight_attr_still_marks_the_line() {
        let md = "```ansi highlight=\"2\"\nfirst\nsecond\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="ln hl""#), "{}", out.html);
    }

    #[test]
    fn ansi_fence_malformed_escape_degrades_to_plain_text_instead_of_failing() {
        // An incomplete/invalid CSI sequence must never take down the whole render.
        let md = "```ansi\n\x1b[9999999999999999999mnot a real code\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("not a real code"), "{}", out.html);
    }

    #[test]
    #[cfg(feature = "highlight")]
    fn powershell_fences_are_actually_highlighted_not_plain_text() {
        // Syntect's own bundled defaults don't include PowerShell — this would
        // silently fall back to `text plain` without the `two-face` syntax set.
        let out =
            MarkdownRenderer::new().render("```powershell\n# comment\n$x = 1\n```", &NoLinkTargets);
        assert!(!out.html.contains("text plain"), "{}", out.html);
        assert!(out.html.contains("comment"), "{}", out.html);
    }

    #[test]
    fn a_diagnostic_after_a_fence_points_at_the_line_the_author_wrote() {
        let md = "```rust\nlet a = 1;\nlet b = 2;\n```\n\n:::nope\nx\n:::\n";
        let rendered = MarkdownRenderer::new().render(md, &crate::types::NoLinkTargets);
        assert_eq!(rendered.diagnostics.len(), 1);
        assert_eq!(rendered.diagnostics[0].line, 6);
    }

    #[test]
    fn a_fence_that_shows_a_shorter_fence_renders_as_one_block() {
        let md = "````md\n```rust\nfn main() {}\n```\n````\n";
        let rendered = MarkdownRenderer::new().render(md, &crate::types::NoLinkTargets);
        assert_eq!(rendered.code_blocks.len(), 1);
        assert_eq!(rendered.code_blocks[0].code, "```rust\nfn main() {}\n```");
    }

    #[test]
    fn run_buttons_number_the_runnable_fences_the_way_the_api_looks_them_up() {
        let md = "```rust\nA\n```\n```rust run=\"true\"\nB\n```\n```rust run=\"true\"\nC\n```\n";
        let rendered = MarkdownRenderer::new().render(md, &crate::types::NoLinkTargets);
        assert!(rendered.html.contains(r#"data-run="0""#));
        assert!(rendered.html.contains(r#"data-run="1""#));
        let runnable = runnable_sources(md);
        assert_eq!(runnable.len(), 2);
        assert_eq!(block_code(&runnable[1]), "C");
    }

    #[test]
    fn inserted_and_deleted_lines_are_marked_with_a_sign_and_spoken_text() {
        let md = "```rust ins=\"2\" del=\"3-4\" highlight=\"1\"\na\nb\nc\nd\ne\n```";
        let html = MarkdownRenderer::new()
            .render(md, &crate::types::NoLinkTargets)
            .html;
        assert!(
            html.contains(r#"<span class="ln hl" data-line="1">"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="ln add" data-line="2">"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="ln del" data-line="3">"#),
            "{html}"
        );
        assert!(
            html.contains(r#"<span class="ln del" data-line="4">"#),
            "{html}"
        );
        assert!(
            html.contains(
                r#"<span class="sr">added, </span>2<span class="sg" aria-hidden="true">+</span>"#
            ),
            "{html}"
        );
        assert!(html.contains("removed, </span>3"), "{html}");
        assert!(
            html.contains(r#"<span class="ln" data-line="5">"#),
            "{html}"
        );
    }

    #[test]
    fn a_fence_attribute_name_must_start_a_word() {
        assert_eq!(
            fence_attr(r#"rust model="x" del="2""#, "del").as_deref(),
            Some("2")
        );
        assert_eq!(fence_attr(r#"rust model="x""#, "del"), None);
        assert_eq!(fence_attr(r#"del="1""#, "del").as_deref(), Some("1"));
    }

    #[test]
    fn code_fence_attrs_set_filename_and_highlight() {
        let md = "```rust filename=\"queue.rs\" highlight=\"2\"\nlet a = 1;\nlet b = 2;\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<span class="fn">queue.rs</span>"#));
        assert!(out.html.contains(r#"class="ln hl""#));
        assert!(out.html.contains(r#"class="tx""#));
        assert!(!out.html.contains("</div></p>"));
        assert!(
            out.html
                .contains(r#"data-copy="let a = 1;&#10;let b = 2;""#)
        );
    }

    #[test]
    fn code_fence_blank_line_does_not_break_html() {
        let md = r#"```rust filename="handoff.rs" highlight="4-5"
data.write(payload);
ready.store(true, Ordering::Release);

if ready.load(Ordering::Acquire) {
    let v = data.read();
}
```"#;
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(!out.html.contains("<p>if"));
        assert!(!out.html.contains("</div></p>"));
        assert!(out.html.contains("Ordering::Acquire"));
        assert!(out.html.contains("ln hl"));
    }

    #[test]
    #[cfg(feature = "highlight")]
    fn code_fence_scope_spanning_multiple_lines_stays_balanced() {
        // A `{ }` block is one syntect scope across several source lines. Tokens are flat
        // spans, so every line must open exactly as many spans as it closes and stand alone.
        let md = r#"```rust
if self.head.compare_exchange(head, next, Acquire, Relaxed).is_ok() {
    break;
}
```"#;
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        for line in out.html.split("<span class=\"ln").skip(1) {
            assert_eq!(
                line.matches("<span").count() + 1,
                line.matches("</span>").count(),
                "unbalanced spans in a code line: {line}"
            );
        }
    }

    #[test]
    #[cfg(feature = "highlight")]
    fn highlighting_classifies_keywords_types_functions_macros_and_numbers() {
        let md = "```rust\nlet a: Vec<usize> = 0;\nprintln!(\"{}\", a.load(Relaxed));\n```";
        let html = MarkdownRenderer::new().render(md, &NoLinkTargets).html;
        for expected in [
            r#"<span class="k-kw">let</span>"#,
            r#"<span class="k-ty">Vec</span>"#,
            r#"<span class="k-ty">usize</span>"#,
            r#"<span class="k-fn">load</span>"#,
            r#"<span class="k-num">0</span>"#,
        ] {
            assert!(html.contains(expected), "missing {expected} in {html}");
        }
        assert!(html.contains("k-mac"), "no macro token in {html}");
    }

    #[test]
    fn code_fence_wrap_and_nolines_flags_set_classes() {
        let md = "```rust wrap=\"true\" linenos=\"false\"\nlet a = 1;\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="cb wrap nolines""#));
        // Defaults: neither flag → plain `.cb`.
        let plain = MarkdownRenderer::new().render("```rust\nlet a = 1;\n```", &NoLinkTargets);
        assert!(plain.html.contains(r#"class="cb""#));
        assert!(!plain.html.contains("nolines"));
    }

    #[test]
    fn only_run_fences_get_a_button_numbered_among_the_runnable_ones() {
        let md = "```python\nprint(0)\n```\n\n```python run=\"true\"\nprint(1)\n```\n\n```go run=\"true\"\nprint(2)\n```";
        let html = MarkdownRenderer::new().render(md, &NoLinkTargets).html;
        assert_eq!(html.matches(r#"class="k-btn go xs""#).count(), 2);
        assert!(html.contains(r#"data-run="0""#) && html.contains(r#"data-run="1""#));
        assert!(html.contains(r#"class="cb runnable""#));
    }

    #[test]
    fn runnable_sources_numbers_match_the_buttons_the_renderer_draws() {
        let md = "```rust\nlet skipped = 0;\n```\n\n```sh run=\"true\"\necho first\n```\n\n```py run=\"true\"\nprint('second')\n```";
        let blocks = runnable_sources(md);
        assert_eq!(blocks.len(), 2);
        let RunnableSource::Block(first) = &blocks[0] else {
            panic!("a lone fence is a block")
        };
        assert_eq!(
            (first.language.as_str(), first.code.as_str()),
            ("sh", "echo first")
        );
        assert_eq!(block_code(&blocks[1]), "print('second')");
    }

    #[test]
    fn code_entries_number_every_fence_and_whole_projects_with_the_output_that_follows_them() {
        let md = "```rust\nlet a = 1;\n```\n\n:::codebase Queue\n```py filename=\"queue.py\"\nx = 1\n```\n```py filename=\"main.py\"\nprint(1)\n```\n:::\n\n```output\n1\n```\n";
        let entries = code_entries(md);
        assert_eq!(entries.len(), 3, "{entries:?}");
        assert_eq!((entries[0].line, entries[0].runnable), (1, false));
        let RunnableSource::Project(project) = &entries[1].source else {
            panic!("the project is one entry")
        };
        assert_eq!(
            (project.entry.as_str(), project.files.len()),
            ("main.py", 2)
        );
        assert!(!entries[1].runnable);
        assert_eq!(
            entries[1].next_fence.as_ref().map(|f| f.language.as_str()),
            Some("output")
        );
    }

    #[test]
    fn a_runnable_entry_carries_the_fence_that_follows_it() {
        let md = "```py run=\"true\"\nprint(1)\n```\n\nIt prints:\n\n```output\n1\n```\n\n```py run=\"true\"\nprint(2)\n```";
        let entries = runnable_entries(md);
        assert_eq!(entries.len(), 2);
        let next = entries[0]
            .next_fence
            .as_ref()
            .expect("an output fence follows");
        assert_eq!(
            (next.language.as_str(), next.code.as_str()),
            ("output", "1")
        );
        assert_eq!(entries[1].next_fence, None);
    }

    #[test]
    fn a_fence_inside_a_leaf_directive_is_drawn_as_a_code_block_not_a_bare_pre() {
        for directive in [
            "details \"More\"",
            "callout info \"Note\"",
            "aside \"Tip\"",
            "quote \"Ada\"",
        ] {
            let md = format!(":::{directive}\nBefore.\n\n```rust\nfn main() {{}}\n```\n:::\n");
            let html = MarkdownRenderer::new().render(&md, &NoLinkTargets).html;
            assert!(html.contains(r#"class="cb"#), "{directive}: {html}");
            assert!(html.contains("code-ln-col"), "{directive}: {html}");
            assert!(!html.contains("<pre><code"), "{directive}: {html}");
        }
    }

    #[test]
    fn a_runnable_fence_inside_a_directive_keeps_its_place_among_the_runnable_ones() {
        let md = "```sh run=\"true\"\necho first\n```\n\n:::details \"More\"\n```py run=\"true\"\nprint('second')\n```\n:::\n";
        let html = MarkdownRenderer::new().render(md, &NoLinkTargets).html;
        assert!(
            html.contains(r#"data-run="0""#) && html.contains(r#"data-run="1""#),
            "{html}"
        );
        assert_eq!(block_code(&runnable_sources(md)[1]), "print('second')");
    }

    #[test]
    fn a_problem_inside_a_directive_body_is_reported_once_on_its_own_line() {
        let md = "Intro\n\n:::callout info \"Note\"\ntext\n:::nonsense\ninner\n:::\n:::\n";
        let diagnostics = MarkdownRenderer::new()
            .render(md, &NoLinkTargets)
            .diagnostics;
        let unknown: Vec<_> = diagnostics
            .iter()
            .filter(|d| d.message.contains("nonsense"))
            .collect();
        assert_eq!(unknown.len(), 1, "{diagnostics:?}");
        assert_eq!(unknown[0].line, 5);
    }

    #[test]
    fn reading_time_is_at_least_one() {
        assert_eq!(
            MarkdownRenderer::new()
                .render("one two three", &NoLinkTargets)
                .reading_min,
            1
        );
    }

    #[test]
    fn a_card_shows_angle_brackets_as_text() {
        let markdown = ":::cards\n:::card blue \"Box<T>\" \"owns: Vec<T>\"\n- Rc<T>\n:::\n:::\n";

        let out = MarkdownRenderer::new().render(markdown, &NoLinkTargets);

        for text in ["Box&lt;T&gt;", "Vec&lt;T&gt;", "Rc&lt;T&gt;"] {
            assert!(out.html.contains(text), "{text} missing from {}", out.html);
        }
    }

    #[test]
    fn a_drawing_does_not_lengthen_the_reading_time() {
        let shapes = "<rect x=\"0\" y=\"0\" width=\"10\" height=\"10\"/>\n".repeat(200);
        let markdown = format!(":::diagram\n<svg viewBox=\"0 0 10 10\">\n{shapes}</svg>\n:::\n");

        let rendered = MarkdownRenderer::new().render(&markdown, &NoLinkTargets);

        assert_eq!(rendered.reading_min, 1);
    }

    #[test]
    fn a_listing_takes_a_look_at_its_lines_and_no_longer_than_a_minute_and_a_half() {
        let minutes = |markdown: &str| {
            MarkdownRenderer::new()
                .render(markdown, &NoLinkTargets)
                .reading_min
        };
        let words = "word ".repeat(200);
        let listing = |lines: usize| format!("```rust\n{}```\n", "let a = b + c;\n".repeat(lines));

        assert_eq!(minutes(&format!("{words}\n\n{}", listing(20))), 2);
        assert_eq!(minutes(&format!("{words}\n\n{}", listing(900))), 3);
    }

    #[test]
    fn the_marks_of_a_table_and_a_block_are_not_words() {
        let markdown = format!(":::callout tip\n{}\n:::\n", "word | ".repeat(200));
        assert_eq!(
            MarkdownRenderer::new()
                .render(&markdown, &NoLinkTargets)
                .reading_min,
            1
        );
    }

    #[test]
    fn long_code_span_gets_break_points_after_its_separators() {
        let out = MarkdownRenderer::new()
            .render("see `std::collections::HashMap<K, V>` here", &NoLinkTargets);
        assert!(
            out.html
                .contains("<code>std::<wbr>collections::<wbr>HashMap&lt;<wbr>K, V&gt;</code>"),
            "{}",
            out.html
        );
    }

    #[test]
    fn short_code_span_stays_whole() {
        let out = MarkdownRenderer::new().render("a `Vec<T>` and a `foo_bar`", &NoLinkTargets);
        assert!(
            out.html.contains("<code>Vec&lt;T&gt;</code>"),
            "{}",
            out.html
        );
        assert!(out.html.contains("<code>foo_bar</code>"), "{}", out.html);
    }

    #[test]
    fn aside_directive_renders_character_aside() {
        let md = ":::aside 🦀 \"Ferris' hot tip\"\nwatch your pointers!\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"aside\""));
        assert!(out.html.contains("Ferris' hot tip"));
        assert!(out.html.contains("🦀"));
    }

    #[test]
    fn aside_body_renders_inline_markdown_not_literal_backticks() {
        let md = ":::aside \"Tip\"\nwatch out for `unsafe` blocks\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<code>unsafe</code>"), "{}", out.html);
        assert!(!out.html.contains('`'), "{}", out.html);
    }

    #[test]
    fn timeline_entries_render_inline_markdown_in_title_and_description() {
        let md = ":::timeline\n2024 | **Big** change | see [the post](/writing/x) and `code`\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<strong>Big</strong>"), "{}", out.html);
        assert!(
            out.html
                .contains(r#"<a href="/writing/x"><span class="whole">the post</span></a>"#),
            "{}",
            out.html
        );
        assert!(out.html.contains("<code>code</code>"), "{}", out.html);
    }

    #[test]
    fn callout_directive_renders_callout() {
        let md = ":::callout \"Gotcha\"\nPointers are tricky.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        // No variant keyword → historical warn look.
        assert!(out.html.contains(r#"class="callout callout-warn""#));
        assert!(out.html.contains(">Gotcha<"));
    }

    #[test]
    fn callout_body_renders_inline_markdown_not_literal_backticks() {
        let md = ":::callout warn \"Careful\"\nA `SLEEP()` payload can hang the app.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<code>SLEEP()</code>"), "{}", out.html);
        assert!(!out.html.contains('`'), "{}", out.html);
    }

    #[test]
    fn callout_variant_keyword_sets_family_class() {
        let md = ":::callout info \"Heads up\"\nContext here.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="callout callout-info""#));
        assert!(out.html.contains(">Heads up<"));
        // The keyword must not leak into the visible title.
        assert!(!out.html.contains("info Heads up"));
    }

    #[test]
    fn quote_directive_renders_pullquote_with_attribution() {
        let md =
            ":::quote \"Ada Lovelace\"\nThe *Analytical Engine* weaves algebraic patterns.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<figure class="pullquote">"#));
        assert!(out.html.contains("<em>Analytical Engine</em>"));
        assert!(
            out.html
                .contains(r#"class="pullquote-cite">Ada Lovelace</figcaption>"#)
        );
    }

    #[test]
    fn details_directive_renders_native_disclosure() {
        let md = ":::details \"Show the flag\"\nThe flag is `CTF{...}`.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"<details class="details"><summary>Show the flag</summary>"#)
        );
        assert!(out.html.contains("<code>CTF{...}</code>"));
    }

    #[test]
    fn a_long_identifier_in_a_stack_breaks_at_its_joints() {
        let html = render_stack("tcp_available_congestion_control | registered right now");
        assert!(
            html.contains("tcp_<wbr>available_<wbr>congestion_<wbr>control"),
            "{html}"
        );
    }

    #[test]
    fn stack_directive_renders_crate_role_grid() {
        let md = ":::stack\naxum | HTTP API\ntokio | async runtime\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<div class="stack-grid">"#));
        assert!(out.html.contains(
            r#"<div class="stack-crate">axum</div><div class="stack-role">HTTP API</div>"#
        ));
    }

    #[test]
    fn captioned_diagram_becomes_a_figure_with_its_caption() {
        let md = ":::diagram \"The <CAS> loop\"\n<svg viewBox=\"0 0 10 10\"></svg>\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"<figure class="diagram-wrap" data-figure>"#)
        );
        assert!(
            out.html
                .contains("<figcaption>The &lt;CAS&gt; loop</figcaption>")
        );
    }

    #[test]
    fn diagram_directive_passes_svg_through_theme_adaptive() {
        let md =
            ":::diagram\n<svg viewBox=\"0 0 10 10\">\n\n<rect fill=\"var(--acc)\"/>\n</svg>\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<div class="diagram-wrap">"#));
        // SVG + CSS-var colours pass through unescaped (not a blockquote fallback).
        assert!(out.html.contains(r#"<rect fill="var(--acc)"/>"#));
        assert!(!out.html.contains("<blockquote"));
        // Blank line inside the SVG must be removed so it stays one HTML block.
        assert!(!out.html.contains("\n\n<rect"));
    }

    #[test]
    fn callout_tolerates_legacy_leading_icon() {
        // Old content authored as `:::callout ⚠ "Gotcha"` must not show the icon.
        let md = ":::callout ⚠ \"Gotcha\"\nbody\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(">Gotcha<"));
        assert!(!out.html.contains("⚠"));
    }

    #[test]
    fn a_card_reads_inline_markdown_and_still_escapes_the_rest() {
        let md = ":::cards\n\
             :::card gateway \"Tree\" \"owns `Expr`\"\n\
             - `Box<Expr>` children\n- Vec<Node> arena\n- >99% uptime\n- <script>x</script>\nWalks the `Arena<T>`.\n:::\n\
             :::";
        let html = MarkdownRenderer::new().render(md, &NoLinkTargets).html;
        assert!(
            html.contains(r#"<span class="svc-tag"><code>Box&lt;Expr&gt;</code> children</span>"#)
        );
        assert!(html.contains(r#"<span class="svc-tag">Vec&lt;Node&gt; arena</span>"#));
        assert!(html.contains(r#"<span class="svc-tag">&gt;99% uptime</span>"#));
        assert!(html.contains("owns <code>Expr</code>"));
        assert!(html.contains("<code>Arena&lt;T&gt;</code>"));
        assert!(!html.contains("<script>"));
    }

    #[test]
    fn nested_container_directive_renders_all_children() {
        // The depth-aware preprocessor must capture every nested sub-directive,
        // not stop at the first inner `:::`.
        let md = ":::cards\n\
             :::card gateway \"one\" \"owns: a\"\n- t1\nfirst card body.\n:::\n\
             :::card queue \"two\" \"owns: b\"\n- t2\nsecond card body.\n:::\n\
             :::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("svc-card").count(), 2);
        assert!(out.html.contains("one"));
        assert!(out.html.contains("two"));
        // No stray directive markers leak into the output.
        assert!(!out.html.contains(":::"));
    }

    #[test]
    fn a_matrix_breaks_its_first_column_only_when_it_holds_sentences() {
        let matrix = |first: &str| {
            let md = format!(":::matrix\n| Claim | By |\n|---|---|\n| {first} | b |\n:::");
            MarkdownRenderer::new().render(&md, &NoLinkTargets).html
        };
        assert!(!matrix("FOR UPDATE SKIP LOCKED").contains("long-names"));
        assert!(matrix("We share a secret nobody watching can compute").contains("long-names"));
    }

    #[test]
    fn matrix_directive_renders_markdown_table() {
        let md = ":::matrix\n| From | To |\n|---|---|\n| a | b |\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("comm-matrix-wrap"));
        assert!(out.html.contains("<table>"));
        assert!(out.html.contains("<td>a</td>"));
        // The raw pipe syntax must not leak through as literal text.
        assert!(!out.html.contains("| a | b |"));
    }

    #[test]
    fn timeline_directive_renders_entries() {
        let md = ":::timeline\n2026 genuine.dev — built this site\n2025 NotiQ — Rust platform\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"timeline\""));
        assert!(out.html.contains("genuine.dev"));
        assert!(out.html.contains("NotiQ"));
    }

    #[test]
    fn trace_leaves_a_place_for_the_run_named_by_its_hash_and_escapes_the_caption() {
        let hash = "AB".repeat(32);
        let md = format!(":::trace {hash} \"Why <b>this</b>\"\n:::");
        let out = MarkdownRenderer::new().render(&md, &NoLinkTargets);
        assert!(
            out.html
                .contains(&format!("data-trace=\"{}\"", "ab".repeat(32)))
        );
        assert!(out.html.contains("Why &lt;b&gt;this&lt;/b&gt;"));
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn trace_with_something_that_is_not_a_hash_renders_nothing_and_says_why() {
        let out = MarkdownRenderer::new().render(":::trace latest \"Run\"\n:::", &NoLinkTargets);
        assert!(!out.html.contains("data-trace"));
        assert!(
            out.diagnostics
                .iter()
                .any(|d| d.message.contains("64-character hash"))
        );
    }

    #[test]
    fn icon_cards_render_a_card_per_entry() {
        let md = ":::icon-cards\nchip | Systems programming | Lock-free concurrency.\nnetwork | Distributed systems | Consensus and gossip.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("class=\"icard\"").count(), 2);
        assert!(out.html.contains("Systems programming"));
        assert!(out.html.contains("Lock-free concurrency."));
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn an_unknown_icon_cards_flag_is_reported_instead_of_ignored() {
        let md = ":::icon-cards blue\nclock | Now | Building.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.diagnostics
                .iter()
                .any(|d| d.message.contains("`blue` has no effect"))
        );
        assert!(!out.html.contains("is-accent"));
    }

    #[test]
    fn icon_cards_accent_variant_is_marked_for_the_stylesheet() {
        let md = ":::icon-cards accent\nclock | Currently | Building everything myself.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("icard-stack is-accent"));
    }

    #[test]
    fn icon_cards_keep_the_card_when_the_icon_name_is_wrong() {
        let md = ":::icon-cards\nrocket | Systems programming | Lock-free concurrency.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("Systems programming"), "content survives");
        assert!(
            out.diagnostics.iter().any(|d| d.message.contains("rocket")),
            "the unknown icon is reported: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn timeline_highlights_the_first_entry_when_none_is_marked_current() {
        let md = ":::timeline\n2026 genuine.dev — built this site\n2025 NotiQ — Rust platform\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("tl-item current").count(), 1);
        let current = out.html.find("tl-item current").unwrap();
        let notiq = out.html.find("NotiQ").unwrap();
        assert!(current < notiq, "the newest entry is the highlighted one");
    }

    #[test]
    fn timeline_pipe_form_carries_an_icon_and_an_explicit_current_entry() {
        let md = ":::timeline\n2026 | genuine.dev | Built this site. | home\n2025 | NotiQ | Rust platform. | work | current\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("Built this site."));
        // Only the entry that asked for it is highlighted — not the first.
        assert_eq!(out.html.matches("tl-item current").count(), 1);
        let current = out.html.find("tl-item current").unwrap();
        let genuine = out.html.find("genuine.dev").unwrap();
        assert!(current > genuine, "the marked entry is the highlighted one");
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn timeline_reports_an_unknown_icon_without_dropping_the_entry() {
        let md = ":::timeline\n2026 | genuine.dev | Built this site. | rocket\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("genuine.dev"), "the entry still renders");
        assert!(
            out.diagnostics.iter().any(|d| d.message.contains("rocket")),
            "the unknown icon is reported: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn timeline_pipe_form_needs_a_year_and_a_title() {
        let md = ":::timeline\n2026 |  | no title\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(!out.diagnostics.is_empty(), "a titleless entry is reported");
    }

    #[test]
    fn timeline_entry_without_a_description_renders_title_only_with_no_diagnostic() {
        let md = ":::timeline\n2026 genuine.dev\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("genuine.dev"));
        assert!(
            !out.html.contains("tl-desc"),
            "no description element is emitted"
        );
        assert!(
            out.diagnostics.is_empty(),
            "a description-less entry is valid, not a warning: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn uses_section_renders_gear_rows() {
        let md = ":::uses-section #f0703c Languages\nRust | systems lang | daily\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("id=\"languages\""));
        assert!(out.html.contains("class=\"uses-item\""));
        assert!(out.html.contains("Rust"));
    }

    #[test]
    fn eyebrow_directive_renders_its_argument() {
        let out = MarkdownRenderer::new().render(":::eyebrow Rust · Systems\n:::", &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"<div class="eyebrow">Rust · Systems</div>"#)
        );
    }

    #[test]
    fn now_progress_directive_renders_roadmap_bars() {
        let md = ":::now-progress\nNotiQ | 100 | acc\ngenuine.dev | 70 | blue\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"now-prog-block\""));
        assert!(out.html.contains("roadmap progress"));
        assert!(out.html.contains("width:max(3px, 100%)"));
        assert!(out.html.contains("width:max(3px, 70%)"));
        assert!(out.html.contains("NotiQ"));
    }

    #[test]
    fn now_status_accent_variant_gets_acc_class() {
        let md = ":::now-status\ncurrent project | genuine.dev | this site | acc\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("nsc-val-acc"));
        assert!(out.html.contains("genuine.dev"));
    }

    #[test]
    fn now_reading_directive_wraps_rows_in_spaced_list() {
        let md = ":::now-reading\nvar(--acc) | Database Internals | Alex Petrov | ch. 4\nvar(--vio) | Rust Atomics | Mara Bos | done\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("now-reading-list"));
        assert_eq!(out.html.matches("class=\"now-reading\"").count(), 2);
    }

    #[test]
    fn now_reading_draws_a_share_and_writes_anything_else_as_words() {
        let md = ":::now-reading\nacc | A | X | 60\npurple | B | Y | done, `ch. 4`\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("npi-bar-wrap").count(), 1);
        assert!(out.html.contains(r#"<span class="npi-pct">60%</span>"#));
        assert!(out.html.contains(r#"style="background:var(--vio)""#));
        assert!(out.html.contains("done, <code>ch. 4</code>"));
    }

    #[test]
    fn a_concept_shows_its_word_as_a_tag_unless_the_word_is_a_colour() {
        let card = |head: &str| {
            let md = format!(":::tabs\n:::tab \"One\"\n:::concept {head}\nWords.\n:::\n:::\n:::");
            MarkdownRenderer::new().render(&md, &NoLinkTargets).html
        };
        let coloured = card("dist \"Redo only\"");
        assert!(
            coloured.contains(r#"class="concept-card dist""#),
            "{coloured}"
        );
        assert!(!coloured.contains("concept-domain"), "{coloured}");
        let tagged = card("writers \"Collisions wait\"");
        assert!(
            tagged.contains(r#"<span class="concept-domain">writers</span>"#),
            "{tagged}"
        );
        assert!(!card("\"No word\"").contains("concept-domain"));
    }

    #[test]
    fn a_tab_panel_is_named_with_the_words_of_its_tab() {
        let md = ":::tabs\n:::tab \"`epoll` and [**uring**](https://example.com)\"\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"aria-label="epoll and uring""#));
    }

    #[test]
    fn the_box_of_a_task_is_named() {
        let out = MarkdownRenderer::new().render("- [x] a\n- [ ] b", &NoLinkTargets);
        assert!(
            out.html.contains(r#"disabled="" aria-label="done" /> a"#),
            "{}",
            out.html
        );
        assert!(
            out.html.contains(r#"disabled="" aria-label="to do" /> b"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn diagram_sequence_renders_a_player_on_its_first_step() {
        let md = ":::diagram-sequence\n:::step \"Client connects\"\n<svg><circle/></svg>\n:::\n:::step \"Server responds\"\n<svg><rect/></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<figure class="pl" data-count="2""#));
        assert!(out.html.contains(r#"class="pl-step on" data-index="0""#));
        assert!(
            out.html.contains(
                r#"<div class="pl-line"><b>STEP 2</b><span>Server responds</span></div>"#
            )
        );
        assert!(out.html.contains("<circle/>"));
        assert!(out.html.contains("<rect/>"));
        assert!(
            out.html
                .contains("<b>STEP 1</b><span>Client connects</span>")
        );
        assert!(out.html.contains("step 1 of 2"));
        assert!(out.html.contains(r#"class="pl-back" disabled"#));
        assert!(out.html.contains(r#"class="pl-tick now" data-index="0""#));
        assert_eq!(out.html.matches(r#"aria-label="Step "#).count(), 2);
    }

    /// One unescaped field is enough to swallow the rest of a block (`Pin<P>` opened a paragraph) or to run what was pasted into it.
    #[test]
    fn every_field_of_every_directive_shows_a_tag_as_typed() {
        for (fields, markdown) in [
            (
                2,
                ":::aside 🦀 \"X\"\nbody\n:::\n:::callout info \"X\"\nbody\n:::",
            ),
            (2, ":::quote \"X\"\nbody\n:::\n:::details \"X\"\nbody\n:::"),
            (2, ":::section X\n:::\n:::eyebrow X\n:::"),
            (1, ":::diagram \"X\"\n<svg></svg>\n:::"),
            (
                1,
                ":::diagram-sequence\n:::step \"X\"\n<svg></svg>\n:::\n:::",
            ),
            (2, ":::stack\nX | X\n:::"),
            (4, ":::cards\n:::card blue \"X\" \"X\"\n- X\nX\n:::\n:::"),
            (4, ":::accordion 1 \"X\" \"X\"\n:::decision X\nX\n:::\n:::"),
            (2, ":::grid\n:::gitem X\nX\n:::\n:::"),
            (2, ":::signals\n:::signal X\nX\n:::\n:::"),
            (
                4,
                ":::tabs\n:::tab \"X\"\n:::concept rust \"X\"\nX\n:::\n:::\n:::",
            ),
            (2, ":::icon-cards\nclock | X | X\n:::"),
            (2, ":::timeline\n2026 X — X\n:::"),
            (4, ":::uses-section #f0703c X\nX | X | X\n:::"),
            (3, ":::now-status\nX | X | X\n:::"),
            (2, ":::now-progress\n# X\nX | 50\n:::"),
            (1, ":::now-chips\nX\n:::"),
            (3, ":::now-reading\nred | X | X | X\n:::"),
            (2, ":::meta-pills\nX | X\n:::"),
            (1, ":::matrix\n| X |\n|---|\n| a |\n:::"),
        ] {
            let html = MarkdownRenderer::new()
                .render(&markdown.replace('X', "Pin<P>"), &NoLinkTargets)
                .html;
            assert!(!html.contains("<P>"), "{html}");
            assert_eq!(html.matches("Pin&lt;P&gt;").count(), fields, "{html}");
        }
    }

    #[test]
    fn a_words_field_that_becomes_an_attribute_cannot_leave_it() {
        let md = ":::cards\n:::card a\"onclick=x \"Name\" \"Owns\"\n:::\n:::";
        let html = MarkdownRenderer::new().render(md, &NoLinkTargets).html;
        assert!(!html.contains(r#""onclick"#), "{html}");
    }

    #[test]
    fn a_player_with_a_drawing_for_a_phone_keeps_one_step_per_step() {
        let step = |wide: &str, phone: &str| {
            format!(
                ":::step \"X\"\n<svg viewBox=\"0 0 640 9\"><text id=\"{wide}\" font-size=\"10\">x</text></svg>\n{phone}:::\n"
            )
        };
        let phone = "<svg data-for=\"phone\" viewBox=\"0 0 372 9\"><text id=\"a\" font-size=\"13\">x</text></svg>\n";
        let player = |steps: [String; 2]| {
            let steps = steps.concat();
            let md = format!(":::diagram-sequence\n{steps}:::");
            MarkdownRenderer::new().render(&md, &NoLinkTargets)
        };
        let out = player([step("a", phone), step("b", phone)]);
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        assert_eq!(out.html.matches("class=\"pl-step").count(), 2);
        assert_eq!(out.html.matches("class=\"fig-tall\"").count(), 2);
        assert!(out.html.contains(
            r#"<div class="fig-strip two" style="--wide-w: 640px; --wide-text: 10; --tall-w: 372px; --tall-text: 13">"#
        ));
        // A phone cannot switch layouts between two steps.
        let half = player([step("a", phone), step("b", "")]);
        assert_eq!(half.diagnostics.len(), 1, "{:?}", half.diagnostics);
        assert!(
            half.diagnostics[0]
                .message
                .starts_with("step 2 has no drawing for a phone")
        );
        assert!(!half.html.contains("fig-tall") && half.html.contains(r#"class="fig-strip""#));
    }

    #[test]
    fn a_drawing_for_a_phone_that_is_not_drawn_for_one_is_reported() {
        let md = ":::diagram \"X\"\n<svg viewBox=\"0 0 640 9\"></svg><svg data-for=\"phone\" viewBox=\"0 0 640 9\"></svg>\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.diagnostics.len(), 1, "{:?}", out.diagnostics);
        assert!(out.html.contains("fig-strip two"));
    }

    #[test]
    fn steps_drawn_with_the_same_marker_id_do_not_share_it() {
        let step = r##"<svg viewBox="0 0 640 9"><marker id="a"/><path marker-end="url(#a)"/><text font-size="10">x</text></svg>"##;
        let md = format!(":::diagram-sequence\n:::step\n{step}\n:::\n:::step\n{step}\n:::\n:::");
        let out = MarkdownRenderer::new().render(&md, &NoLinkTargets);
        let ids: Vec<&str> = out
            .html
            .split(r#"<marker id=""#)
            .skip(1)
            .filter_map(|rest| rest.split('"').next())
            .collect();
        assert_eq!(ids.len(), 2);
        assert_ne!(ids[0], ids[1]);
        for id in ids {
            assert!(out.html.contains(&format!("url(#{id})")));
        }
        assert!(
            out.html
                .contains(r#"<div class="fig-strip" style="--fig-w: 640px; --fig-text: 10">"#)
        );
    }

    #[test]
    fn diagram_sequence_with_one_step_disables_next() {
        let md = ":::diagram-sequence\n:::step\n<svg></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="pl-next" disabled"#));
    }

    #[test]
    fn diagram_sequence_escapes_captions() {
        let md = ":::diagram-sequence\n:::step \"heads <up> & tails\"\n<svg></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains("<span>heads &lt;up&gt; &amp; tails</span>"),
            "{}",
            out.html
        );
    }

    fn block_code(source: &RunnableSource) -> &str {
        match source {
            RunnableSource::Block(block) => &block.code,
            RunnableSource::Project(_) => panic!("expected a lone block"),
        }
    }

    const RUNNABLE_PROJECT: &str = concat!(
        ":::codebase \"q\"\n",
        "```rust filename=\"src/main.rs\" run=\"true\"\nmod queue;\nfn main() {}\n```\n",
        "```rust filename=\"src/queue.rs\"\npub struct Queue;\n```\n",
        ":::\n",
    );

    #[test]
    fn a_project_runs_as_one_block_with_one_button_in_its_place() {
        let md = format!(
            "```py run=\"true\"\nprint(1)\n```\n\n{RUNNABLE_PROJECT}\n```sh run=\"true\"\necho 3\n```\n"
        );
        let html = MarkdownRenderer::new().render(&md, &NoLinkTargets).html;
        assert_eq!(html.matches("data-run=").count(), 3, "{html}");
        assert!(
            html.contains(r#"class="k-btn go xs cp-run" data-run="1""#),
            "{html}"
        );
        let sources = runnable_sources(&md);
        assert_eq!(sources.len(), 3);
        let RunnableSource::Project(project) = &sources[1] else {
            panic!("the second runnable is the project")
        };
        assert_eq!(
            (project.language.as_str(), project.entry.as_str()),
            ("rust", "src/main.rs")
        );
        assert_eq!(project.files.len(), 2);
        assert_eq!(block_code(&sources[2]), "echo 3");
    }

    #[test]
    fn a_project_without_exactly_one_entry_is_not_runnable() {
        let none = RUNNABLE_PROJECT.replace(" run=\"true\"", "");
        let two = RUNNABLE_PROJECT.replace(
            "filename=\"src/queue.rs\"",
            "filename=\"src/queue.rs\" run=\"true\"",
        );
        for md in [none, two] {
            assert!(runnable_sources(&md).is_empty(), "{md}");
            assert!(
                !MarkdownRenderer::new()
                    .render(&md, &NoLinkTargets)
                    .html
                    .contains("data-run")
            );
        }
    }
}

#[cfg(test)]
mod diagnostic_tests {
    use super::*;
    use crate::types::NoLinkTargets;

    fn diagnose(markdown: &str) -> Vec<Diagnostic> {
        MarkdownRenderer::new()
            .render(markdown, &NoLinkTargets)
            .diagnostics
    }

    #[test]
    fn a_well_formed_document_reports_nothing() {
        let md = "# Title\n\n:::timeline\n2026 genuine.dev — built this site\n:::\n";
        assert_eq!(diagnose(md), vec![]);
    }

    #[test]
    fn timeline_accepts_a_hyphen_and_still_renders_the_description() {
        // The em dash is near-impossible to type; a hyphen used to leave the whole
        // line as the title and silently drop the description.
        let out = MarkdownRenderer::new().render(
            ":::timeline\n2026 genuine.dev - built this\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(r#"class="tl-title">genuine.dev<"#),
            "{}",
            out.html
        );
        assert!(out.html.contains("built this"), "{}", out.html);
    }

    #[test]
    fn timeline_entry_without_a_separator_is_not_reported_a_description_is_optional() {
        let md = "intro\n\n:::timeline\n2026 genuine.dev built this site\n:::\n";
        let diagnostics = diagnose(md);
        assert!(
            diagnostics.is_empty(),
            "a title with no em-dash description is valid, not a warning: {diagnostics:?}"
        );
    }

    #[test]
    fn timeline_entry_without_a_title_is_reported() {
        let diagnostics = diagnose(":::timeline\n2026\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(diagnostics[0].message.contains("needs a year and a title"));
    }

    #[test]
    fn an_unknown_directive_is_reported_rather_than_silently_becoming_a_blockquote() {
        let diagnostics = diagnose(":::callou\nheads up\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 1);
        assert!(
            diagnostics[0]
                .message
                .contains("unknown directive `:::callou`")
        );
    }

    #[test]
    fn an_unknown_directive_never_prints_its_name() {
        let html = MarkdownRenderer::new()
            .render(
                "before\n\n:::home-divider\n:::\n\n:::callou\nheads up\n:::\n",
                &NoLinkTargets,
            )
            .html;
        assert!(!html.contains("home-divider"));
        assert!(!html.contains("callou"));
        assert!(html.contains("heads up"));
    }

    #[test]
    fn the_retired_home_layout_renders_none_of_its_directive_names() {
        let html = MarkdownRenderer::new()
            .render(
                "Backend engineer.\n\n:::home-divider\n:::\n\n:::featured-articles\n:::\n\n:::featured-projects\n:::\n",
                &NoLinkTargets,
            )
            .html;
        for retired in ["home-divider", "featured-articles", "featured-projects"] {
            assert!(!html.contains(retired), "{retired} leaked into: {html}");
        }
        assert!(html.contains("Backend engineer."));
    }

    #[test]
    fn an_unclosed_directive_is_reported() {
        // Without a closing fence the block eats the rest of the document.
        let diagnostics = diagnose("intro\n\n:::callout\nbody text\n\nmore prose\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 3);
        assert!(diagnostics[0].message.contains("never closed"));
    }

    #[test]
    fn an_unexpected_child_is_reported_instead_of_vanishing() {
        // The old nested collector kept only the child name it was looking for, so a
        // typo deleted the block and its content with no warning at all.
        let diagnostics = diagnose(":::cards\n:::car \"Typo\"\ngone\n:::\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 2);
        assert!(
            diagnostics[0]
                .message
                .contains("not valid inside `:::cards`")
        );
    }

    #[test]
    fn a_nested_child_reports_its_absolute_line() {
        let diagnostics = diagnose("pad\npad\npad\n:::cards\n:::gitem wrong\nx\n:::\n:::\n");
        assert_eq!(diagnostics[0].line, 5, "not relative to the parent block");
    }

    #[test]
    fn a_stray_closing_fence_is_reported() {
        let diagnostics = diagnose("text\n:::\nmore\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(diagnostics[0].message.contains("stray closing"));
    }

    #[test]
    fn containers_still_render_their_valid_children() {
        let out = MarkdownRenderer::new().render(
            ":::cards\n:::card blue \"A\" \"B\"\n- tag\n:::\n:::\n",
            &NoLinkTargets,
        );
        assert!(out.html.contains("service-grid"), "{}", out.html);
        assert!(out.html.contains("A"), "{}", out.html);
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn diagnostics_point_at_the_authors_line_not_the_preprocessed_one() {
        // Code fences are replaced by a block of HTML before directives are parsed, so
        // a naive line number drifts by however many lines the fence collapsed.
        let md = "intro\n\n```rust\nlet a = 1;\nlet b = 2;\nlet c = 3;\n```\n\n:::callou\nx\n:::\n";
        let diagnostics = diagnose(md);
        assert_eq!(diagnostics.len(), 1);
        let authored_line = md.lines().position(|l| l == ":::callou").unwrap() + 1;
        assert_eq!(
            diagnostics[0].line, authored_line,
            "line drifted past the code fence"
        );
    }

    #[test]
    fn uses_section_keeps_a_multi_word_title() {
        // `rsplit_once(' ')` titled this section "bounty" and made the colour
        // "#f0703c Security and bug".
        let out = MarkdownRenderer::new().render(
            ":::uses-section #f0703c Security and bug bounty\nBurp | proxy | daily\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(">Security and bug bounty</h2>"),
            "{}",
            out.html
        );
        assert!(out.html.contains("background:#f0703c"), "{}", out.html);
    }

    #[test]
    fn an_unterminated_quote_is_reported_and_the_block_still_renders() {
        let out = MarkdownRenderer::new().render(
            ":::cards\n:::card blue \"Gateway\nx\n:::\n:::\n",
            &NoLinkTargets,
        );
        assert_eq!(out.diagnostics.len(), 1);
        assert!(out.diagnostics[0].message.contains("unterminated quote"));
        assert!(out.html.contains("Gateway"), "{}", out.html);
    }

    #[test]
    fn a_quoted_title_may_contain_the_variant_keyword() {
        // "info" inside quotes is a title, not a variant — the old prefix split
        // could not tell the difference.
        let out = MarkdownRenderer::new().render(
            ":::callout \"info about caching\"\nbody\n:::\n",
            &NoLinkTargets,
        );
        assert!(out.html.contains("callout-warn"), "{}", out.html);
        assert!(out.html.contains("info about caching"), "{}", out.html);
    }

    #[test]
    fn timeline_escapes_author_html() {
        let out = MarkdownRenderer::new().render(
            ":::timeline\n2026 <script>alert(1)</script> — x\n:::\n",
            &NoLinkTargets,
        );
        assert!(!out.html.contains("<script>"), "{}", out.html);
    }

    #[test]
    fn diagram_sequence_with_no_steps_is_reported() {
        let diagnostics = diagnose(":::diagram-sequence\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(
            diagnostics[0]
                .message
                .contains("needs at least one :::step")
        );
    }

    #[test]
    fn diagram_sequence_rejects_an_unexpected_child() {
        let diagnostics = diagnose(
            ":::diagram-sequence\n:::frame\n<svg></svg>\n:::\n:::step\n<svg></svg>\n:::\n:::\n",
        );
        assert_eq!(diagnostics.len(), 1);
        assert!(
            diagnostics[0]
                .message
                .contains("`:::frame` is not valid inside `:::diagram-sequence`")
        );
    }
}

#[cfg(test)]
mod accordion_open_tests {
    use super::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    #[test]
    fn a_phase_is_closed_by_default() {
        let out =
            MarkdownRenderer::new().render(":::accordion 1 \"T\" \"s\"\n:::\n", &NoLinkTargets);
        assert!(
            out.html.contains(r#"<details class="phase">"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn a_trailing_open_expands_the_phase() {
        let out = MarkdownRenderer::new()
            .render(":::accordion 1 \"T\" \"s\" open\n:::\n", &NoLinkTargets);
        assert!(
            out.html.contains(r#"<details class="phase" open>"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn a_color_word_picks_a_phase_num_variant() {
        let out = MarkdownRenderer::new()
            .render(":::accordion 2 \"T\" \"s\" blue\n:::\n", &NoLinkTargets);
        assert!(
            out.html.contains(r#"<span class="phase-num blue">"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn color_and_open_can_combine_in_either_order() {
        let out = MarkdownRenderer::new().render(
            ":::accordion 3 \"T\" \"s\" purple open\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(r#"<details class="phase" open>"#),
            "{}",
            out.html
        );
        assert!(
            out.html.contains(r#"<span class="phase-num purple">"#),
            "{}",
            out.html
        );
    }
}
