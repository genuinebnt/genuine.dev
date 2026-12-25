//! Markdown → the editor document.

use std::collections::HashSet;

use comrak::nodes::{AstNode, ListType, NodeList, NodeTable, NodeValue, TableAlignment};
use comrak::{Arena, Options};

use super::*;
use crate::catalogue::{self, EditorForm};
use crate::directive::{self, Args, Block, Node};
use crate::formula;
use crate::html::fence_attr;
use crate::types::Diagnostic;

/// The comrak options the reader uses. They match the renderer's, so the editor reads a
/// document exactly as the site renders it.
pub(crate) fn codec_options() -> Options<'static> {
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
            Node::Text(_) | Node::Code(_) => None,
        })
        .collect();

    let comrak_input = with_placeholders(&lines, &blocks);
    let comrak_lines: Vec<&str> = comrak_input.lines().collect();
    let mut options = codec_options();
    options.parse.leave_link_reference_definitions = true;
    let arena = Arena::new();
    let root = formula::parse(&arena, &comrak_input, &options);

    let reader = Reader {
        source_lines: &lines,
        comrak_lines: &comrak_lines,
        directives: &blocks,
        spelled_out: spelled_out_labels(root),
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
    /// The labels of [`spelled_out_labels`].
    spelled_out: HashSet<String>,
}

/// The labels of link definitions (`[label]: address`) the document no longer needs: every link that names one becomes a link
/// with the address in it. A definition stays when a part kept as written names it, or when nothing names it yet.
fn spelled_out_labels<'a>(root: &'a AstNode<'a>) -> HashSet<String> {
    let mut spelled_out = HashSet::new();
    let mut named_as_written = HashSet::new();
    for node in root.descendants() {
        let label = match &node.data().value {
            NodeValue::Link(link) | NodeValue::Image(link) => link.reference.clone(),
            _ => None,
        };
        let Some(label) = label else { continue };
        if node.ancestors().any(is_kept_as_written) {
            named_as_written.insert(label);
        } else {
            spelled_out.insert(label);
        }
    }
    spelled_out.retain(|label| !named_as_written.contains(label));
    spelled_out
}

/// Whether a block that can hold links stays the author's own source in the editor.
fn is_kept_as_written<'a>(node: &'a AstNode<'a>) -> bool {
    match &node.data().value {
        NodeValue::FootnoteDefinition(_) => true,
        NodeValue::List(_) => mixes_tasks(node),
        _ => false,
    }
}

/// A list of tasks and plain items has no ProseMirror shape.
fn mixes_tasks<'a>(list: &'a AstNode<'a>) -> bool {
    let is_task = |item: &'a AstNode<'a>| matches!(item.data().value, NodeValue::TaskItem(_));
    list.children().any(is_task) && !list.children().all(is_task)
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
            NodeValue::ThematicBreak(_) => EditorNode::HorizontalRule,
            NodeValue::Table(table) => self.table(node, &table),
            NodeValue::HtmlBlock(html) => match placeholder_index(&html.literal) {
                Some(index) => self.directive(&self.directives[index]),
                None => EditorNode::RawBlock {
                    attrs: SourceAttrs {
                        source: html.literal.trim_end_matches('\n').to_owned(),
                    },
                },
            },
            NodeValue::LinkReferenceDefinition(definition)
                if self.spelled_out.contains(&definition.normalized_label) =>
            {
                return None;
            }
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
        if mixes_tasks(node) {
            return self.raw(node);
        }
        if node
            .first_child()
            .is_some_and(|item| matches!(item.data().value, NodeValue::TaskItem(_)))
        {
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
                let header =
                    matches!(&row.data.borrow().value, NodeValue::TableRow(row) if row.header);
                let cells = row
                    .children()
                    .map(|cell| {
                        let content = vec![EditorNode::Paragraph {
                            content: cell_inlines(cell),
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
        let spec = catalogue::find(&block.name);
        let form = spec.map(|spec| spec.editor).filter(|_| closed);
        match form {
            Some(EditorForm::Callout) => {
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
            Some(EditorForm::Aside) => {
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
            Some(EditorForm::Source) | None => EditorNode::Directive {
                attrs: DirectiveAttrs {
                    // A block written under an earlier name is still that block; its source stays as the author has it.
                    name: spec.map_or_else(|| block.name.clone(), |spec| spec.name.to_owned()),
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
    let language = info
        .split_whitespace()
        .next()
        .filter(|word| !word.contains('='));
    let text = literal.strip_suffix('\n').unwrap_or(literal);
    EditorNode::CodeBlock {
        attrs: CodeBlockAttrs {
            language: language.map(str::to_owned),
            filename: fence_attr(info, "filename"),
            highlight: fence_attr(info, "highlight"),
            wrap: fence_attr(info, "wrap").as_deref() == Some("true"),
            line_numbers: fence_attr(info, "linenos").as_deref() != Some("false"),
            runnable: fence_attr(info, "run").as_deref() == Some("true"),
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

/// A cell's inlines. A cell can only break its line with `<br>` (the writer's `CELL_BREAK`), so here that tag is a line break.
fn cell_inlines<'a>(cell: &'a AstNode<'a>) -> Vec<EditorNode> {
    inlines(cell)
        .into_iter()
        .map(|node| match node {
            EditorNode::RawInline { attrs } if is_break_tag(&attrs.source) => {
                EditorNode::HardBreak { marks: vec![] }
            }
            other => other,
        })
        .collect()
}

fn is_break_tag(html: &str) -> bool {
    html.strip_prefix('<')
        .and_then(|tag| tag.strip_suffix('>'))
        .is_some_and(|tag| tag.trim_end_matches(['/', ' ']).eq_ignore_ascii_case("br"))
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
        // Text with its dollars: a formula is typed and edited as it is written.
        NodeValue::Math(math) => {
            push_text(out, &formula::source_of(&math).replace('\n', " "), marks)
        }
        NodeValue::Emph(_) => wrap(Mark::Italic, marks, out),
        NodeValue::Strong(_) => wrap(Mark::Bold, marks, out),
        NodeValue::Strikethrough(_) => wrap(Mark::Strike, marks, out),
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
            NodeValue::Math(math) => text.push_str(&formula::source_of(math)),
            NodeValue::SoftBreak | NodeValue::LineBreak => text.push(' '),
            _ => {}
        }
    }
    text
}
