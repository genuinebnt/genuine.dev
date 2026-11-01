//! The editor's document model and its Markdown codec.
//!
//! The admin editor (TipTap/ProseMirror) edits an [`EditorNode`] tree, serialized as
//! ProseMirror JSON. Markdown stays the stored format, so this module converts both ways
//! with the same grammar the renderer uses: the [`directive`] parser for `:::` blocks and
//! comrak for everything else. The editor therefore never parses Markdown itself.
//!
//! Directives are found first and replaced by placeholder HTML comments, then comrak parses
//! the whole document at once. That mirrors the render pipeline (directives become raw HTML
//! before comrak runs), so constructs that span the document, such as footnotes and link
//! reference definitions, resolve exactly as they do on the site.
//!
//! What the model doesn't represent is kept verbatim: an unknown block becomes a
//! [`EditorNode::RawBlock`] holding its source, and structured directives (cards, timelines,
//! diagrams) stay [`EditorNode::Directive`] atoms whose source the editor's forms rewrite.
//! Callouts and asides are prose containers, so they are real nodes with editable children.

use comrak::nodes::{
    Ast, AstNode, ListDelimType, ListType, NodeCode, NodeCodeBlock, NodeFootnoteReference,
    NodeHeading, NodeHtmlBlock, NodeLink, NodeList, NodeTable, NodeTaskItem, NodeValue,
    NodeWikiLink, TableAlignment,
};
use comrak::{Arena, Options, format_commonmark, parse_document};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;

use crate::directive::{self, Args, Block, Node};
use crate::types::Diagnostic;

