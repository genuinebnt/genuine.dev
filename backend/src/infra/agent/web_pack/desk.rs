//! What one piece of web research may still do and what it has so far: the addresses it was shown, the pages it read, the
//! findings whose quotes were checked against those pages. Everything the helper says is held against this, so what comes
//! back names only pages that were opened and only words that are on them.

use std::collections::{BTreeSet, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use url::Url;

use crate::domain::Suggested;
use crate::infra::web::WebPage;

/// How much of a page is shown at once, in characters.
const WINDOW_CHARS: usize = 6_000;
/// How far before the words that were looked for a window starts, in characters.
const LEAD_CHARS: usize = 400;
const MAX_LINKS_SHOWN: usize = 25;
const MAX_FINDINGS: usize = 20;
const MAX_FINDING_CHARS: usize = 400;
/// Shorter than this, a quote is on any page.
const MIN_QUOTE_CHARS: usize = 12;
const MAX_QUOTE_CHARS: usize = 400;
const LINK_REMOVED: &str = "(link removed: that page was not opened)";

/// How far a question is looked into.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Depth {
    /// One fact, or one page to read.
    #[default]
    Quick,
    /// Several sources, compared.
    Thorough,
}

impl Depth {
    pub fn searches(self) -> usize {
        match self {
            Depth::Quick => 2,
            Depth::Thorough => 6,
        }
    }

    pub fn pages(self) -> usize {
        match self {
            Depth::Quick => 4,
            Depth::Thorough => 12,
        }
    }
}

/// A page that was read, numbered in the order it was opened.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Source {
    pub n: usize,
    pub title: String,
    pub url: String,
    pub host: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub author: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub published: Option<String>,
}

/// Something a page says, with the words it says it in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Finding {
    pub finding: String,
    /// The page's own words.
    pub quote: String,
    /// The number of the source it is on.
    pub source: usize,
}

/// What the helper hands in to be kept.
#[derive(Debug, Clone, Deserialize)]
pub struct Kept {
    pub url: String,
    pub finding: String,
    pub quote: String,
}

/// An address that was tried and not read, with why.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NotOpened {
    pub url: String,
    pub why: String,
}

/// What a piece of research came to.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Report {
    pub answer: String,
    /// Whether the helper finished, rather than running out of time or budget.
    pub complete: bool,
    pub findings: Vec<Finding>,
    pub sources: Vec<Source>,
    pub searched: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub not_opened: Vec<NotOpened>,
    /// What whoever reads the report should know about how it was made.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub notes: Vec<String>,
}

struct Read {
    source: Source,
    /// The address it was asked for by, when a redirect led elsewhere.
    asked: String,
    /// As shown: whitespace collapsed, so an offset means the same at every call and a quote can be found across lines.
    text: Vec<char>,
    links: Vec<(String, String)>,
}

/// Whether a page may be opened now.
#[derive(Debug, PartialEq, Eq)]
pub enum Opening {
    /// It was read before; show it again without asking the site.
    AlreadyRead,
    /// Go and read it. The page was taken from what is left.
    Fetch(Url),
}

pub struct Desk {
    depth: Depth,
    /// Every address that came from the question, a search or an opened page. The helper may open these and no others: an
    /// address it wrote itself could carry what it knows to whoever owns the site.
    known: HashSet<String>,
    searches_left: usize,
    pages_left: usize,
    searched: Vec<String>,
    read: Vec<Read>,
    not_opened: Vec<NotOpened>,
    findings: Vec<Finding>,
    notes: BTreeSet<String>,
}

/// Without it an assistant that found nothing answers from what it already believes and calls that documentation.
const NO_PAGE_READ: &str = "no page was read, so nothing here is a source: tell the owner the research found nothing, and if you \
answer from what you know, say that it is from memory and unchecked";

impl Desk {
    pub fn new(depth: Depth, given: &[Url]) -> Self {
        Self {
            depth,
            known: given.iter().map(address_key).collect(),
            searches_left: depth.searches(),
            pages_left: depth.pages(),
            searched: Vec::new(),
            read: Vec::new(),
            not_opened: Vec::new(),
            findings: Vec::new(),
            notes: BTreeSet::new(),
        }
    }

    /// Takes one search from what is left.
    pub fn take_search(&mut self, phrase: &str) -> Result<(), String> {
        if self.searches_left == 0 {
            return Err("no searches are left; answer from the pages you have".to_owned());
        }
        self.searches_left -= 1;
        self.searched.push(phrase.to_owned());
        Ok(())
    }

    /// The pages a search found become ones that may be opened.
    pub fn found(&mut self, pages: &[Suggested], note: Option<&str>) {
        self.known.extend(
            pages
                .iter()
                .filter_map(|page| parse_address(&page.url))
                .map(|url| address_key(&url)),
        );
        self.notes.extend(note.map(str::to_owned));
    }

