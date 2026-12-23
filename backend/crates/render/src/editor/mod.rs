//! The editor's document model and its Markdown codec.
//!
//! The admin editor (TipTap/ProseMirror) edits an [`EditorNode`] tree. It receives the tree
//! as ProseMirror JSON and sends it back in a compact stream ([`from_wire`]). Markdown stays the stored format, so this module converts both ways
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

use serde::Serialize;

mod read;
mod text;
mod wire;
mod write;

pub(crate) use read::codec_options;
pub use read::parse_markdown;
pub use text::{Prose, block_texts, prose};
pub use wire::{WireError, from_wire};
pub use write::to_markdown;

/// One ProseMirror node. The variant names are the TipTap node names (`camelCase`).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EditorNode {
    Doc {
        content: Vec<EditorNode>,
    },
    Paragraph {
        #[serde(skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    Heading {
        attrs: HeadingAttrs,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    Blockquote {
        content: Vec<EditorNode>,
    },
    BulletList {
        attrs: ListAttrs,
        content: Vec<EditorNode>,
    },
    OrderedList {
        attrs: OrderedListAttrs,
        content: Vec<EditorNode>,
    },
    ListItem {
        content: Vec<EditorNode>,
    },
    TaskList {
        content: Vec<EditorNode>,
    },
    TaskItem {
        attrs: TaskItemAttrs,
        content: Vec<EditorNode>,
    },
    CodeBlock {
        attrs: CodeBlockAttrs,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        content: Vec<EditorNode>,
    },
    HorizontalRule,
    Table {
        attrs: TableAttrs,
        content: Vec<EditorNode>,
    },
    TableRow {
        content: Vec<EditorNode>,
    },
    TableHeader {
        content: Vec<EditorNode>,
    },
    TableCell {
        content: Vec<EditorNode>,
    },
    /// `:::callout variant "Title"` with Markdown inside.
    Callout {
        attrs: CalloutAttrs,
        content: Vec<EditorNode>,
    },
    /// `:::aside avatar "Who"` with Markdown inside.
    Aside {
        attrs: AsideAttrs,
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
        #[serde(skip_serializing_if = "Vec::is_empty")]
        marks: Vec<Mark>,
    },
    HardBreak {
        #[serde(skip_serializing_if = "Vec::is_empty")]
        marks: Vec<Mark>,
    },
    Image {
        attrs: ImageAttrs,
        #[serde(skip_serializing_if = "Vec::is_empty")]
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
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Mark {
    Link { attrs: LinkAttrs },
    Wikilink { attrs: WikilinkAttrs },
    Bold,
    Italic,
    Strike,
    Code,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HeadingAttrs {
    pub level: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ListAttrs {
    pub tight: bool,
}

impl Default for ListAttrs {
    fn default() -> Self {
        Self { tight: true }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct OrderedListAttrs {
    pub start: usize,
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

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct TaskItemAttrs {
    pub checked: bool,
}

/// A fence's info string, as the renderer reads it: `rust filename="src/queue.rs"
/// highlight="3-6" wrap="true" linenos="false"`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CodeBlockAttrs {
    pub language: Option<String>,
    pub filename: Option<String>,
    /// Lines to light up, as written: `"3-6"`, `"1,4"`.
    pub highlight: Option<String>,
    pub wrap: bool,
    #[serde(rename = "lineNumbers")]
    pub line_numbers: bool,
    /// Readers get a Run button (`run="true"`).
    pub runnable: bool,
}

impl Default for CodeBlockAttrs {
    fn default() -> Self {
        Self {
            language: None,
            filename: None,
            highlight: None,
            wrap: false,
            line_numbers: true,
            runnable: false,
        }
    }
}

/// One entry per column: `"left"`, `"center"`, `"right"` or `null`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct TableAttrs {
    pub alignments: Vec<Option<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CalloutAttrs {
    /// `None` when the source named no tone; the renderer then uses `warn`.
    pub variant: Option<String>,
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AsideAttrs {
    pub avatar: String,
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DirectiveAttrs {
    pub name: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SourceAttrs {
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ImageAttrs {
    pub src: String,
    pub alt: Option<String>,
    pub title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LabelAttrs {
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LinkAttrs {
    pub href: String,
    pub title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WikilinkAttrs {
    pub target: String,
}

/// The callout tones the renderer knows; any other leading word is part of the title.
pub const CALLOUT_VARIANTS: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];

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
    fn a_formula_in_a_sentence_is_saved_as_it_was_typed() {
        for markdown in [
            "Sorting takes $O(n\\,\\log_2 n_1)$ steps, or $a^*b^*$.\n",
            "Loss $$\\sum_i [x_i]$$ and **$\\_a$**.\n",
            "| a |\n| --- |\n| $\\|x\\|$ |\n",
        ] {
            assert_eq!(round_trip(markdown), markdown);
        }
        let typed = EditorNode::Doc {
            content: vec![EditorNode::Paragraph {
                content: vec![EditorNode::Text {
                    text: r"Now $n\,_1$ and US$5.".into(),
                    marks: vec![],
                }],
            }],
        };
        assert_eq!(to_markdown(&typed), "Now $n\\,_1$ and US$5.\n");
    }

    #[test]
    fn dollars_of_prices_and_variables_are_saved_as_they_are() {
        let markdown = "It costs $5 and $10, stored in $HOME:$PATH.\n";
        assert_eq!(round_trip(markdown), markdown);
        let cell = "| a |\n| --- |\n| a $x<br>b$ |\n";
        assert_eq!(round_trip(cell), cell);
        let hash = "Kept as $argon2id$v=19$m=65536,t=3,p=4$salt$hash here.\n";
        assert_eq!(round_trip(hash), hash);
    }

    #[test]
    fn nested_marks_open_once_per_run() {
        let markdown = "**bold *both* bold**\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn every_kind_of_block_is_saved_as_it_was_written() {
        let layouts = [
            ":::tabs side-by-side\n:::tab \"Before\"\n```rust\na();\n```\n:::\n:::tab \"After\"\nWords.\n:::\n:::",
        ];
        for example in crate::catalogue::DIRECTIVES
            .iter()
            .map(|spec| spec.example)
            .chain(layouts)
        {
            assert_eq!(round_trip(example).trim_end(), example);
        }
    }

    #[test]
    fn links_and_wikilinks_round_trip() {
        let markdown = "See [the docs](https://example.com \"Docs\"), [[ownership]] and [[borrowing|how borrows work]].\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn runnable_fences_round_trip() {
        let markdown = "```python run=\"true\"\nprint(1)\n```\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn code_fences_keep_language_and_attributes() {
        let markdown = "```rust filename=\"src/queue.rs\" highlight=\"3-6\"\nfn main() {}\n```\n";
        let parsed = blocks(markdown);
        assert_eq!(
            parsed[0],
            EditorNode::CodeBlock {
                attrs: CodeBlockAttrs {
                    language: Some("rust".into()),
                    filename: Some("src/queue.rs".into()),
                    highlight: Some("3-6".into()),
                    wrap: false,
                    line_numbers: true,
                    runnable: false,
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
    fn an_address_a_footnote_names_is_kept() {
        let markdown = "Claim.[^1]\n\n[p]: https://a.b/paper\n\n[^1]: See [the paper][P].\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn an_address_no_link_names_yet_is_kept() {
        let markdown = "Words.\n\n[later]: https://a.b \"Title\"\n\n[more]: https://c.d\n";
        assert_eq!(round_trip(markdown), markdown);
    }

    #[test]
    fn an_address_whose_links_carry_it_themselves_is_dropped() {
        assert_eq!(
            round_trip("See [docs][d] and ![a][d].\n\n[D]: https://a.b\n"),
            "See [docs](https://a.b) and ![a](https://a.b).\n"
        );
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

    fn one_cell_table(content: Vec<EditorNode>) -> EditorNode {
        EditorNode::Doc {
            content: vec![EditorNode::Table {
                attrs: TableAttrs { alignments: vec![] },
                content: vec![EditorNode::TableRow {
                    content: vec![EditorNode::TableHeader { content }],
                }],
            }],
        }
    }

    #[test]
    fn a_pipe_in_a_cell_stays_in_its_cell_whatever_it_is_part_of() {
        let markdown = "| How | Where |\n| --- | --- |\n| `a \\| b` and x \\| y | [[queues\\|Queues]] |\n| [up](/a\\|b) | \\\\\\| |\n";
        assert_eq!(round_trip(markdown), markdown);
        assert_eq!(blocks(&round_trip(markdown)), blocks(markdown));
    }

    #[test]
    fn an_image_caption_keeps_its_quotes_and_backslashes() {
        let doc = |title: &str| EditorNode::Doc {
            content: vec![EditorNode::Paragraph {
                content: vec![EditorNode::Image {
                    attrs: ImageAttrs {
                        src: "/u/a.png".into(),
                        alt: Some("Lookup time".into()),
                        title: Some(title.into()),
                    },
                    marks: vec![],
                }],
            }],
        };
        for title in [r#"The "hot" path"#, r"C:\temp\", r"a \* b"] {
            let markdown = to_markdown(&doc(title));
            assert_eq!(parse_markdown(&markdown), doc(title), "{markdown}");
        }
    }

    #[test]
    fn lines_in_a_cell_stay_lines() {
        let line = |text: &str| EditorNode::Paragraph {
            content: vec![EditorNode::Text {
                text: text.into(),
                marks: vec![],
            }],
        };
        let markdown = to_markdown(&one_cell_table(vec![line("one"), line("two")]));
        assert_eq!(markdown, "| one<br>two |\n| --- |\n");
        assert_eq!(round_trip(&markdown), markdown);
        let EditorNode::Table { content: rows, .. } = &blocks(&markdown)[0] else {
            panic!();
        };
        assert!(format!("{rows:?}").contains("HardBreak"), "{rows:?}");
    }

    #[test]
    fn blocks_a_cell_cannot_hold_keep_their_words() {
        let nested = blocks(
            "| in | side |\n| --- | --- |\n| x | y |\n\n- one\n- two\n\n```rust\nlet a;\nlet b;\n```\n",
        );
        assert_eq!(
            to_markdown(&one_cell_table(nested)),
            "| in<br>side<br>x<br>y<br>one<br>two<br>let a;<br>let b; |\n| --- |\n"
        );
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
    fn emphasis_inside_a_word_uses_stars() {
        assert_eq!(
            round_trip("un*believ*able and **in**side\n"),
            "un*believ*able and **in**side\n"
        );
    }

    #[test]
    fn italic_beside_bold_switches_to_underscores() {
        let doc = EditorNode::Doc {
            content: vec![EditorNode::Paragraph {
                content: vec![
                    EditorNode::Text {
                        text: "a".into(),
                        marks: vec![Mark::Italic],
                    },
                    EditorNode::Text {
                        text: "b".into(),
                        marks: vec![Mark::Bold],
                    },
                ],
            }],
        };
        assert_eq!(to_markdown(&doc), "_a_**b**\n");
    }

    #[test]
    fn an_empty_document_writes_one_newline() {
        assert_eq!(to_markdown(&parse_markdown("")), "\n");
    }
}
