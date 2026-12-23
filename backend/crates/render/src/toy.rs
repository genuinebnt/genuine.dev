//! `:::toy`: a small working page inside a post, run by the reader's browser in a sealed frame
//! (ADR 2026-12-23-toys-in-a-sealed-frame).
//!
//! The renderer never puts the toy's HTML into the page. It is carried as the text of one attribute, `lib/toy/frame.ts` hands it
//! to a frame that has no origin, no cookies and no network, and what a reader has without it is the words before the fence.

use crate::address::as_an_address;
use crate::directive::{Args, Block, FencedCode, Node};
use crate::escape::escape_html;
use crate::html::{DocumentFence, MarkdownRenderer, body_nodes, inline_label};
use crate::tag;
use crate::types::Diagnostic;

/// What a toy may weigh, the same as `lib/toy/trial.ts` shows.
pub(crate) const MOST_BYTES: usize = 60 * 1024;

/// What a sealed frame does not have, so a toy that uses it stops with an error.
const NOT_THERE: [&str; 10] = [
    "fetch(",
    "XMLHttpRequest",
    "WebSocket(",
    "EventSource(",
    "sendBeacon(",
    "import(",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "document.cookie",
];

impl MarkdownRenderer {
    /// `:::toy "Title"`: a sentence on what it shows, then the whole toy in one `html` fence.
    pub(crate) fn render_toy(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        diagnostics.extend(problems(block).into_iter().map(|problem| Diagnostic {
            line: block.line,
            message: format!("the toy {problem}"),
        }));
        let args = Args::parse(&block.arg, block.line, diagnostics);
        let mut words = body_nodes(block, diagnostics);
        words.retain(|node| !matches!(node, Node::Code(fenced) if is_html(fenced)));
        let about = self.render_body_nodes(&words, code, diagnostics);
        let source = source_of(block)
            .filter(|source| source.len() <= MOST_BYTES)
            // An empty line would end the block for the Markdown around it.
            .map(|source| {
                format!(
                    r#" data-toy="{}""#,
                    escape_html(source).replace('\n', "&#10;")
                )
            })
            .unwrap_or_default();
        format!(
            r#"<figure class="toy"{source}><div class="toy-off"><p class="toy-t">{}</p>{about}</div></figure>"#,
            inline_label(args.quoted(0).unwrap_or("A small working toy")),
        )
    }
}

/// Whether a fence in a `:::toy` is the toy, and not a sample of code in the words before it.
pub(crate) fn is_html(fenced: &FencedCode) -> bool {
    fenced.info.split_whitespace().next() == Some("html")
}

fn source_of(block: &Block) -> Option<&str> {
    let fenced = block.code.iter().find(|fenced| is_html(fenced))?;
    let source = fenced.body.trim();
    (!source.is_empty()).then_some(source)
}

/// What is wrong with a toy that reading it can tell, in words that follow "the toy". Whether it runs, fits a phone and works
/// with the keyboard is tried in the owner's browser (`lib/toy/trial.ts`).
pub(crate) fn problems(block: &Block) -> Vec<String> {
    let Some(source) = source_of(block) else {
        return vec!["has no ```html fence that holds it".to_owned()];
    };
    let mut found = Vec::new();
    if block.code.iter().filter(|fenced| is_html(fenced)).count() > 1 {
        found.push("is in more than one ```html fence; only the first one runs".to_owned());
    }
    if source.len() > MOST_BYTES {
        found.push(format!(
            "is {} KB, more than the {} KB one may weigh",
            source.len().div_ceil(1024),
            MOST_BYTES / 1024
        ));
    }
    for name in NOT_THERE {
        if source.contains(name) {
            found.push(format!(
                "uses `{}`, which its frame does not have: it reaches no network and keeps nothing",
                name.trim_end_matches('(')
            ));
        }
    }
    for address in loaded(source) {
        found.push(format!(
            "loads `{address}`; everything it needs has to be in the fence"
        ));
    }
    found
}

