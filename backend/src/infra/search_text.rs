//! The words a reader sees on a rendered page, for full-text search.
//!
//! Taken from the rendered HTML rather than the markdown: directives (callouts,
//! asides, cards) are prose too, but they only exist as text once rendered. Code
//! blocks are left out here because code search indexes them separately, with
//! their language and file name.

use scraper::{ElementRef, Html, Node};

use crate::domain::retrieval::Section;

/// The page's prose cut at its headings, each stretch under the anchor a link can jump to. A stretch with no words (a
/// heading directly above another) is left out.
pub fn sections(html: &str) -> Vec<Section> {
    let fragment = Html::parse_fragment(html);
    let mut sections = vec![Section {
        anchor: None,
        heading: None,
        text: String::new(),
    }];
    split(fragment.root_element(), &mut sections);
    for section in &mut sections {
        section.text = collapsed(&section.text);
    }
    sections.retain(|section| !section.text.is_empty());
    sections
}

fn split(element: ElementRef<'_>, sections: &mut Vec<Section>) {
    for child in element.children() {
        match child.value() {
            Node::Text(words) => push(sections, words),
            Node::Element(_) => {
                let Some(child) = ElementRef::wrap(child) else {
                    continue;
                };
                if is_not_prose(&child) {
                    continue;
                }
                if let Some(anchor) = heading_anchor(&child) {
                    let mut heading = String::new();
                    collect(child, &mut heading);
                    sections.push(Section {
                        anchor: Some(anchor),
                        heading: Some(collapsed(&heading)),
                        text: String::new(),
                    });
                    continue;
                }
                let block = is_block(&child);
                if block {
                    push(sections, " ");
                }
                split(child, sections);
                if block {
                    push(sections, " ");
                }
            }
            _ => {}
        }
    }
}

fn push(sections: &mut [Section], words: &str) {
    if let Some(section) = sections.last_mut() {
        section.text.push_str(words);
    }
}

/// The `id` a link to this heading would use. comrak puts it on an empty anchor inside the heading, not on the heading; a
/// heading without one can't be linked to and stays part of the section above.
fn heading_anchor(element: &ElementRef<'_>) -> Option<String> {
    let name = element.value().name();
    if !matches!(name, "h1" | "h2" | "h3" | "h4" | "h5" | "h6") {
        return None;
    }
    element
        .value()
        .id()
        .or_else(|| {
            element
                .descendants()
                .filter_map(ElementRef::wrap)
                .find_map(|inner| inner.value().id())
        })
        .map(str::to_owned)
}

