//! The words of a web page, as a person reading it would meet them: the article's text with scripts, styles and
//! page furniture (navigation, footers) left out. Used to check a claim against the page it cites, and to read a page the
//! assistant's research opened.

use scraper::{ElementRef, Html, Node, Selector};
use url::Url;

use super::reference_lookup::tidy;

/// Elements whose text is not the page's prose.
const NOT_PROSE: &[&str] = &[
    "script", "style", "noscript", "template", "svg", "head", "nav", "footer", "aside", "form",
    "button", "select",
];

/// The most links a page gives; the first ones of a page's body are the ones its text is about.
const MAX_LINKS: usize = 40;

/// What a page says about itself, its words, and where its words point.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PageRead {
    pub title: String,
    pub author: String,
    /// The day it was published, as the page states it (`2026-03-01`), when it does.
    pub published: Option<String>,
    pub text: String,
    pub links: Vec<PageLink>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageLink {
    pub text: String,
    pub url: String,
}

/// Reads a whole page found at `address`.
pub fn read_page(html: &str, address: &Url) -> PageRead {
    let document = Html::parse_document(html);
    let mut lines = vec![String::new()];
    let mut links = Vec::new();
    collect(document.root_element(), &mut lines, &mut |link| {
        links.extend(link_of(link, address));
    });
    let mut kept: Vec<PageLink> = Vec::new();
    for link in links {
        if kept.len() < MAX_LINKS && !kept.iter().any(|seen| seen.url == link.url) {
            kept.push(link);
        }
    }
    PageRead {
        title: meta(&document, r#"meta[property="og:title"]"#)
            .or_else(|| {
                let title = Selector::parse("title").ok()?;
                said(document.select(&title).next()?.text().collect::<String>())
            })
            .unwrap_or_default(),
        author: meta(&document, r#"meta[name="author"]"#).unwrap_or_default(),
        published: published(&document),
        text: joined(&lines),
        links: kept,
    }
}

fn said(text: impl AsRef<str>) -> Option<String> {
    Some(tidy(text.as_ref())).filter(|text| !text.is_empty())
}

fn meta(document: &Html, selector: &str) -> Option<String> {
    let selector = Selector::parse(selector).ok()?;
    said(document.select(&selector).next()?.value().attr("content")?)
}

fn published(document: &Html) -> Option<String> {
    let stated = meta(
        document,
        r#"meta[property="article:published_time"], meta[name="date"], meta[name="citation_publication_date"]"#,
    )
    .or_else(|| {
        let time = Selector::parse("time[datetime]").ok()?;
        said(document.select(&time).next()?.value().attr("datetime")?)
    })?;
    let day: String = stated
        .chars()
        .take(10)
        .collect::<String>()
        .replace('/', "-");
    let is_a_day = day.len() == 10
        && day.char_indices().all(|(index, c)| match index {
            4 | 7 => c == '-',
            _ => c.is_ascii_digit(),
        });
    is_a_day.then_some(day)
}

/// A link of the page as a full address. One without words, or to a place on the same page, says nothing about what it is.
fn link_of(link: ElementRef<'_>, address: &Url) -> Option<PageLink> {
    let mut url = address.join(link.value().attr("href")?).ok()?;
    url.set_fragment(None);
    let text = said(link.text().collect::<String>())?;
    let worth_following = matches!(url.scheme(), "http" | "https") && url != *address;
    worth_following.then(|| PageLink {
        text: text.chars().take(120).collect(),
        url: url.into(),
    })
}

/// The visible text of `html`, one block per line, spaces collapsed.
pub fn readable_text(html: &str) -> String {
    let document = Html::parse_document(html);
    let mut lines = vec![String::new()];
    collect(document.root_element(), &mut lines, &mut |_| {});
    joined(&lines)
}

fn joined(lines: &[String]) -> String {
    lines
        .iter()
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Whether the page marks the element as not shown. Words a reader never sees are where instructions meant for a model hide,
/// and they are not what the page says.
fn hidden(element: ElementRef<'_>) -> bool {
    let value = element.value();
    value.attr("hidden").is_some()
        || value.attr("aria-hidden") == Some("true")
        || value.attr("style").is_some_and(|style| {
            style.split(';').any(|rule| {
                let (name, set) = rule.split_once(':').unwrap_or_default();
                matches!(
                    (name.trim(), set.trim()),
                    ("display", "none") | ("visibility", "hidden") | ("font-size", "0" | "0px")
                )
            })
        })
}

fn collect<'a>(
    element: ElementRef<'a>,
    lines: &mut Vec<String>,
    on_link: &mut dyn FnMut(ElementRef<'a>),
) {
    if NOT_PROSE.contains(&element.value().name()) || hidden(element) {
        return;
    }
    if element.value().name() == "a" {
        on_link(element);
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
                    collect(child_element, lines, on_link);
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

    #[test]
    fn words_a_reader_never_sees_are_left_out() {
        let html = "<p>Shown.</p><p hidden>one</p><div style='display: none'>two</div><span aria-hidden=\"true\">three</span>\
            <p style=\"color:#fff; font-size: 0\">four</p><!-- five -->";
        assert_eq!(readable_text(html), "Shown.");
        assert_eq!(
            readable_text("<p style='font-size:0.9em'>Small</p>"),
            "Small"
        );
    }

    #[test]
    fn a_page_gives_its_title_day_and_the_links_of_its_article_as_full_addresses() {
        let html = "<html><head><title>Queues | Site</title><meta property=\"og:title\" content=\"Queues\">\
            <meta property=\"article:published_time\" content=\"2026-03-01T10:00:00Z\"></head><body>\
            <nav><a href=\"/home\">Home</a></nav><p>See <a href=\"../spec#s2\">the spec</a>, <a href=\"/a/spec\">again</a>, \
            <a href=\"#top\">up</a>, <a href=\"javascript:x()\">run</a> and <a href=\"https://other.example/x\">another</a>.</p></body></html>";
        let page = read_page(html, &Url::parse("https://example.org/a/b/post").unwrap());
        assert_eq!(page.title, "Queues");
        assert_eq!(page.published.as_deref(), Some("2026-03-01"));
        let links: Vec<&str> = page.links.iter().map(|link| link.url.as_str()).collect();
        assert_eq!(
            links,
            ["https://example.org/a/spec", "https://other.example/x"]
        );
    }
}
