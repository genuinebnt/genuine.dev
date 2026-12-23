//! The last pass over a rendered page: whatever wrote a tag, a block of ours or raw HTML in the Markdown, only what is on
//! the lists here is still a tag when it leaves the renderer (ADR 2026-12-22-pages-hold-only-known-tags).
//!
//! It reads the finished HTML tag by tag and never copies one it did not understand: a tag with nothing to take out is passed
//! on, one with something taken out is written anew, and every other `<` becomes `&lt;`, so it is text in any browser. That
//! holds without knowing how the tags nest, because none on the list opens raw text a browser could read differently, but
//! for `<style>`, whose text may not hold a `<` or a character reference.

use std::sync::LazyLock;

use crate::address::{as_an_address, decode};
use crate::names::QuickSet;
use crate::svg::{self, Loads};
use crate::tag::{self, Tag};

/// The HTML a page may use. Nothing here runs code, opens a document inside the page or sends a form.
const ELEMENTS: [&str; 88] = [
    "a",
    "abbr",
    "address",
    "article",
    "aside",
    "audio",
    "b",
    "bdi",
    "bdo",
    "big",
    "blockquote",
    "br",
    "button",
    "caption",
    "center",
    "cite",
    "code",
    "col",
    "colgroup",
    "data",
    "dd",
    "del",
    "details",
    "dfn",
    "div",
    "dl",
    "dt",
    "em",
    "figcaption",
    "figure",
    "font",
    "footer",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "header",
    "hgroup",
    "hr",
    "i",
    "img",
    "input",
    "ins",
    "kbd",
    "label",
    "li",
    "main",
    "mark",
    "menu",
    "meter",
    "nav",
    "ol",
    "output",
    "p",
    "picture",
    "pre",
    "progress",
    "q",
    "rp",
    "rt",
    "ruby",
    "s",
    "samp",
    "section",
    "small",
    "source",
    "span",
    "strike",
    "strong",
    "sub",
    "summary",
    "sup",
    "table",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "time",
    "tr",
    "track",
    "tt",
    "u",
    "ul",
    "var",
    "video",
];

/// `wbr` and the attributes below have no address or script in them; those that do are judged in [`Verdict::of`].
const ATTRIBUTES: [&str; 56] = [
    "align",
    "alt",
    "autocomplete",
    "autoplay",
    "border",
    "cellpadding",
    "cellspacing",
    "checked",
    "cols",
    "colspan",
    "controls",
    "datetime",
    "decoding",
    "default",
    "dir",
    "disabled",
    "download",
    "encoding",
    "face",
    "fetchpriority",
    "for",
    "headers",
    "hidden",
    "high",
    "hreflang",
    "kind",
    "label",
    "loading",
    "loop",
    "low",
    "max",
    "maxlength",
    "media",
    "min",
    "muted",
    "name",
    "open",
    "optimum",
    "placeholder",
    "playsinline",
    "preload",
    "readonly",
    "referrerpolicy",
    "rel",
    "reversed",
    "rowspan",
    "scope",
    "size",
    "sizes",
    "span",
    "spellcheck",
    "srclang",
    "start",
    "step",
    "tabindex",
    "target",
];

const LINK_SCHEMES: [&str; 4] = ["http", "https", "mailto", "tel"];

/// Something the page may not have, in words for the author, and what to look for in the source to find it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Stopped {
    pub(crate) message: String,
    pub(crate) found_by: String,
}

/// `html` with only known tags and attributes left as such, and what was stopped, each thing once.
pub(crate) fn make_safe(html: &str) -> (String, Vec<Stopped>) {
    let mut out = String::with_capacity(html.len());
    let mut stopped: Vec<Stopped> = Vec::new();
    let mut stop = |message: String, found_by: String| {
        let stop = Stopped { message, found_by };
        if !stopped.contains(&stop) {
            stopped.push(stop);
        }
    };
    let mut rest = html;
    while let Some(start) = rest.find('<') {
        out.push_str(&rest[..start]);
        rest = &rest[start + 1..];
        if let Some(comment) = rest.strip_prefix("!--")
            && let Some(end) = comment.find("-->")
        {
            rest = &comment[end + "-->".len()..];
            continue;
        }
        let closing = rest.starts_with('/');
        let text = &rest[usize::from(closing)..];
        if !text.starts_with(|c: char| c.is_ascii_alphabetic()) {
            out.push_str("&lt;");
            continue;
        }
        let tag = tag::read(text);
        let Some(length) = tag.length else {
            // The rest of the page is one tag that never ends: no browser finds another in it.
            out.push_str(&format!("&lt;{}", rest.replace('<', "&lt;")));
            return (out, stopped);
        };
        let written = &text[..length];
        rest = &text[length..];
        if closing {
            if is_known(&tag.name) {
                out.push_str("</");
                out.push_str(&written[..tag.name.len()]);
                out.push('>');
            } else {
                show(&mut out, &format!("/{written}"));
            }
            continue;
        }
        if tag.name == "style"
            && let Some(length) = safe_stylesheet(rest)
        {
            out.push_str("<style>");
            out.push_str(&rest[..length]);
            rest = &rest[length..];
            continue;
        }
        if tag.name == "style" || !is_known(&tag.name) {
            stop(
                format!(
                    "`<{}>` is not allowed in a page, so it is shown as text",
                    tag.name
                ),
                format!("<{}", tag.name),
            );
            show(&mut out, written);
            continue;
        }
        write_tag(&tag, written, &mut out, &mut stop);
    }
    out.push_str(rest);
    (out, stopped)
}

