//! The words a reader sees on a rendered page, for full-text search.
//!
//! Taken from the rendered HTML rather than the markdown: directives (callouts,
//! asides, cards) are prose too, but they only exist as text once rendered. Code
//! blocks are left out here because code search indexes them separately, with
//! their language and file name.

use scraper::{ElementRef, Html, Node};

/// The page's prose, whitespace collapsed to single spaces.
pub fn reader_text(html: &str) -> String {
    let fragment = Html::parse_fragment(html);
    let mut text = String::new();
    collect(fragment.root_element(), &mut text);
    text.split_whitespace().collect::<Vec<_>>().join(" ")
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