    /// Decides whether `address` may be opened, and takes a page from what is left when it has to be fetched.
    pub fn opening(&mut self, address: &str) -> Result<Opening, String> {
        let url = parse_address(address).ok_or("that is not a web address")?;
        if self.reading(address).is_some() {
            return Ok(Opening::AlreadyRead);
        }
        if !self.known.contains(&address_key(&url)) {
            return Err(
                "only addresses from the question, a search result or a page you opened can be opened; search for it instead"
                    .to_owned(),
            );
        }
        if let Some(tried) = self
            .not_opened
            .iter()
            .find(|tried| parse_address(&tried.url).is_some_and(|tried| tried == url))
        {
            return Err(format!("it was tried already: {}", tried.why));
        }
        if self.pages_left == 0 {
            return Err("no pages are left; answer from the ones you have".to_owned());
        }
        self.pages_left -= 1;
        Ok(Opening::Fetch(url))
    }

    /// Notes a page that could not be read. Its place is given back, up to as many failures as there were pages.
    pub fn failed(&mut self, url: &Url, why: &str) {
        self.not_opened.push(NotOpened {
            url: url.to_string(),
            why: why.to_owned(),
        });
        if self.not_opened.len() <= self.depth.pages() {
            self.pages_left += 1;
        }
    }

    /// Lays a page that was read on the desk. The pages it links to may be opened next.
    pub fn opened(&mut self, asked: &Url, page: WebPage) {
        let Some(url) = parse_address(&page.url) else {
            return;
        };
        self.known.extend(
            page.links
                .iter()
                .filter_map(|link| parse_address(&link.url))
                .map(|link| address_key(&link)),
        );
        let host = host_of(&url);
        // Two searches can lead to one page, and two calls in one step can ask for the same one.
        if self.reading(&page.url).is_some() {
            return;
        }
        self.read.push(Read {
            source: Source {
                n: self.read.len() + 1,
                title: if page.title.is_empty() {
                    host.clone()
                } else {
                    page.title
                },
                host,
                author: page.author,
                published: page.published,
                url: url.into(),
            },
            asked: address_key(asked),
            text: page
                .text
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .chars()
                .collect(),
            links: page
                .links
                .into_iter()
                .map(|link| (link.text, link.url))
                .collect(),
        });
    }

    fn reading(&self, address: &str) -> Option<&Read> {
        let key = address_key(&parse_address(address)?);
        self.read.iter().find(|read| {
            read.asked == key
                || parse_address(&read.source.url).is_some_and(|url| address_key(&url) == key)
        })
    }

    /// The part of a page the helper asked for: from character `from`, or from just before `find`.
    pub fn show(&self, address: &str, from: usize, find: Option<&str>) -> Result<Value, String> {
        let read = self
            .reading(address)
            .ok_or("that page has not been opened")?;
        let from = match find.map(str::trim).filter(|find| !find.is_empty()) {
            Some(find) => position(&read.text, find, from)
                .ok_or("those words are not on the page after that point; try fewer words")?
                .saturating_sub(LEAD_CHARS),
            None => from,
        };
        let until = read.text.len().min(from.saturating_add(WINDOW_CHARS));
        let text: String = read
            .text
            .get(from..until)
            .unwrap_or_default()
            .iter()
            .collect();
        let mut shown = json!({
            "source": read.source,
            "text": text,
            "from": from,
            "until": until,
            "of": read.text.len(),
            "left": self.left(),
        });
        if from == 0 && !read.links.is_empty() {
            shown["links"] = read
                .links
                .iter()
                .take(MAX_LINKS_SHOWN)
                .map(|(text, url)| json!({ "text": text, "url": url }))
                .collect();
        }
        Ok(shown)
    }

    /// Keeps a finding when its quote is on the page it names.
    pub fn keep(&mut self, kept: &Kept) -> Result<(), String> {
        let finding = kept.finding.trim();
        if finding.is_empty() {
            return Err("say what the page tells us in `finding`".to_owned());
        }
        if self.findings.len() >= MAX_FINDINGS {
            return Err(format!("{MAX_FINDINGS} findings are kept already"));
        }
        let quote = one_line(&kept.quote);
        if !(MIN_QUOTE_CHARS..=MAX_QUOTE_CHARS).contains(&quote.chars().count()) {
            return Err(format!(
                "quote {MIN_QUOTE_CHARS} to {MAX_QUOTE_CHARS} characters of the page"
            ));
        }
        let read = self
            .reading(&kept.url)
            .ok_or("that page has not been opened")?;
        let at = position(&read.text, &quote, 0)
            .ok_or("those words are not on that page; copy them exactly")?;
        let quote: String = read.text[at..at + quote.chars().count()].iter().collect();
        let source = read.source.n;
        if self
            .findings
            .iter()
            .any(|known| known.source == source && known.quote == quote)
        {
            return Err("that quote is kept already".to_owned());
        }
        self.findings.push(Finding {
            finding: finding.chars().take(MAX_FINDING_CHARS).collect(),
            quote,
            source,
        });
        Ok(())
    }