/// Every tag a page may hold, in lower case as [`tag::read`] gives them.
static KNOWN: LazyLock<QuickSet<String>> = LazyLock::new(|| {
    (ELEMENTS.iter().chain(&["wbr", "style"]))
        .chain(svg::ALLOWED_ELEMENTS)
        .map(|element| element.to_ascii_lowercase())
        .collect()
});

/// The attributes that can neither load nor run anything, whatever their value.
static HARMLESS: LazyLock<QuickSet<&str>> = LazyLock::new(|| {
    (ATTRIBUTES.iter().chain(&["title", "value", "xmlns:xlink"]))
        .chain(&svg::STYLED_BY)
        .copied()
        .collect()
});

/// The attributes of a drawing, which may name a paint or a filter; in lower case.
static OF_DRAWINGS: LazyLock<QuickSet<String>> = LazyLock::new(|| {
    svg::ALLOWED_ATTRIBUTES
        .iter()
        .map(|name| name.to_ascii_lowercase())
        .collect()
});

fn is_known(element: &str) -> bool {
    KNOWN.contains(element)
}

/// A tag as the text the author typed.
fn show(out: &mut String, tag: &str) {
    out.push_str("&lt;");
    out.push_str(&tag.replace('<', "&lt;").replace('>', "&gt;"));
}

/// The length of a stylesheet up to its closing tag, when all of it is rules that load nothing.
fn safe_stylesheet(text: &str) -> Option<usize> {
    let end = text.find('<')?;
    let closes = text[end..]
        .get(.."</style>".len())
        .is_some_and(|tag| tag.eq_ignore_ascii_case("</style>"));
    (closes && svg::safe_css(&text[..end], Loads::FromThisSite)).then_some(end)
}

fn write_tag(
    tag: &Tag<'_>,
    written: &str,
    out: &mut String,
    stop: &mut impl FnMut(String, String),
) {
    let mut kept = Vec::with_capacity(tag.attributes.len());
    // Written so that every reader splits it alike.
    let mut plain = true;
    for attribute in &tag.attributes {
        let value = attribute.value.unwrap_or_default();
        plain &= attribute.value.is_none() || attribute.double_quoted && !value.contains('<');
        match Verdict::of(&tag.name, &attribute.name, value) {
            Verdict::Keep => kept.push(attribute),
            Verdict::Stop(message) => {
                let found_by = if attribute.name.ends_with("href") || attribute.name == "src" {
                    decode(value).into_owned()
                } else {
                    attribute.name.clone().into_owned()
                };
                stop(message, found_by);
            }
        }
    }
    out.push('<');
    if plain && kept.len() == tag.attributes.len() {
        out.push_str(written);
        return;
    }
    out.push_str(&written[..tag.name.len()]);
    for attribute in kept {
        out.push(' ');
        out.push_str(&attribute.name);
        if let Some(value) = attribute.value {
            out.push_str("=\"");
            for character in value.chars() {
                match character {
                    '"' => out.push_str("&quot;"),
                    '<' => out.push_str("&lt;"),
                    '>' => out.push_str("&gt;"),
                    _ => out.push(character),
                }
            }
            out.push('"');
        }
    }
    out.push_str(if tag.closes_itself { "/>" } else { ">" });
}

enum Verdict {
    Keep,
    Stop(String),
}

impl Verdict {
    fn of(element: &str, name: &str, value: &str) -> Self {
        let safe = match name {
            "href" | "xlink:href" if element == "a" => is_a_link(value),
            "href" | "xlink:href" => as_an_address(value).starts_with('#'),
            "src" | "poster" => is_a_link(value) || is_a_picture(value),
            "srcset" => value.split(',').all(is_a_link),
            "cite" => is_a_link(value),
            "style" => svg::safe_css(value, Loads::FromThisSite),
            "type" if element == "input" => matches!(
                as_an_address(value).as_str(),
                "checkbox" | "radio" | "range" | "search" | "text"
            ),
            "attributename" => svg::animatable(value),
            _ if HARMLESS.contains(name) || svg::is_a_label(name) => true,
            _ if OF_DRAWINGS.contains(name) => svg::safe_css_value(value, Loads::FromThisSite),
            _ => return Self::Stop(format!("`{name}` was taken out of a `<{element}>`")),
        };
        if safe {
            return Self::Keep;
        }
        Self::Stop(format!(
            "`{name}=\"{}\"` was taken out of a `<{element}>`: it could run or load something",
            value.chars().take(60).collect::<String>()
        ))
    }
}

/// An address of this site, or one of a scheme that only opens a page, a mail or a call.
fn is_a_link(value: &str) -> bool {
    let read = as_an_address(value);
    let before_path = read.split(['/', '?', '#']).next().unwrap_or_default();
    match before_path.split_once(':') {
        Some((scheme, _)) => LINK_SCHEMES.contains(&scheme),
        // A character reference that is not read here could spell the colon.
        None => !(before_path.contains('&') && before_path.contains(';')),
    }
}

fn is_a_picture(value: &str) -> bool {
    as_an_address(value).starts_with("data:image/")
}

#[cfg(test)]
mod tests;
