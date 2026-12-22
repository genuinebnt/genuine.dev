//! Well-formed XML text, and the words of a parsed page.

use scraper::ElementRef;

fn escape(text: &str, in_attribute: bool) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' if in_attribute => out.push_str("&quot;"),
            // Control characters other than whitespace, and the two non-characters, are not allowed in XML 1.0.
            c if c.is_ascii_control() && !matches!(c, '\n' | '\t' | '\r') => {}
            '\u{fffe}' | '\u{ffff}' => {}
            c => out.push(c),
        }
    }
    out
}

pub(crate) fn escape_text(text: &str) -> String {
    escape(text, false)
}

pub(crate) fn escape_attribute(text: &str) -> String {
    escape(text, true)
}

/// The words in `element`, with every run of white space as one space.
pub(crate) fn plain_text(element: ElementRef<'_>) -> String {
    element
        .text()
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
