//! The words of a web page, as a person reading it would meet them: the article's text with scripts, styles and
//! page furniture (navigation, footers) left out. Used to check a claim against the page it cites.

use scraper::{ElementRef, Html, Node};

/// Elements whose text is not the page's prose.
const NOT_PROSE: &[&str] = &[
    "script", "style", "noscript", "template", "svg", "head", "nav", "footer", "aside", "form",
    "button", "select",
];

/// The visible text of `html`, one block per line, spaces collapsed.
pub fn readable_text(html: &str) -> String {
    let document = Html::parse_document(html);
    let mut lines = vec![String::new()];
    collect(document.root_element(), &mut lines);
    lines
        .iter()
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn collect(element: ElementRef<'_>, lines: &mut Vec<String>) {
    if NOT_PROSE.contains(&element.value().name()) {
        return;
    }
    let breaks = matches!(
        element.value().name(),
        "p" | "div"
            | "li"
            | "br"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "tr"
            | "blockquote"
            | "pre"
            | "section"
            | "article"
    );
    if breaks {
        lines.push(String::new());
    }
    for child in element.children() {
        match child.value() {
            Node::Text(text) => {
                if let Some(line) = lines.last_mut() {
                    line.push_str(text);
                }
            }
            Node::Element(_) => {
                if let Some(child_element) = ElementRef::wrap(child) {
                    collect(child_element, lines);
                }
            }
            _ => {}
        }
    }
    if breaks {
        lines.push(String::new());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_article_and_drops_scripts_styles_and_navigation() {
        let html = "<html><head><title>T</title><style>p{color:red}</style></head><body><nav>Home About</nav>\
            <article><h1>Queues</h1><p>The queue handled <b>40 percent</b> more writes.</p><script>var x = 1;</script></article>\
            <footer>© 2026</footer></body></html>";
        assert_eq!(
            readable_text(html),
            "Queues\nThe queue handled 40 percent more writes."
        );
    }
}
