//! One HTML tag read the way HTML splits it: names end at space, `/`, `=` or `>`, and only a quoted value may hold them.

use std::borrow::Cow;

/// A tag as it was written.
pub(crate) struct Tag<'a> {
    /// Lower case: HTML does not tell cases apart.
    pub(crate) name: Cow<'a, str>,
    /// In order, a repeated name included; the browser takes the first.
    pub(crate) attributes: Vec<Attribute<'a>>,
    pub(crate) closes_itself: bool,
    /// Its length up to and including the `>`; `None` when the text ends first.
    pub(crate) length: Option<usize>,
}

pub(crate) struct Attribute<'a> {
    /// Lower case.
    pub(crate) name: Cow<'a, str>,
    /// As written: character references are not decoded.
    pub(crate) value: Option<&'a str>,
    pub(crate) double_quoted: bool,
}

/// The tag that starts at `text`, just past its `<` (or `</`).
pub(crate) fn read(text: &str) -> Tag<'_> {
    let ends_name = |c: char| c.is_ascii_whitespace() || c == '/' || c == '>';
    let name_end = text.find(ends_name).unwrap_or(text.len());
    let mut tag = Tag {
        name: lower_case(&text[..name_end]),
        attributes: Vec::new(),
        closes_itself: false,
        length: None,
    };
    let mut at = &text[name_end..];
    loop {
        let before = at;
        at = at.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == '/');
        if at.starts_with('>') {
            tag.closes_itself = before[..before.len() - at.len()].ends_with('/');
            tag.length = Some(text.len() - at.len() + 1);
            return tag;
        }
        if at.is_empty() {
            return tag;
        }
        // A leading `=` belongs to the name.
        let first = at.chars().next().map_or(0, char::len_utf8);
        let length = at[first..]
            .find(|c: char| ends_name(c) || c == '=')
            .map_or(at.len(), |found| found + first);
        let name = lower_case(&at[..length]);
        at = at[length..].trim_start_matches(|c: char| c.is_ascii_whitespace());
        let mut value = None;
        let mut double_quoted = false;
        if let Some(after) = at.strip_prefix('=') {
            let after = after.trim_start_matches(|c: char| c.is_ascii_whitespace());
            match after.chars().next() {
                Some(quote @ ('"' | '\'')) => {
                    let close = after[1..].find(quote);
                    double_quoted = quote == '"';
                    value = Some(&after[1..close.map_or(after.len(), |found| found + 1)]);
                    at = close.map_or("", |found| &after[found + 2..]);
                }
                _ => {
                    let length = after
                        .find(|c: char| c.is_ascii_whitespace() || c == '>')
                        .unwrap_or(after.len());
                    value = Some(&after[..length]);
                    at = &after[length..];
                }
            }
        }
        tag.attributes.push(Attribute {
            name,
            value,
            double_quoted,
        });
    }
}

/// `name` in lower case, which it nearly always is already.
fn lower_case(name: &str) -> Cow<'_, str> {
    if name.bytes().any(|byte| byte.is_ascii_uppercase()) {
        Cow::Owned(name.to_ascii_lowercase())
    } else {
        Cow::Borrowed(name)
    }
}
