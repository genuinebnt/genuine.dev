//! The editor's document as the browser sends it to be saved: a compact stream the editor
//! writes straight from its ProseMirror document (`frontend/lib/editor/wire.ts`).
//!
//! JSON came first, but producing it in the browser (`getJSON`, `JSON.stringify`) and reading
//! it here cost more than writing the Markdown did, and made saving slower than the JavaScript
//! serializer it replaced (`frontend/bench/editorCodec.mjs`). This format needs no escaping
//! and is read in one pass, slicing the input.
//!
//! ```text
//! item = mark* (node | text)
//! node = NODE name attr* item* END
//! text = TEXT characters
//! mark = MARK name attr*
//! attr = ATTR key VALUE value
//! ```
//!
//! The separators are the ASCII control characters U+0001 to U+0006, which the editor strips
//! from text. A null attribute is left out, booleans are `true`/`false`, and a list joins its
//! entries with `,` (an empty entry is null). Nodes and marks of a type the codec doesn't know
//! are dropped: the editor's schema (`frontend/lib/editor/schema.ts`) has none.

use std::fmt;

use super::*;

const NODE: u8 = 0x01;
const ATTR: u8 = 0x02;
const VALUE: u8 = 0x03;
const END: u8 = 0x04;
const TEXT: u8 = 0x05;
const MARK: u8 = 0x06;

/// Where a stream stopped making sense. The editor only sends what it wrote, so this means a
/// bug in one side or the other.
#[derive(Debug, PartialEq, Eq)]
pub struct WireError {
    /// Byte offset into the stream.
    pub at: usize,
    pub expected: &'static str,
}

impl fmt::Display for WireError {
    fn fmt(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
        write!(formatter, "expected {} at byte {}", self.expected, self.at)
    }
}

impl std::error::Error for WireError {}

/// Read a document the editor wrote.
pub fn from_wire(input: &str) -> Result<EditorNode, WireError> {
    let mut parser = Parser { input, position: 0 };
    let mut items = Vec::with_capacity(1);
    parser.item(&mut items)?;
    if parser.position != input.len() {
        return Err(parser.error("the end of the document"));
    }
    Ok(match items.pop() {
        Some(doc @ EditorNode::Doc { .. }) => doc,
        _ => EditorNode::Doc { content: items },
    })
}

struct Parser<'a> {
    input: &'a str,
    position: usize,
}

impl<'a> Parser<'a> {
    fn error(&self, expected: &'static str) -> WireError {
        WireError {
            at: self.position,
            expected,
        }
    }

    fn peek(&self) -> Option<u8> {
        self.input.as_bytes().get(self.position).copied()
    }

    /// Consume `separator` if it's next.
    fn eat(&mut self, separator: u8) -> bool {
        let next = self.peek() == Some(separator);
        if next {
            self.position += 1;
        }
        next
    }

    /// Everything up to the next separator.
    fn token(&mut self) -> &'a str {
        let rest = &self.input.as_bytes()[self.position..];
        let length = rest
            .iter()
            .position(|byte| (NODE..=MARK).contains(byte))
            .unwrap_or(rest.len());
        let token = &self.input[self.position..self.position + length];
        self.position += length;
        token
    }

    fn attrs(&mut self) -> Result<Attrs<'a>, WireError> {
        let mut attrs = Attrs(Vec::new());
        while self.eat(ATTR) {
            let key = self.token();
            if !self.eat(VALUE) {
                return Err(self.error("an attribute value"));
            }
            attrs.0.push((key, self.token()));
        }
        Ok(attrs)
    }

    fn item(&mut self, out: &mut Vec<EditorNode>) -> Result<(), WireError> {
        let mut marks = Vec::new();
        while self.eat(MARK) {
            let name = self.token();
            let attrs = self.attrs()?;
            marks.extend(mark(name, &attrs));
        }
        if self.eat(TEXT) {
            let text = self.token();
            if !text.is_empty() {
                out.push(EditorNode::Text {
                    text: text.to_owned(),
                    marks,
                });
            }
            return Ok(());
        }
        if !self.eat(NODE) {
            return Err(self.error("a node or text"));
        }
        let name = self.token();
        let attrs = self.attrs()?;
        let mut content = Vec::new();
        while !self.eat(END) {
            if self.peek().is_none() {
                return Err(self.error("the end of a node"));
            }
            self.item(&mut content)?;
        }
        out.extend(node(name, &attrs, content, marks));
        Ok(())
    }
}

/// A node's or mark's attributes, as sent.
struct Attrs<'a>(Vec<(&'a str, &'a str)>);

impl Attrs<'_> {
    fn get(&self, key: &str) -> Option<&str> {
        self.0
            .iter()
            .find(|(name, _)| *name == key)
            .map(|(_, value)| *value)
    }

    fn string(&self, key: &str) -> String {
        self.get(key).unwrap_or_default().to_owned()
    }

    fn optional(&self, key: &str) -> Option<String> {
        self.get(key).map(str::to_owned)
    }

    fn flag(&self, key: &str, default: bool) -> bool {
        self.get(key).map_or(default, |value| value == "true")
    }

    fn number<T: std::str::FromStr>(&self, key: &str, default: T) -> T {
        self.get(key)
            .and_then(|value| value.parse().ok())
            .unwrap_or(default)
    }

    fn list(&self, key: &str) -> Vec<Option<String>> {
        self.get(key).map_or_else(Vec::new, |value| {
            value
                .split(',')
                .map(|entry| (!entry.is_empty()).then(|| entry.to_owned()))
                .collect()
        })
    }
}