/// One ProseMirror node. The variant names are the TipTap node names (`camelCase`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EditorNode {
    Doc {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    Paragraph {
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    Heading {
        attrs: HeadingAttrs,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    Blockquote {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    BulletList {
        #[serde(default)]
        attrs: ListAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    OrderedList {
        #[serde(default)]
        attrs: OrderedListAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    ListItem {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    TaskList {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    TaskItem {
        #[serde(default)]
        attrs: TaskItemAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    CodeBlock {
        #[serde(default)]
        attrs: CodeBlockAttrs,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    HorizontalRule,
    Table {
        #[serde(default)]
        attrs: TableAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    TableRow {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    TableHeader {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    TableCell {
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    /// `:::callout variant "Title"` with Markdown inside.
    Callout {
        attrs: CalloutAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    /// `:::aside avatar "Who"` with Markdown inside.
    Aside {
        attrs: AsideAttrs,
        #[serde(default)]
        content: Vec<EditorNode>,
    },
    /// Any other directive, kept as its source; the editor renders it through the WASM build.
    Directive {
        attrs: DirectiveAttrs,
    },
    /// A block the model doesn't represent (raw HTML, footnote definitions, mixed task lists).
    RawBlock {
        attrs: SourceAttrs,
    },
    Text {
        text: String,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        marks: Vec<Mark>,
    },
    HardBreak {
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        marks: Vec<Mark>,
    },
    Image {
        attrs: ImageAttrs,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        marks: Vec<Mark>,
    },
    FootnoteReference {
        attrs: LabelAttrs,
    },
    RawInline {
        attrs: SourceAttrs,
    },
}

/// An inline mark. Names are TipTap's.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Mark {
    Link { attrs: LinkAttrs },
    Wikilink { attrs: WikilinkAttrs },
    Bold,
    Italic,
    Strike,
    Code,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HeadingAttrs {
    pub level: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ListAttrs {
    #[serde(default = "tight_by_default")]
    pub tight: bool,
}

impl Default for ListAttrs {
    fn default() -> Self {
        Self { tight: true }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OrderedListAttrs {
    #[serde(default = "first_item")]
    pub start: usize,
    #[serde(default = "tight_by_default")]
    pub tight: bool,
}

impl Default for OrderedListAttrs {
    fn default() -> Self {
        Self {
            start: 1,
            tight: true,
        }
    }
}

fn tight_by_default() -> bool {
    true
}

fn first_item() -> usize {
    1
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TaskItemAttrs {
    #[serde(default)]
    pub checked: bool,
}

/// `language` is the fence's first word; `meta` is the rest (`filename="…" highlight="3-6"`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct CodeBlockAttrs {
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub meta: Option<String>,
}

/// One entry per column: `"left"`, `"center"`, `"right"` or `null`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TableAttrs {
    #[serde(default)]
    pub alignments: Vec<Option<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CalloutAttrs {
    /// `None` when the source named no tone; the renderer then uses `warn`.
    #[serde(default)]
    pub variant: Option<String>,
    #[serde(default)]
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AsideAttrs {
    #[serde(default)]
    pub avatar: String,
    #[serde(default)]
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DirectiveAttrs {
    pub name: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SourceAttrs {
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ImageAttrs {
    pub src: String,
    #[serde(default)]
    pub alt: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LabelAttrs {
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LinkAttrs {
    pub href: String,
    #[serde(default)]
    pub title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WikilinkAttrs {
    pub target: String,
}

/// The callout tones the renderer knows; any other leading word is part of the title.
pub const CALLOUT_VARIANTS: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];

/// The comrak options both directions use. They match the renderer's, so the editor reads a
/// document exactly as the site renders it.
fn codec_options() -> Options<'static> {
    let mut options = Options::default();
    options.extension.table = true;
    options.extension.strikethrough = true;
    options.extension.tasklist = true;
    options.extension.footnotes = true;
    options.extension.autolink = true;
    options.extension.wikilinks_title_after_pipe = true;
    options.render.r#unsafe = true;
    options
}

const PLACEHOLDER_PREFIX: &str = "<!--genuine-directive-";
const PLACEHOLDER_SUFFIX: &str = "-->";

// ── Markdown → editor ───────────────────────────────────────────────────────

/// Parse stored Markdown into the editor's document.
pub fn parse_markdown(markdown: &str) -> EditorNode {
    EditorNode::Doc {
        content: parse_blocks(markdown),
    }
}

fn parse_blocks(markdown: &str) -> Vec<EditorNode> {
    let lines: Vec<&str> = markdown.lines().collect();
    let (nodes, _) = directive::parse(markdown);
    let blocks: Vec<Block> = nodes
        .into_iter()
        .filter_map(|node| match node {
            Node::Directive(block) => Some(block),
            Node::Text(_) => None,
        })
        .collect();

    let comrak_input = with_placeholders(&lines, &blocks);
    let comrak_lines: Vec<&str> = comrak_input.lines().collect();
    let options = codec_options();
    let arena = Arena::new();
    let root = parse_document(&arena, &comrak_input, &options);

    let reader = Reader {
        source_lines: &lines,
        comrak_lines: &comrak_lines,
        directives: &blocks,
    };
    root.children()
        .flat_map(|node| reader.block(node))
        .collect()
}

/// The document with each top-level directive replaced by `<!--genuine-directive-N-->`,
/// alone between blank lines so comrak reads it as one HTML block.
fn with_placeholders(lines: &[&str], blocks: &[Block]) -> String {
    let mut out = String::with_capacity(lines.iter().map(|l| l.len() + 1).sum());
    let mut next_block = blocks.iter().enumerate().peekable();
    let mut index = 0;
    while index < lines.len() {
        if let Some((n, block)) = next_block.next_if(|(_, b)| b.line == index + 1) {
            out.push('\n');
            out.push_str(PLACEHOLDER_PREFIX);
            out.push_str(&n.to_string());
            out.push_str(PLACEHOLDER_SUFFIX);
            out.push_str("\n\n");
            index = block.end_line;
            continue;
        }
        out.push_str(lines[index]);
        out.push('\n');
        index += 1;
    }
    out
}

struct Reader<'s> {
    source_lines: &'s [&'s str],
    comrak_lines: &'s [&'s str],
    directives: &'s [Block],
}

impl Reader<'_> {
    fn block<'a>(&self, node: &'a AstNode<'a>) -> Option<EditorNode> {
        let value = node.data.borrow().value.clone();
        let converted = match value {
            NodeValue::Paragraph => EditorNode::Paragraph {
                content: inlines(node),
            },
            NodeValue::Heading(heading) => EditorNode::Heading {
                attrs: HeadingAttrs {
                    level: heading.level,
                },
                content: inlines(node),
            },
            NodeValue::BlockQuote => EditorNode::Blockquote {
                content: self.children(node),
            },
            NodeValue::List(list) => return Some(self.list(node, &list)),
            NodeValue::CodeBlock(code) => code_block(&code.info, &code.literal),
            NodeValue::ThematicBreak => EditorNode::HorizontalRule,
            NodeValue::Table(table) => self.table(node, &table),
            NodeValue::HtmlBlock(html) => match placeholder_index(&html.literal) {
                Some(index) => self.directive(&self.directives[index]),
                None => EditorNode::RawBlock {
                    attrs: SourceAttrs {
                        source: html.literal.trim_end_matches('\n').to_owned(),
                    },
                },
            },
            _ => self.raw(node),
        };
        Some(converted)
    }

    fn children<'a>(&self, node: &'a AstNode<'a>) -> Vec<EditorNode> {
        let blocks: Vec<EditorNode> = node.children().filter_map(|c| self.block(c)).collect();
        // ProseMirror needs at least one block in a container.
        if blocks.is_empty() {
            vec![EditorNode::Paragraph { content: vec![] }]
        } else {
            blocks
        }
    }

    fn list<'a>(&self, node: &'a AstNode<'a>, list: &NodeList) -> EditorNode {
        let tasks = node
            .children()
            .filter(|item| matches!(item.data.borrow().value, NodeValue::TaskItem(_)))
            .count();
        let items = node.children().count();
        if tasks == items && items > 0 {
            return EditorNode::TaskList {
                content: node
                    .children()
                    .map(|item| {
                        let checked = matches!(
                            &item.data.borrow().value,
                            NodeValue::TaskItem(task) if task.symbol.is_some()
                        );
                        EditorNode::TaskItem {
                            attrs: TaskItemAttrs { checked },
                            content: self.children(item),
                        }
                    })
                    .collect(),
            };
        }
        // A list mixing tasks and plain items has no ProseMirror shape; keep it as written.
        if tasks > 0 {
            return self.raw(node);
        }
        let content = node
            .children()
            .map(|item| EditorNode::ListItem {
                content: self.children(item),
            })
            .collect();
        match list.list_type {
            ListType::Bullet => EditorNode::BulletList {
                attrs: ListAttrs { tight: list.tight },
                content,
            },
            ListType::Ordered => EditorNode::OrderedList {
                attrs: OrderedListAttrs {
                    start: list.start,
                    tight: list.tight,
                },
                content,
            },
        }
    }

    fn table<'a>(&self, node: &'a AstNode<'a>, table: &NodeTable) -> EditorNode {
        let alignments = table
            .alignments
            .iter()
            .map(|alignment| match alignment {
                TableAlignment::Left => Some("left".to_owned()),
                TableAlignment::Center => Some("center".to_owned()),
                TableAlignment::Right => Some("right".to_owned()),
                TableAlignment::None => None,
            })
            .collect();
        let rows = node
            .children()
            .map(|row| {
                let header = matches!(row.data.borrow().value, NodeValue::TableRow(true));
                let cells = row
                    .children()
                    .map(|cell| {
                        let content = vec![EditorNode::Paragraph {
                            content: inlines(cell),
                        }];
                        if header {
                            EditorNode::TableHeader { content }
                        } else {
                            EditorNode::TableCell { content }
                        }
                    })
                    .collect();
                EditorNode::TableRow { content: cells }
            })
            .collect();
        EditorNode::Table {
            attrs: TableAttrs { alignments },
            content: rows,
        }
    }

    fn directive(&self, block: &Block) -> EditorNode {
        let source = self.source_lines[block.line - 1..block.end_line].join("\n");
        let closed =
            block.end_line > block.line && self.source_lines[block.end_line - 1].trim() == ":::";
        let inner = || {
            let end = if closed {
                block.end_line - 1
            } else {
                block.end_line
            };
            parse_blocks(&self.source_lines[block.line..end].join("\n"))
        };
        let mut ignored: Vec<Diagnostic> = Vec::new();
        match block.name.as_str() {
            "callout" if closed => {
                let args = Args::parse(&block.arg, block.line, &mut ignored);
                let variant = args
                    .word(0)
                    .filter(|word| CALLOUT_VARIANTS.contains(word))
                    .map(str::to_owned);
                let skip = usize::from(variant.is_some());
                let title = (0..args.len())
                    .find_map(|i| args.quoted(i))
                    .map_or_else(|| args.rest(skip), str::to_owned);
                EditorNode::Callout {
                    attrs: CalloutAttrs { variant, title },
                    content: non_empty(inner()),
                }
            }
            "aside" if closed => {
                let args = Args::parse(&block.arg, block.line, &mut ignored);
                let title = match args.quoted(1) {
                    Some(quoted) => quoted.to_owned(),
                    None if args.len() > 1 => args.rest(1),
                    None => String::new(),
                };
                EditorNode::Aside {
                    attrs: AsideAttrs {
                        avatar: args.word(0).unwrap_or_default().to_owned(),
                        title,
                    },
                    content: non_empty(inner()),
                }
            }
            _ => EditorNode::Directive {
                attrs: DirectiveAttrs {
                    name: block.name.clone(),
                    source,
                },
            },
        }
    }

    /// The node's own source lines, verbatim. Lines after the first lose the indentation
    /// the node starts at, which the writer adds back when the node sits inside a list.
    fn raw<'a>(&self, node: &'a AstNode<'a>) -> EditorNode {
        let position = node.data.borrow().sourcepos;
        let (start, end) = (position.start.line.max(1), position.end.line.max(1));
        let indent = position.start.column.saturating_sub(1);
        let source = self.comrak_lines[start - 1..end.min(self.comrak_lines.len())]
            .iter()
            .enumerate()
            .map(|(i, line)| {
                let cut = if i == 0 {
                    indent
                } else {
                    leading_spaces(line).min(indent)
                };
                line.get(cut..).unwrap_or_default()
            })
            .collect::<Vec<_>>()
            .join("\n");
        EditorNode::RawBlock {
            attrs: SourceAttrs { source },
        }
    }
}

fn leading_spaces(line: &str) -> usize {
    line.len() - line.trim_start_matches(' ').len()
}

fn non_empty(blocks: Vec<EditorNode>) -> Vec<EditorNode> {
    if blocks.is_empty() {
        vec![EditorNode::Paragraph { content: vec![] }]
    } else {
        blocks
    }
}

fn placeholder_index(literal: &str) -> Option<usize> {
    literal
        .trim()
        .strip_prefix(PLACEHOLDER_PREFIX)?
        .strip_suffix(PLACEHOLDER_SUFFIX)?
        .parse()
        .ok()
}

fn code_block(info: &str, literal: &str) -> EditorNode {
    let info = info.trim();
    let (language, meta) = match info.split_once(char::is_whitespace) {
        Some((language, meta)) => (language, meta.trim()),
        None => (info, ""),
    };
    let text = literal.strip_suffix('\n').unwrap_or(literal);
    EditorNode::CodeBlock {
        attrs: CodeBlockAttrs {
            language: (!language.is_empty()).then(|| language.to_owned()),
            meta: (!meta.is_empty()).then(|| meta.to_owned()),
        },
        content: if text.is_empty() {
            vec![]
        } else {
            vec![EditorNode::Text {
                text: text.to_owned(),
                marks: vec![],
            }]
        },
    }
}

fn inlines<'a>(node: &'a AstNode<'a>) -> Vec<EditorNode> {
    let mut out = Vec::new();
    let mut marks = Vec::new();
    for child in node.children() {
        inline(child, &mut marks, &mut out);
    }
    out
}

fn inline<'a>(node: &'a AstNode<'a>, marks: &mut Vec<Mark>, out: &mut Vec<EditorNode>) {
    let value = node.data.borrow().value.clone();
    let wrap = |mark: Mark, marks: &mut Vec<Mark>, out: &mut Vec<EditorNode>| {
        marks.push(mark);
        for child in node.children() {
            inline(child, marks, out);
        }
        marks.pop();
    };
    match value {
        NodeValue::Text(text) => push_text(out, &text, marks),
        NodeValue::SoftBreak => push_text(out, " ", marks),
        NodeValue::LineBreak => out.push(EditorNode::HardBreak {
            marks: marks.clone(),
        }),
        NodeValue::Code(code) => {
            marks.push(Mark::Code);
            push_text(out, &code.literal, marks);
            marks.pop();
        }
        NodeValue::Emph => wrap(Mark::Italic, marks, out),
        NodeValue::Strong => wrap(Mark::Bold, marks, out),
        NodeValue::Strikethrough => wrap(Mark::Strike, marks, out),
        NodeValue::Link(link) => wrap(
            Mark::Link {
                attrs: LinkAttrs {
                    href: link.url.clone(),
                    title: (!link.title.is_empty()).then(|| link.title.clone()),
                },
            },
            marks,
            out,
        ),
        NodeValue::WikiLink(link) => wrap(
            Mark::Wikilink {
                attrs: WikilinkAttrs {
                    target: link.url.clone(),
                },
            },
            marks,
            out,
        ),
        NodeValue::Image(link) => out.push(EditorNode::Image {
            attrs: ImageAttrs {
                src: link.url.clone(),
                alt: Some(plain_text(node)).filter(|alt| !alt.is_empty()),
                title: (!link.title.is_empty()).then(|| link.title.clone()),
            },
            marks: marks.clone(),
        }),
        NodeValue::FootnoteReference(reference) => out.push(EditorNode::FootnoteReference {
            attrs: LabelAttrs {
                label: reference.name.clone(),
            },
        }),
        NodeValue::HtmlInline(html) => out.push(EditorNode::RawInline {
            attrs: SourceAttrs { source: html },
        }),
        _ => {
            for child in node.children() {
                inline(child, marks, out);
            }
        }
    }
}

/// Append text, merging it into the previous text node when the marks match.
fn push_text(out: &mut Vec<EditorNode>, text: &str, marks: &[Mark]) {
    if text.is_empty() {
        return;
    }
    if let Some(EditorNode::Text {
        text: previous,
        marks: previous_marks,
    }) = out.last_mut()
        && previous_marks.as_slice() == marks
    {
        previous.push_str(text);
        return;
    }
    out.push(EditorNode::Text {
        text: text.to_owned(),
        marks: marks.to_vec(),
    });
}

fn plain_text<'a>(node: &'a AstNode<'a>) -> String {
    let mut text = String::new();
    for descendant in node.descendants() {
        match &descendant.data.borrow().value {
            NodeValue::Text(t) => text.push_str(t),
            NodeValue::Code(code) => text.push_str(&code.literal),
            NodeValue::SoftBreak | NodeValue::LineBreak => text.push(' '),
            _ => {}
        }
    }
    text
}

// ── editor → Markdown ───────────────────────────────────────────────────────

/// Write the editor's document back as Markdown.
pub fn to_markdown(doc: &EditorNode) -> String {
    let blocks = match doc {
        EditorNode::Doc { content } => content.as_slice(),
        other => std::slice::from_ref(other),
    };
    write_blocks(blocks)
}

fn write_blocks(blocks: &[EditorNode]) -> String {
    let arena = Arena::new();
    let root = new_node(&arena, NodeValue::Document);
    for block in blocks {
        append_block(&arena, root, block);
    }
    let mut out = String::new();
    format_commonmark(root, &codec_options(), &mut out)
        .expect("formatting into a String cannot fail");
    let trimmed = out.trim_end_matches('\n').len();
    out.truncate(trimmed);
    out.push('\n');
    out
}

fn new_node<'a>(arena: &'a Arena<'a>, value: NodeValue) -> &'a AstNode<'a> {
    arena.alloc(AstNode::new(RefCell::new(Ast::new(value, (1, 1).into()))))
}

fn append<'a>(arena: &'a Arena<'a>, parent: &'a AstNode<'a>, value: NodeValue) -> &'a AstNode<'a> {
    let node = new_node(arena, value);
    parent.append(node);
    node
}

fn append_block<'a>(arena: &'a Arena<'a>, parent: &'a AstNode<'a>, block: &EditorNode) {
    match block {
        EditorNode::Doc { content } => {
            for child in content {
                append_block(arena, parent, child);
            }
        }
        EditorNode::Paragraph { content } => {
            let paragraph = append(arena, parent, NodeValue::Paragraph);
            append_inlines(arena, paragraph, content, &[]);
        }
        EditorNode::Heading { attrs, content } => {
            let heading = append(
                arena,
                parent,
                NodeValue::Heading(NodeHeading {
                    level: attrs.level.clamp(1, 6),
                    setext: false,
                    closed: false,
                }),
            );
            append_inlines(arena, heading, content, &[]);
        }
        EditorNode::Blockquote { content } => {
            let quote = append(arena, parent, NodeValue::BlockQuote);
            for child in content {
                append_block(arena, quote, child);
            }
        }
        EditorNode::BulletList { attrs, content } => append_list(
            arena,
            parent,
            list(ListType::Bullet, 1, attrs.tight),
            content,
        ),
        EditorNode::OrderedList { attrs, content } => append_list(
            arena,
            parent,
            list(ListType::Ordered, attrs.start, attrs.tight),
            content,
        ),
        EditorNode::TaskList { content } => {
            let mut task_list = list(ListType::Bullet, 1, true);
            task_list.is_task_list = true;
            append_list(arena, parent, task_list, content)
        }
        EditorNode::ListItem { content } | EditorNode::TaskItem { content, .. } => {
            for child in content {
                append_block(arena, parent, child);
            }
        }
        EditorNode::CodeBlock { attrs, content } => {
            let info = [attrs.language.as_deref(), attrs.meta.as_deref()]
                .into_iter()
                .flatten()
                .filter(|part| !part.is_empty())
                .collect::<Vec<_>>()
                .join(" ");
            let mut literal = plain_inline_text(content);
            literal.push('\n');
            append(
                arena,
                parent,
                NodeValue::CodeBlock(Box::new(NodeCodeBlock {
                    fenced: true,
                    fence_char: b'`',
                    fence_length: 3,
                    fence_offset: 0,
                    info,
                    literal,
                    closed: true,
                })),
            );
        }
        EditorNode::HorizontalRule => {
            append(arena, parent, NodeValue::ThematicBreak);
        }
        EditorNode::Table { attrs, content } => append_table(arena, parent, attrs, content),
        EditorNode::Callout { attrs, content } => {
            let mut opener = String::from(":::callout");
            if let Some(variant) = attrs.variant.as_deref().filter(|v| !v.is_empty()) {
                opener.push(' ');
                opener.push_str(variant);
            }
            push_quoted(&mut opener, &attrs.title);
            append_literal(arena, parent, &container(&opener, content));
        }
        EditorNode::Aside { attrs, content } => {
            let mut opener = String::from(":::aside");
            if !attrs.avatar.is_empty() {
                opener.push(' ');
                opener.push_str(&attrs.avatar);
            }
            push_quoted(&mut opener, &attrs.title);
            append_literal(arena, parent, &container(&opener, content));
        }
        EditorNode::Directive {
            attrs: DirectiveAttrs { source, .. },
        }
        | EditorNode::RawBlock {
            attrs: SourceAttrs { source },
        } => append_literal(arena, parent, source),
        // Inline nodes at block level would be a malformed document; wrap them so nothing is lost.
        inline_node => {
            let paragraph = append(arena, parent, NodeValue::Paragraph);
            append_inlines(arena, paragraph, std::slice::from_ref(inline_node), &[]);
        }
    }
}

fn list(list_type: ListType, start: usize, tight: bool) -> NodeList {
    NodeList {
        list_type,
        marker_offset: 0,
        padding: 2,
        start,
        delimiter: ListDelimType::Period,
        bullet_char: b'-',
        tight,
        is_task_list: false,
    }
}

fn append_list<'a>(
    arena: &'a Arena<'a>,
    parent: &'a AstNode<'a>,
    list: NodeList,
    items: &[EditorNode],
) {
    let list_node = append(arena, parent, NodeValue::List(list));
    for item in items {
        let value = match item {
            EditorNode::TaskItem { attrs, .. } => NodeValue::TaskItem(NodeTaskItem {
                symbol: attrs.checked.then_some('x'),
                symbol_sourcepos: ((1, 1).into(), (1, 1).into()).into(),
            }),
            _ => NodeValue::Item(list),
        };
        let item_node = append(arena, list_node, value);
        append_block(arena, item_node, item);
    }
}

fn append_table<'a>(
    arena: &'a Arena<'a>,
    parent: &'a AstNode<'a>,
    attrs: &TableAttrs,
    rows: &[EditorNode],
) {
    let width = rows
        .iter()
        .map(|row| match row {
            EditorNode::TableRow { content } => content.len(),
            _ => 0,
        })
        .max()
        .unwrap_or(0);
    let alignments = (0..width)
        .map(
            |column| match attrs.alignments.get(column).cloned().flatten().as_deref() {
                Some("left") => TableAlignment::Left,
                Some("center") => TableAlignment::Center,
                Some("right") => TableAlignment::Right,
                _ => TableAlignment::None,
            },
        )
        .collect();
    let table = append(
        arena,
        parent,
        NodeValue::Table(Box::new(NodeTable {
            alignments,
            num_columns: width,
            num_rows: rows.len(),
            num_nonempty_cells: 0,
        })),
    );
    for (index, row) in rows.iter().enumerate() {
        let EditorNode::TableRow { content: cells } = row else {
            continue;
        };
        // GFM tables always have a header row: the first row is it, whatever the editor called it.
        let row_node = append(arena, table, NodeValue::TableRow(index == 0));
        for column in 0..width {
            let cell_node = append(arena, row_node, NodeValue::TableCell);
            if let Some(EditorNode::TableCell { content } | EditorNode::TableHeader { content }) =
                cells.get(column)
            {
                append_inlines(arena, cell_node, &cell_inlines(content), &[]);
            }
        }
    }
}

/// A GFM cell holds one line of inline content; several paragraphs join with a space.
fn cell_inlines(blocks: &[EditorNode]) -> Vec<EditorNode> {
    let mut out = Vec::new();
    for (index, block) in blocks.iter().enumerate() {
        if index > 0 {
            out.push(EditorNode::Text {
                text: " ".to_owned(),
                marks: vec![],
            });
        }
        if let EditorNode::Paragraph { content } | EditorNode::Heading { content, .. } = block {
            out.extend(content.iter().cloned());
        }
    }
    out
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
    format!(
        "{opener}\n{}:::",
        if body.trim().is_empty() { "" } else { &body }
    )
}

/// A block written out exactly as given: directives and raw blocks travel as an HTML block,
/// which the CommonMark writer emits verbatim.
fn append_literal<'a>(arena: &'a Arena<'a>, parent: &'a AstNode<'a>, source: &str) {
    let mut literal = source.trim_end_matches('\n').to_owned();
    literal.push('\n');
    append(
        arena,
        parent,
        NodeValue::HtmlBlock(NodeHtmlBlock {
            block_type: 0,
            literal,
        }),
    );
}

fn plain_inline_text(content: &[EditorNode]) -> String {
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

/// The order marks nest in, outermost first. Links wrap emphasis, and code is always a leaf.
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

/// Write inline nodes, opening each mark once for the whole run of nodes that carries it:
/// `**a *b* c**`, never `**a*****b*****c**`.
fn append_inlines<'a>(
    arena: &'a Arena<'a>,
    parent: &'a AstNode<'a>,
    nodes: &[EditorNode],
    open: &[Mark],
) {
    let mut index = 0;
    while index < nodes.len() {
        let next_mark = marks_of(&nodes[index])
            .iter()
            .filter(|mark| **mark != Mark::Code && !open.contains(mark))
            .min_by_key(|mark| mark_rank(mark))
            .cloned();
        let Some(mark) = next_mark else {
            append_leaf(arena, parent, &nodes[index]);
            index += 1;
            continue;
        };
        let run_end = index
            + nodes[index..]
                .iter()
                .take_while(|node| marks_of(node).contains(&mark))
                .count();
        let wrapper = append(arena, parent, mark_value(&mark));
        let mut inner_open = open.to_vec();
        inner_open.push(mark.clone());
        // A wikilink whose label is its target is written `[[target]]`, as authors write it.
        if let Mark::Wikilink { attrs } = &mark
            && plain_inline_text(&nodes[index..run_end]) == attrs.target
        {
            wrapper.data.borrow_mut().value =
                NodeValue::HtmlInline(format!("[[{}]]", attrs.target));
        } else {
            append_inlines(arena, wrapper, &nodes[index..run_end], &inner_open);
        }
        index = run_end;
    }
}

fn mark_value(mark: &Mark) -> NodeValue {
    match mark {
        Mark::Link { attrs } => NodeValue::Link(Box::new(NodeLink {
            url: attrs.href.clone(),
            title: attrs.title.clone().unwrap_or_default(),
        })),
        Mark::Wikilink { attrs } => NodeValue::WikiLink(NodeWikiLink {
            url: attrs.target.clone(),
            embed: false,
        }),
        Mark::Bold => NodeValue::Strong,
        Mark::Italic => NodeValue::Emph,
        Mark::Strike => NodeValue::Strikethrough,
        Mark::Code => unreachable!("code is written as a leaf"),
    }
}

fn append_leaf<'a>(arena: &'a Arena<'a>, parent: &'a AstNode<'a>, node: &EditorNode) {
    match node {
        EditorNode::Text { text, marks } if marks.contains(&Mark::Code) => {
            append(
                arena,
                parent,
                NodeValue::Code(NodeCode {
                    num_backticks: 1,
                    literal: text.clone(),
                }),
            );
        }
        EditorNode::Text { text, .. } => {
            append(arena, parent, NodeValue::Text(text.clone().into()));
        }
        EditorNode::HardBreak { .. } => {
            append(arena, parent, NodeValue::LineBreak);
        }
        EditorNode::Image { attrs, .. } => {
            let image = append(
                arena,
                parent,
                NodeValue::Image(Box::new(NodeLink {
                    url: attrs.src.clone(),
                    title: attrs.title.clone().unwrap_or_default(),
                })),
            );
            if let Some(alt) = attrs.alt.as_deref().filter(|alt| !alt.is_empty()) {
                append(arena, image, NodeValue::Text(alt.to_owned().into()));
            }
        }
        EditorNode::FootnoteReference { attrs } => {
            append(
                arena,
                parent,
                NodeValue::FootnoteReference(Box::new(NodeFootnoteReference {
                    name: attrs.label.clone(),
                    texts: vec![],
                    ref_num: 0,
                    ix: 0,
                })),
            );
        }
        EditorNode::RawInline { attrs } => {
            append(arena, parent, NodeValue::HtmlInline(attrs.source.clone()));
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn round_trip(markdown: &str) -> String {
        to_markdown(&parse_markdown(markdown))
    }

    fn blocks(markdown: &str) -> Vec<EditorNode> {
        match parse_markdown(markdown) {
            EditorNode::Doc { content } => content,
            _ => unreachable!(),
        }
    }

    #[test]
    fn prose_round_trips_unchanged() {
        let markdown = "# Title\n\nSome **bold**, *italic*, ~~gone~~ and `code`.\n\n- one\n- two\n\nThen:\n\n1. first\n2. second\n\n> quoted\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn nested_marks_open_once_per_run() {
        let markdown = "**bold *both* bold**\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn links_and_wikilinks_round_trip() {
        let markdown = "See [the docs](https://example.com \"Docs\"), [[ownership]] and [[borrowing|how borrows work]].\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn code_fences_keep_language_and_meta() {
        let markdown = "```rust filename=\"src/queue.rs\" highlight=\"3-6\"\nfn main() {}\n```\n";
        let parsed = blocks(markdown);
        assert_eq!(
            parsed[0],
            EditorNode::CodeBlock {
                attrs: CodeBlockAttrs {
                    language: Some("rust".into()),
                    meta: Some("filename=\"src/queue.rs\" highlight=\"3-6\"".into()),
                },
                content: vec![EditorNode::Text {
                    text: "fn main() {}".into(),
                    marks: vec![]
                }],
            }
        );
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn a_directive_inside_a_code_fence_stays_code() {
        let markdown = "```md\n:::callout info \"Not a callout\"\nbody\n:::\n```\n";
        assert!(matches!(blocks(markdown)[0], EditorNode::CodeBlock { .. }));
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn structured_directives_keep_their_source_verbatim() {
        let markdown = "Intro.\n\n:::timeline\n1996 — Michael and Scott publish the queue\n2004 — Hazard pointers\n:::\n\nAfter.\n";
        let parsed = blocks(markdown);
        assert_eq!(
            parsed[1],
            EditorNode::Directive {
                attrs: DirectiveAttrs {
                    name: "timeline".into(),
                    source: ":::timeline\n1996 — Michael and Scott publish the queue\n2004 — Hazard pointers\n:::".into(),
                }
            }
        );
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn nested_directives_stay_one_block() {
        let markdown = ":::cards\n:::card blue \"Gateway\"\nOwns auth\n:::\n:::\n";
        assert_eq!(blocks(markdown).len(), 1);
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn callouts_become_editable_containers() {
        let markdown =
            ":::callout warn \"Before you start\"\nEverything here uses `unsafe`.\n:::\n";
        let parsed = blocks(markdown);
        let EditorNode::Callout { attrs, content } = &parsed[0] else {
            panic!("{parsed:?}");
        };
        assert_eq!(attrs.variant.as_deref(), Some("warn"));
        assert_eq!(attrs.title, "Before you start");
        assert!(matches!(content[0], EditorNode::Paragraph { .. }));
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn a_callout_without_a_tone_keeps_none() {
        let markdown = ":::callout \"Gotcha\"\nText.\n:::\n";
        let EditorNode::Callout { attrs, .. } = &blocks(markdown)[0] else {
            panic!();
        };
        assert_eq!(attrs.variant, None);
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn asides_round_trip() {
        let markdown = ":::aside 🦀 \"Ferris says\"\nUse `Arc` here.\n:::\n";
        let EditorNode::Aside { attrs, .. } = &blocks(markdown)[0] else {
            panic!();
        };
        assert_eq!(attrs.avatar, "🦀");
        assert_eq!(attrs.title, "Ferris says");
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn an_unclosed_callout_is_kept_as_written() {
        let markdown = ":::callout info \"Open\"\nnever closed\n";
        assert!(matches!(blocks(markdown)[0], EditorNode::Directive { .. }));
    }

    #[test]
    fn footnotes_resolve_across_directives() {
        let markdown =
            "A claim.[^1]\n\n:::callout info \"Note\"\nInside.\n:::\n\n[^1]: The source.\n";
        let parsed = blocks(markdown);
        let EditorNode::Paragraph { content } = &parsed[0] else {
            panic!();
        };
        assert!(
            content
                .iter()
                .any(|n| matches!(n, EditorNode::FootnoteReference { .. }))
        );
        assert!(
            matches!(&parsed[2], EditorNode::RawBlock { attrs } if attrs.source == "[^1]: The source.")
        );
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn tables_keep_alignment() {
        let markdown = "| Scheme | Stops ABA |\n| :----- | --------: |\n| Tagged | yes |\n";
        let parsed = blocks(markdown);
        let EditorNode::Table { attrs, .. } = &parsed[0] else {
            panic!();
        };
        assert_eq!(
            attrs.alignments,
            vec![Some("left".into()), Some("right".into())]
        );
        let again = round_trip(&round_trip(markdown));
        assert_eq!(blocks(&again), parsed);
    }

    #[test]
    fn task_lists_round_trip() {
        let markdown = "- [x] done\n- [ ] todo\n";
        assert!(matches!(blocks(markdown)[0], EditorNode::TaskList { .. }));
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn images_carry_alt_text() {
        let parsed = blocks("![A timeline](/media/aba.png)\n");
        let EditorNode::Paragraph { content } = &parsed[0] else {
            panic!();
        };
        assert!(
            matches!(&content[0], EditorNode::Image { attrs, .. } if attrs.alt.as_deref() == Some("A timeline"))
        );
    }

    #[test]
    fn raw_html_is_kept_verbatim() {
        let markdown = "<details>\n<summary>More</summary>\n</details>\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn json_matches_the_tiptap_shape() {
        let json = serde_json::to_string(&parse_markdown("## Hi **there**\n")).unwrap();
        assert_eq!(
            json,
            r#"{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Hi "},{"type":"text","text":"there","marks":[{"type":"bold"}]}]}]}"#
        );
    }

    #[test]
    fn reads_tiptap_json_with_attributes_it_does_not_model() {
        let json = r#"{"type":"doc","content":[{"type":"paragraph","attrs":{"textAlign":null},"content":[{"type":"text","text":"x","marks":[{"type":"link","attrs":{"href":"/a","target":"_blank","rel":null,"class":null}}]}]}]}"#;
        let doc: EditorNode = serde_json::from_str(json).unwrap();
        assert_eq!(to_markdown(&doc), "[x](/a)\n");
    }

    #[test]
    fn an_empty_document_writes_one_newline() {
        assert_eq!(to_markdown(&parse_markdown("")), "\n");
    }
}
