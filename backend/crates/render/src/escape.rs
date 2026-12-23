//! Text as HTML holds it.

use std::borrow::Cow;

/// `text` with the characters HTML reads as markup written as entities; the text itself when it has none, as most has.
pub(crate) fn escape_html(text: &str) -> Cow<'_, str> {
    let Some(first) = text.bytes().position(|byte| entity(byte).is_some()) else {
        return Cow::Borrowed(text);
    };
    let mut out = String::with_capacity(text.len() + text.len() / 8 + 8);
    out.push_str(&text[..first]);
    push_escaped(&mut out, &text[first..]);
    Cow::Owned(out)
}

/// Writes [`escape_html`] of `text` at the end of `out`.
pub(crate) fn push_escaped(out: &mut String, text: &str) {
    push_replaced(out, text, entity);
}

/// An attribute's value: escaped, with its line breaks as `&#10;` and no carriage returns.
pub(crate) fn encode_attr_value(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + text.len() / 4);
    push_replaced(&mut out, text, |byte| match byte {
        b'\r' => Some(""),
        b'\n' => Some("&#10;"),
        _ => entity(byte),
    });
    out
}

fn entity(byte: u8) -> Option<&'static str> {
    match byte {
        b'&' => Some("&amp;"),
        b'<' => Some("&lt;"),
        b'>' => Some("&gt;"),
        b'"' => Some("&quot;"),
        _ => None,
    }
}

/// Copies `text` in runs, with `instead` of each byte that has one. Only ASCII bytes may have one, so a run always ends between
/// two characters.
fn push_replaced(out: &mut String, text: &str, instead: impl Fn(u8) -> Option<&'static str>) {
    let mut from = 0;
    for (at, byte) in text.bytes().enumerate() {
        if let Some(instead) = instead(byte) {
            out.push_str(&text[from..at]);
            out.push_str(instead);
            from = at + 1;
        }
    }
    out.push_str(&text[from..]);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_without_markup_is_not_copied() {
        assert!(matches!(escape_html("plain — text"), Cow::Borrowed(_)));
    }

    #[test]
    fn escapes_every_character_markup_is_made_of_and_nothing_twice() {
        assert_eq!(
            escape_html(r#"é<a href="x">&amp;</a>é"#),
            "é&lt;a href=&quot;x&quot;&gt;&amp;amp;&lt;/a&gt;é"
        );
    }

    #[test]
    fn an_attribute_keeps_its_lines_apart() {
        assert_eq!(
            encode_attr_value("a\r\n\"b\"\n"),
            "a&#10;&quot;b&quot;&#10;"
        );
    }
}