fn node(
    name: &str,
    attrs: &Attrs,
    content: Vec<EditorNode>,
    marks: Vec<Mark>,
) -> Option<EditorNode> {
    Some(match name {
        "doc" => EditorNode::Doc { content },
        "paragraph" => EditorNode::Paragraph { content },
        "heading" => EditorNode::Heading {
            attrs: HeadingAttrs {
                level: attrs.number("level", 1),
            },
            content,
        },
        "blockquote" => EditorNode::Blockquote { content },
        "bulletList" => EditorNode::BulletList {
            attrs: ListAttrs {
                tight: attrs.flag("tight", true),
            },
            content,
        },
        "orderedList" => EditorNode::OrderedList {
            attrs: OrderedListAttrs {
                start: attrs.number("start", 1),
                tight: attrs.flag("tight", true),
            },
            content,
        },
        "listItem" => EditorNode::ListItem { content },
        "taskList" => EditorNode::TaskList { content },
        "taskItem" => EditorNode::TaskItem {
            attrs: TaskItemAttrs {
                checked: attrs.flag("checked", false),
            },
            content,
        },
        "codeBlock" => EditorNode::CodeBlock {
            attrs: CodeBlockAttrs {
                language: attrs.optional("language"),
                filename: attrs.optional("filename"),
                highlight: attrs.optional("highlight"),
                wrap: attrs.flag("wrap", false),
                line_numbers: attrs.flag("lineNumbers", true),
                runnable: attrs.flag("runnable", false),
            },
            content,
        },
        "horizontalRule" => EditorNode::HorizontalRule,
        "table" => EditorNode::Table {
            attrs: TableAttrs {
                alignments: attrs.list("alignments"),
            },
            content,
        },
        "tableRow" => EditorNode::TableRow { content },
        "tableHeader" => EditorNode::TableHeader { content },
        "tableCell" => EditorNode::TableCell { content },
        "callout" => EditorNode::Callout {
            attrs: CalloutAttrs {
                variant: attrs.optional("variant"),
                title: attrs.string("title"),
            },
            content,
        },
        "aside" => EditorNode::Aside {
            attrs: AsideAttrs {
                avatar: attrs.string("avatar"),
                title: attrs.string("title"),
            },
            content,
        },
        "directive" => EditorNode::Directive {
            attrs: DirectiveAttrs {
                name: attrs.string("name"),
                source: attrs.string("source"),
            },
        },
        "rawBlock" => EditorNode::RawBlock {
            attrs: SourceAttrs {
                source: attrs.string("source"),
            },
        },
        "hardBreak" => EditorNode::HardBreak { marks },
        "image" => EditorNode::Image {
            attrs: ImageAttrs {
                src: attrs.string("src"),
                alt: attrs.optional("alt"),
                title: attrs.optional("title"),
            },
            marks,
        },
        "footnoteReference" => EditorNode::FootnoteReference {
            attrs: LabelAttrs {
                label: attrs.string("label"),
            },
        },
        "rawInline" => EditorNode::RawInline {
            attrs: SourceAttrs {
                source: attrs.string("source"),
            },
        },
        _ => return None,
    })
}

fn mark(name: &str, attrs: &Attrs) -> Option<Mark> {
    Some(match name {
        "link" => Mark::Link {
            attrs: LinkAttrs {
                href: attrs.string("href"),
                title: attrs.optional("title"),
            },
        },
        "wikilink" => Mark::Wikilink {
            attrs: WikilinkAttrs {
                target: attrs.string("target"),
            },
        },
        "bold" => Mark::Bold,
        "italic" => Mark::Italic,
        "strike" => Mark::Strike,
        "code" => Mark::Code,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The stream `frontend/lib/editor/wire.test.ts` checks the editor writes for the same
    /// document, so the two sides are held to one format.
    pub(crate) const SAMPLE: &str = "\u{1}doc\u{1}heading\u{2}level\u{3}2\u{5}Hi \u{6}bold\u{5}there\u{4}\u{1}paragraph\u{6}link\u{2}href\u{3}/a\u{2}target\u{3}_blank\u{5}x\u{1}hardBreak\u{4}\u{6}italic\u{5}y\u{4}\u{1}table\u{2}alignments\u{3},left\u{1}tableRow\u{1}tableHeader\u{1}paragraph\u{5}a\u{4}\u{4}\u{1}tableHeader\u{1}paragraph\u{5}b\u{4}\u{4}\u{4}\u{4}\u{4}";

    #[test]
    fn reads_what_the_editor_writes() {
        let doc = from_wire(SAMPLE).unwrap();
        assert_eq!(
            to_markdown(&doc),
            "## Hi **there**\n\n[x](/a)\\\n*y*\n\n| a | b |\n| --- | :--- |\n"
        );
    }

    #[test]
    fn a_truncated_stream_is_an_error_not_a_partial_document() {
        let error = from_wire("\u{1}doc\u{1}paragraph\u{5}x").unwrap_err();
        assert_eq!(error.expected, "the end of a node");
    }
}