/// The addresses the toy's tags load something from.
fn loaded(source: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    for (start, _) in source.match_indices('<') {
        let tag = tag::read(&source[start + 1..]);
        let loads_by_href = matches!(tag.name.as_ref(), "link" | "image" | "use");
        for attribute in &tag.attributes {
            let loads = match attribute.name.as_ref() {
                "src" | "srcset" | "poster" | "data" => true,
                "href" | "xlink:href" => loads_by_href,
                _ => false,
            };
            let address = attribute.value.unwrap_or_default();
            let plain = as_an_address(address);
            if loads
                && !plain.starts_with("data:image/")
                && !plain.starts_with('#')
                && !plain.is_empty()
                && !found.iter().any(|known| known == address)
            {
                found.push(address.to_owned());
            }
        }
    }
    found
}

#[cfg(test)]
mod tests {
    use crate::fallback::plain_markdown;
    use crate::proposal;
    use crate::types::{NoLinkTargets, Rendered, Renderer};
    use crate::{MarkdownRenderer, runnable_sources};

    fn toy(source: &str) -> String {
        format!(
            ":::toy \"Two workers, one queue\"\nFeel the difference between **waiting** and skipping.\n\n```html\n{source}\n```\n:::"
        )
    }

    fn render(markdown: &str) -> Rendered {
        MarkdownRenderer::new().render(markdown, &NoLinkTargets)
    }

    #[test]
    fn the_page_carries_the_toy_as_text_and_shows_its_words() {
        let out = render(&toy(
            "<button onclick=\"go()\">Go</button>\n\n<script>const a = 1 < 2 && \"x\";</script>",
        ));
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        assert!(
            !out.html.contains("<script") && !out.html.contains("<button"),
            "{}",
            out.html
        );
        assert!(
            out.html
                .contains("data-toy=\"&lt;button onclick=&quot;go()&quot;&gt;")
        );
        assert!(out.html.contains(
            "&lt;/button&gt;&#10;&#10;&lt;script&gt;const a = 1 &lt; 2 &amp;&amp; &quot;x&quot;"
        ));
        assert!(
            out.html
                .contains("<p class=\"toy-t\">Two workers, one queue</p>")
        );
        assert!(out.html.contains("<strong>waiting</strong>"));
        assert!(!out.html.contains("class=\"cb\""));
    }

    #[test]
    fn a_toy_is_not_a_sample_of_code_in_the_post() {
        let md = toy("<p>Hi</p>");
        assert!(render(&md).code_blocks.is_empty());
        assert!(runnable_sources(&md).is_empty());
    }

    #[test]
    fn a_model_is_told_what_a_toy_may_not_do_before_anyone_sees_it() {
        for (source, said) in [
            (
                "<script src=\"https://cdn.example/x.js\"></script>",
                "loads `https://cdn.example/x.js`",
            ),
            ("<img src=\"/uploads/a.png\">", "loads `/uploads/a.png`"),
            ("<script>fetch('/api/admin/docs')</script>", "uses `fetch`"),
            ("<script>localStorage.a = 1</script>", "uses `localStorage`"),
            ("", "has no ```html fence"),
        ] {
            let found = proposal::problems("", &toy(source));
            assert!(
                found.iter().any(|problem| problem.contains(said)),
                "{source}: {found:?}"
            );
        }
        let heavy = format!("<script>/*{}*/</script>", "x".repeat(super::MOST_BYTES));
        assert!(proposal::problems("", &toy(&heavy))[0].contains("more than the 60 KB"));
        assert!(!render(&toy(&heavy)).html.contains("data-toy"));
        assert_eq!(
            proposal::problems(
                "",
                &toy(
                    "<img alt=\"\" src=\"data:image/png;base64,AA\"><svg xmlns=\"http://www.w3.org/2000/svg\"><use href=\"#a\"/></svg><script>go()</script>"
                )
            ),
            Vec::<String>::new()
        );
    }

    #[test]
    fn a_toy_inside_another_block_is_judged_too() {
        let inside = format!(
            ":::steps\n:::step \"Try it\"\n{}\n:::\n:::",
            toy("<script>fetch('x')</script>")
        );
        assert!(!proposal::problems("", &inside).is_empty());
    }

    #[test]
    fn without_the_frame_the_words_stay() {
        assert_eq!(
            plain_markdown(&toy("<p>Hi</p>")),
            "**Two workers, one queue**\n\nFeel the difference between **waiting** and skipping.\n"
        );
    }
}