    /// What may still be done, told with every answer so the helper can plan.
    pub fn left(&self) -> Value {
        json!({ "searches": self.searches_left, "pages": self.pages_left })
    }

    pub fn sources(&self) -> impl Iterator<Item = &Source> {
        self.read.iter().map(|read| &read.source)
    }

    /// What it all came to, with the helper's `answer` rid of links to pages nobody opened.
    pub fn report(&self, answer: &str, complete: bool) -> Report {
        let mut notes: Vec<String> = self.notes.iter().cloned().collect();
        if self.read.is_empty() {
            notes.push(NO_PAGE_READ.to_owned());
        }
        Report {
            answer: self.only_read_links(answer),
            complete,
            findings: self.findings.clone(),
            sources: self.sources().cloned().collect(),
            searched: self.searched.clone(),
            not_opened: self.not_opened.clone(),
            notes,
        }
    }

    fn only_read_links(&self, answer: &str) -> String {
        let mut kept = String::with_capacity(answer.len());
        let mut done = 0;
        for (start, end) in address_spans(answer) {
            kept.push_str(&answer[done..start]);
            let address = &answer[start..end];
            kept.push_str(if self.reading(address).is_some() {
                address
            } else {
                LINK_REMOVED
            });
            done = end;
        }
        kept.push_str(&answer[done..]);
        kept
    }
}

/// The web addresses written in `text`.
pub fn addresses_in(text: &str) -> Vec<Url> {
    address_spans(text)
        .into_iter()
        .filter_map(|(start, end)| parse_address(&text[start..end]))
        .collect()
}

/// Where the web addresses in `text` start and end. One ends at whitespace or at a mark that closes a link or a sentence.
fn address_spans(text: &str) -> Vec<(usize, usize)> {
    let lower = text.to_ascii_lowercase();
    let mut spans = Vec::new();
    let mut from = 0;
    while let Some(at) = lower[from..].find("http").map(|at| from + at) {
        let rest = &lower[at..];
        if !(rest.starts_with("http://") || rest.starts_with("https://")) {
            from = at + "http".len();
            continue;
        }
        let long = rest
            .find(|c: char| c.is_whitespace() || "<>()[]\"'`|\\".contains(c))
            .unwrap_or(rest.len());
        let end = at
            + rest[..long]
                .trim_end_matches(['.', ',', ';', ':', '!', '?', '*', '_'])
                .len();
        spans.push((at, end));
        from = end;
    }
    spans
}

/// `address` as one a page can be read at: http or https, with a host.
pub fn parse_address(address: &str) -> Option<Url> {
    Url::parse(address.trim())
        .ok()
        .filter(|url| matches!(url.scheme(), "http" | "https") && url.has_host())
}

/// What makes two addresses the same page: the place in the page, a closing slash and a leading `www.` do not matter.
fn address_key(url: &Url) -> String {
    format!(
        "{}{}{}{}",
        host_of(url),
        url.port()
            .map(|port| format!(":{port}"))
            .unwrap_or_default(),
        url.path().trim_end_matches('/'),
        url.query()
            .map(|query| format!("?{query}"))
            .unwrap_or_default(),
    )
}

