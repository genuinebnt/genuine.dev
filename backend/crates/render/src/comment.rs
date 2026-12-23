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
        // The placeholders stand in the order the blocks were held in, so one walk puts all of them back.
        let mut out = String::with_capacity(html.len());
        let mut rest = html.as_str();
        for (index, (language, code)) in code_blocks.iter().enumerate() {
            let placeholder = format!("<pre><code>{}\n</code></pre>", code_placeholder(index));
            let Some((before, after)) = rest.split_once(&placeholder) else {
                continue;
            };
            out.push_str(before);
            out.push_str(&self.render_code_block(parse_code_fence(language), code, None));
            rest = after;
        }
        out + rest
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
    fn puts_every_block_back_where_it_was_written() {
        let html = render("```\none\n```\nmiddle\n\n```\ntwo\n```\nend");
        let places = ["one", "middle", "two", "end"].map(|word| html.find(word));
        assert!(
            places.is_sorted() && places.iter().all(Option::is_some),
            "{html}"
        );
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

    /// Every tag in `html`, without its brackets. Text the reader typed cannot appear here: its `<` is escaped.
    fn tags(html: &str) -> Vec<&str> {
        html.split('<')
            .skip(1)
            .map(|rest| rest.split('>').next().unwrap_or(rest))
            .collect()
    }

    #[test]
    fn nothing_a_stranger_types_becomes_a_tag_or_an_attribute() {
        const PAYLOAD: &str = r#""'><img src=x onerror=alert(1)><script>alert(1)</script>"#;
        const DRAWN: [&str; 24] = [
            "p",
            "a",
            "em",
            "strong",
            "del",
            "code",
            "pre",
            "ul",
            "ol",
            "li",
            "blockquote",
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "hr",
            "br",
            "br /",
            "hr /",
            "figure",
            "div",
            "span",
        ];
        let forged_block = "<pre><code>COMMENTCODE1END\n</code></pre>";
        let attacks = [
            PAYLOAD.to_owned(),
            format!("```{PAYLOAD}\nx\n```"),
            "```a\"onmouseover=\"alert(1)\nx\n```".to_string(),
            format!("```rust\n{PAYLOAD}\n```"),
            format!("```no-such-language\n{PAYLOAD}\n```"),
            format!("```ansi\n\u{1b}[31m{PAYLOAD}\u{1b}[0m\n```"),
            format!("```terminal\n\u{1b}]8;;javascript:alert(1)\u{7}{PAYLOAD}\u{1b}]8;;\u{7}\n```"),
            format!("    {PAYLOAD}"),
            format!("`{PAYLOAD}`"),
            format!("[{PAYLOAD}](https://a.example/{PAYLOAD} \"{PAYLOAD}\")"),
            "[a](<https://a.example/\" onclick=\"alert(1)> 'x\" onclick=\"alert(1)')".to_string(),
            format!("![{PAYLOAD}](https://a.example/x '<a href=')"),
            "<https://a.example/\"onclick=alert(1)>".to_owned(),
            "[x](JaVaScRiPt:alert(1)) [y](data:text/html,<script>1</script>) [z](vbscript:x)"
                .to_owned(),
            "[x][r]\n\n[r]: javascript:alert(1) \"t\"".to_owned(),
            // A block that spells out the next block's placeholder cannot be swapped for it.
            format!("{forged_block}\n\n```html\n{forged_block}\n```\n\n```\n{PAYLOAD}\n```"),
            format!(
                "COMMENTCODE0END COMMENTCODE1END\n\n```COMMENTCODE1END\n{PAYLOAD}\n```\n\n```\nb\n```"
            ),
        ];
        for attack in attacks {
            let html = render(&attack);
            for tag in tags(&html) {
                let name = tag.trim_start_matches('/').split(' ').next().unwrap_or("");
                assert!(
                    DRAWN.contains(&name) || name == "button",
                    "<{tag}> from {attack}\n{html}"
                );
                // Outside its quoted values a tag may hold attribute names only, and none that runs code.
                let names: String = tag.split('"').step_by(2).collect();
                assert!(!names.contains(" on"), "<{tag}> from {attack}");
                assert_eq!(tag.matches('"').count() % 2, 0, "<{tag}> from {attack}");
            }
            let shown = html.to_lowercase();
            for scheme in ["javascript:", "vbscript:", "data:"] {
                assert!(
                    !shown.contains(&format!("href=\"{scheme}")),
                    "{attack}\n{html}"
                );
            }
        }
    }
}