fn collapsed(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The page's prose, whitespace collapsed to single spaces.
pub fn reader_text(html: &str) -> String {
    collapsed(&text_of(&Html::parse_fragment(html)))
}

/// The page's prose as it is spaced in the HTML.
pub(crate) fn text_of(page: &Html) -> String {
    let mut text = String::new();
    collect(page.root_element(), &mut text);
    text
}

/// The page's running text one paragraph or list item at a time, headings, tables and the fact
/// pills (`.meta-row`) left out: what a quoted sentence may come from.
pub fn reader_paragraphs(html: &str) -> Vec<String> {
    let fragment = Html::parse_fragment(html);
    let mut paragraphs = vec![String::new()];
    collect_paragraphs(fragment.root_element(), &mut paragraphs);
    paragraphs
        .into_iter()
        .map(|text| text.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|text| !text.is_empty())
        .collect()
}

fn collect_paragraphs(element: ElementRef<'_>, paragraphs: &mut Vec<String>) {
    for child in element.children() {
        match child.value() {
            Node::Text(words) => {
                if let Some(current) = paragraphs.last_mut() {
                    current.push_str(words);
                }
            }
            Node::Element(_) => {
                let Some(child) = ElementRef::wrap(child) else {
                    continue;
                };
                let name = child.value().name();
                if is_not_prose(&child)
                    || matches!(name, "table" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6")
                    || child.value().classes().any(|class| class == "meta-row")
                {
                    continue;
                }
                let block = is_block(&child);
                if block {
                    paragraphs.push(String::new());
                }
                collect_paragraphs(child, paragraphs);
                if block {
                    paragraphs.push(String::new());
                }
            }
            _ => {}
        }
    }
}

fn collect(element: ElementRef<'_>, text: &mut String) {
    for child in element.children() {
        match child.value() {
            Node::Text(words) => text.push_str(words),
            Node::Element(_) => {
                let Some(child) = ElementRef::wrap(child) else {
                    continue;
                };
                if is_not_prose(&child) {
                    continue;
                }
                // Blocks are separate words even when the HTML has no space between them.
                let block = is_block(&child);
                if block {
                    text.push(' ');
                }
                collect(child, text);
                if block {
                    text.push(' ');
                }
            }
            _ => {}
        }
    }
}

/// Code blocks (searched separately), diagrams, math source and controls such as
/// the copy button.
fn is_not_prose(element: &ElementRef<'_>) -> bool {
    let element = element.value();
    matches!(
        element.name(),
        "svg" | "script" | "style" | "button" | "template"
    ) || element
        .classes()
        .any(|class| matches!(class, "cb" | "mermaid-wrap" | "math-block"))
}

fn is_block(element: &ElementRef<'_>) -> bool {
    matches!(
        element.value().name(),
        "p" | "div"
            | "section"
            | "article"
            | "aside"
            | "figure"
            | "figcaption"
            | "blockquote"
            | "pre"
            | "ul"
            | "ol"
            | "li"
            | "dl"
            | "dt"
            | "dd"
            | "table"
            | "tr"
            | "td"
            | "th"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "br"
            | "hr"
            | "details"
            | "summary"
    )
}

#[cfg(test)]
mod paragraph_tests {
    use super::reader_paragraphs;

    #[test]
    fn paragraphs_split_at_blocks_and_leave_headings_tables_and_code_out() {
        let html = "<h2>Title</h2><p>One <em>two</em>.</p><div class=\"cb\"><pre>let x;</pre></div>\
                    <ul><li>Three</li></ul><table><tr><td>cell</td></tr></table>";
        assert_eq!(reader_paragraphs(html), ["One two.", "Three"]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use render::{MarkdownRenderer, NoLinkTargets, Renderer};

    #[test]
    fn keeps_inline_code_but_leaves_out_code_blocks() {
        let text = reader_text(
            r#"<p>Call <code>enqueue</code> first.</p><figure class="cb"><pre>fn enqueue() {}</pre></figure>"#,
        );
        assert_eq!(text, "Call enqueue first.");
    }

    #[test]
    fn separates_words_across_blocks_but_not_inside_them() {
        let text = reader_text(
            "<h2>Retries</h2><p>Lock<em>-free</em> queues</p><ul><li>one</li><li>two</li></ul>",
        );
        assert_eq!(text, "Retries Lock-free queues one two");
    }

    #[test]
    fn sections_are_cut_at_headings_and_carry_the_anchor_the_page_has() {
        let markdown = "Intro.\n\n## Why retries\n\nThey help.\n\n```rust\nlet hidden = 1;\n```\n\n## Why retries\n\n:::callout note \"Mind\"\nBack off. <!-- never shown -->\n:::\n";
        let rendered = MarkdownRenderer::new().render(markdown, &NoLinkTargets);

        let sections = sections(&rendered.html);

        let anchors: Vec<Option<&str>> = sections.iter().map(|s| s.anchor.as_deref()).collect();
        assert_eq!(anchors, [None, Some("why-retries"), Some("why-retries-1")]);
        assert_eq!(sections[1].heading.as_deref(), Some("Why retries"));
        assert_eq!(sections[1].text, "They help.");
        assert!(sections[2].text.contains("Back off."), "{:?}", sections[2]);
        assert!(
            !sections[2].text.contains("never shown"),
            "{:?}",
            sections[2]
        );
    }

    #[test]
    fn directive_prose_is_searchable_and_diagrams_are_not() {
        let markdown = "Intro.\n\n:::callout warn \"Careful\"\nThe ABA problem bites here.\n:::\n\n:::mermaid\ngraph TD; A-->B\n:::\n\n```rust\nlet x = 1;\n```\n";
        let rendered = MarkdownRenderer::new().render(markdown, &NoLinkTargets);
        let text = reader_text(&rendered.html);
        assert!(text.contains("The ABA problem bites here."), "{text}");
        assert!(!text.contains("A-->B"), "{text}");
        assert!(!text.contains("let x"), "{text}");
        assert_eq!(rendered.code_blocks.len(), 1);
        assert_eq!(rendered.code_blocks[0].language, "rust");
        assert_eq!(rendered.code_blocks[0].code, "let x = 1;");
    }
}
