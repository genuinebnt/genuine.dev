//! A reader's comment as HTML (board 31, M247). Readers are strangers, so none of the post
//! renderer's author powers apply: no `:::` directives, no raw HTML (it is shown as text),
//! no images (a remote image is a tracking pixel), and every link says it is user content.
//! Fenced code is the one thing a comment shares with a post: it is highlighted by the same
//! code and wrapped in the same `.code` block, so a snippet reads the way it does in the article.

use comrak::nodes::{AstNode, NodeValue};
use comrak::{Arena, Options, format_html, parse_document};

use crate::html::{MarkdownRenderer, parse_code_fence};

/// A comment longer than this is cut before parsing, so a megabyte of nesting cannot be the cost
/// of rendering one. It is GitHub's own limit, so a comment written there is shown whole.
const MAX_COMMENT_BYTES: usize = 65_536;

impl MarkdownRenderer {
    /// The comment's Markdown as safe HTML; see the module comment for what is left out.
    pub fn render_comment(&self, markdown: &str) -> String {
        let markdown = clip(markdown);
        let mut options = Options::default();
        options.extension.strikethrough = true;
        options.extension.autolink = true;
        // Raw HTML in a comment is text, not markup.
        options.render.escape = true;

        let arena = Arena::new();
        let root = parse_document(&arena, markdown, &options);
        let code_blocks = hold_code_blocks(root);
        unwrap_images(root);

        let mut html = String::new();
        format_html(root, &options, &mut html).expect("formatting into a String cannot fail");
        let html = mark_links(&html);
        code_blocks
            .iter()
            .enumerate()
            .fold(html, |html, (index, (language, code))| {
                let placeholder = format!("<pre><code>{}\n</code></pre>", code_placeholder(index));
                let block = self.render_code_block(parse_code_fence(language), code, None);
                html.replacen(&placeholder, &block, 1)
            })
    }
}

fn clip(markdown: &str) -> &str {
    if markdown.len() <= MAX_COMMENT_BYTES {
        return markdown;
    }
    let mut end = MAX_COMMENT_BYTES;
    while !markdown.is_char_boundary(end) {
        end -= 1;
    }
    &markdown[..end]
}

fn code_placeholder(index: usize) -> String {
    format!("COMMENTCODE{index}END")
}

/// Swaps each fenced block's text for a placeholder the highlighter's HTML replaces after
/// comrak has finished: comrak would clobber raw HTML it did not write, and the highlighted
/// block is HTML this crate wrote. Returns the language word and code of each, in order.
fn hold_code_blocks<'a>(root: &'a AstNode<'a>) -> Vec<(String, String)> {
    let mut held = Vec::new();
    for node in root.descendants() {
        let mut data = node.data.borrow_mut();
        if let NodeValue::CodeBlock(block) = &mut data.value {
            // Only the language word counts: a reader's fence cannot ask for a filename,
            // highlighted lines or a Run button.
            let language = block
                .info
                .split_whitespace()
                .next()
                .unwrap_or("")
                .to_owned();
            held.push((language, std::mem::take(&mut block.literal)));
            block.info.clear();
            block.literal = format!("{}\n", code_placeholder(held.len() - 1));
        }
    }
    held
}

/// An image becomes the link it would have loaded, so nothing is fetched on the reader's behalf.
fn unwrap_images<'a>(root: &'a AstNode<'a>) {
    for node in root.descendants() {
        let mut data = node.data.borrow_mut();
        if let NodeValue::Image(link) = &data.value {
            data.value = NodeValue::Link(link.clone());
        }
    }
}

/// comrak has no switch for link attributes, so the anchors it wrote are marked afterwards.
fn mark_links(html: &str) -> String {
    html.replace(
        "<a href=",
        r#"<a rel="nofollow ugc noopener" target="_blank" href="#,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn render(markdown: &str) -> String {
        MarkdownRenderer::new().render_comment(markdown)
    }

    #[test]
    fn shows_raw_html_as_text() {
        let html = render("hi <script>alert(1)</script> <img src=x onerror=alert(1)>");
        assert!(!html.contains("<script"), "{html}");
        assert!(!html.contains("<img"), "{html}");
        assert!(html.contains("&lt;script&gt;"), "{html}");
    }

    #[test]
    fn leaves_directives_as_plain_text() {
        let html = render(":::callout\nhello\n:::");
        assert!(!html.contains("callout\""), "{html}");
        assert!(html.contains(":::callout"), "{html}");
    }

    #[test]
    fn turns_an_image_into_a_link_that_loads_nothing() {
        let html = render("![x](https://example.com/p.png)");
        assert!(!html.contains("<img"), "{html}");
        assert!(
            html.contains(r#"href="https://example.com/p.png""#),
            "{html}"
        );
    }

    #[test]
    fn marks_every_link_as_user_content() {
        let html = render("[a](https://example.com) and https://example.org");
        assert_eq!(
            html.matches(r#"rel="nofollow ugc noopener""#).count(),
            2,
            "{html}"
        );
    }

    #[test]
    fn drops_a_javascript_link() {
        assert!(!render("[x](javascript:alert(1))").contains("javascript:"));
    }

    #[test]
    fn highlights_a_fence_in_the_posts_code_block() {
        let html = render("Use this:\n\n```rust\nlet g = epoch.pin();\n```");
        assert!(
            html.contains(r#"<figure class="cb" data-lang="rust">"#),
            "{html}"
        );
        assert!(html.contains("epoch"), "{html}");
        assert!(!html.contains("COMMENTCODE"), "{html}");
    }

    #[test]
    fn ignores_attributes_on_a_readers_fence() {
        let html = render("```rust filename=\"secret.rs\" run\nfn main() {}\n```");
        assert!(!html.contains("secret.rs"), "{html}");
    }

    #[test]
    fn keeps_a_code_blocks_placeholder_out_of_text_the_reader_typed() {
        let html = render("COMMENTCODE0END\n\n```\nx\n```");
        assert!(html.contains("COMMENTCODE0END"), "{html}");
    }
}