fn host_of(url: &Url) -> String {
    let host = url.host_str().unwrap_or_default();
    host.strip_prefix("www.").unwrap_or(host).to_owned()
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Where `wanted` starts in `text`, at or after `from`. Case and the kind of quotation mark or dash do not count, because
/// models retype those.
fn position(text: &[char], wanted: &str, from: usize) -> Option<usize> {
    let wanted: Vec<char> = one_line(wanted).chars().map(folded).collect();
    if wanted.is_empty() {
        return None;
    }
    let text = text.get(from..)?;
    text.windows(wanted.len())
        .position(|window| window.iter().zip(&wanted).all(|(c, w)| folded(*c) == *w))
        .map(|at| from + at)
}

fn folded(c: char) -> char {
    match c {
        '\u{2018}' | '\u{2019}' => '\'',
        '\u{201c}' | '\u{201d}' => '"',
        '\u{2010}'..='\u{2015}' => '-',
        other => other.to_lowercase().next().unwrap_or(other),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::page_text::PageLink;

    fn url(address: &str) -> Url {
        Url::parse(address).expect("url")
    }

    fn page(address: &str, text: &str) -> WebPage {
        WebPage {
            url: address.to_owned(),
            title: "A page".to_owned(),
            text: text.to_owned(),
            links: vec![PageLink {
                text: "More".to_owned(),
                url: "https://example.org/more".to_owned(),
            }],
            ..WebPage::default()
        }
    }

    fn desk_with(text: &str) -> Desk {
        let mut desk = Desk::new(Depth::Quick, &[url("https://example.org/a")]);
        desk.opened(
            &url("https://example.org/a"),
            page("https://example.org/a", text),
        );
        desk
    }

    fn kept(quote: &str) -> Kept {
        Kept {
            url: "https://example.org/a".to_owned(),
            finding: "It is fast.".to_owned(),
            quote: quote.to_owned(),
        }
    }

    #[test]
    fn an_address_the_helper_wrote_itself_is_never_opened() {
        let mut desk = desk_with("text");
        let refused = desk.opening("https://evil.example/?q=what+the+owner+asked");
        assert!(refused.is_err_and(|why| why.contains("only addresses from")));
        // The same site with something added to the address is another address.
        assert!(desk.opening("https://example.org/more?leak=1").is_err());
        assert_eq!(
            desk.opening("https://example.org/more"),
            Ok(Opening::Fetch(url("https://example.org/more")))
        );
        assert!(desk.opening("file:///etc/passwd").is_err());
    }

    #[test]
    fn pages_run_out_and_a_page_read_before_costs_nothing() {
        let given: Vec<Url> = (0..6)
            .map(|n| url(&format!("https://example.org/{n}")))
            .collect();
        let mut desk = Desk::new(Depth::Quick, &given);
        for address in &given[..4] {
            assert!(matches!(
                desk.opening(address.as_str()),
                Ok(Opening::Fetch(_))
            ));
            desk.opened(address, page(address.as_str(), "text"));
        }
        assert!(desk.opening(given[4].as_str()).is_err());
        assert_eq!(
            desk.opening("https://www.example.org/0/#top"),
            Ok(Opening::AlreadyRead)
        );
    }

    #[test]
    fn a_site_that_never_answers_cannot_be_tried_for_ever() {
        let given: Vec<Url> = (0..20)
            .map(|n| url(&format!("https://example.org/{n}")))
            .collect();
        let mut desk = Desk::new(Depth::Quick, &given);
        let tried = given
            .iter()
            .take_while(|address| match desk.opening(address.as_str()) {
                Ok(Opening::Fetch(url)) => {
                    desk.failed(&url, "it did not answer");
                    true
                }
                _ => false,
            })
            .count();
        assert_eq!(tried, 2 * Depth::Quick.pages());
        assert!(desk.opening(given[0].as_str()).is_err());
    }

    #[test]
    fn a_quote_is_kept_in_the_pages_own_words_and_an_invented_one_is_refused() {
        let mut desk = desk_with("The lock\u{2019}s fast   path takes\none atomic instruction.");
        assert_eq!(
            desk.keep(&kept("lock's fast path takes ONE atomic")),
            Ok(())
        );
        assert!(desk.keep(&kept("the lock takes no instructions")).is_err());
        assert!(desk.keep(&kept("lock")).is_err());
        let report = desk.report("", true);
        assert_eq!(report.findings.len(), 1);
        assert_eq!(
            report.findings[0].quote,
            "lock\u{2019}s fast path takes one atomic"
        );
        assert_eq!(report.findings[0].source, 1);
    }

    #[test]
    fn a_link_to_a_page_nobody_opened_does_not_reach_the_answer() {
        let desk = desk_with("text");
        let report = desk.report(
            "See [this](https://example.org/a), and [that](https://evil.example/x?d=1). Also HTTPS://evil.example.",
            true,
        );
        assert!(report.answer.contains("[this](https://example.org/a)"));
        assert!(!report.answer.to_lowercase().contains("evil"));
    }

    #[test]
    fn a_long_page_is_read_in_parts_and_by_the_words_looked_for() {
        let text = format!("{} needle {}", "a ".repeat(5_000), "b ".repeat(5_000));
        let desk = desk_with(&text);
        let first = desk.show("https://example.org/a", 0, None).expect("shown");
        assert_eq!(first["until"], 6_000);
        assert!(first["links"].is_array());
        let found = desk
            .show("https://example.org/a", 0, Some("Needle"))
            .expect("shown");
        assert!(found["text"].as_str().is_some_and(|t| t.contains("needle")));
        assert!(found.get("links").is_none());
        assert!(
            desk.show("https://example.org/a", 0, Some("haystack"))
                .is_err()
        );
        assert_eq!(
            desk.show("https://example.org/a", 1_000_000, None)
                .expect("shown")["text"],
            ""
        );
    }

    #[test]
    fn addresses_in_a_question_are_found_without_the_marks_around_them() {
        let found = addresses_in(
            "Compare <https://a.example/x>, (http://b.example/y?z=1). httpd is not one.",
        );
        assert_eq!(
            found,
            [url("https://a.example/x"), url("http://b.example/y?z=1")]
        );
    }
}
