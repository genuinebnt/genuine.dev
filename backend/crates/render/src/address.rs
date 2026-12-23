//! An attribute value as a browser reads it, for the checks that must not be fooled by how an address is spelled.

use std::borrow::Cow;

/// `value` with its character references decoded, the way HTML decodes an attribute before anything reads it.
pub(crate) fn decode(value: &str) -> Cow<'_, str> {
    if !value.contains('&') {
        return Cow::Borrowed(value);
    }
    let mut out = String::with_capacity(value.len());
    let mut rest = value;
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        let (decoded, length) = reference(&rest[at..]).unwrap_or(('&', 1));
        out.push(decoded);
        rest = &rest[at + length..];
    }
    out.push_str(rest);
    Cow::Owned(out)
}

/// [`decode`]d, then with spaces and control characters gone, lower case, and backslashes as slashes: how a browser
/// reads an address.
pub(crate) fn as_an_address(value: &str) -> String {
    decode(value)
        .chars()
        .filter(|c| !c.is_whitespace() && !c.is_control())
        .map(|c| {
            if c == '\\' {
                '/'
            } else {
                c.to_ascii_lowercase()
            }
        })
        .collect()
}

/// The character reference at the start of `text` and its length. Numbers need no `;`; of the named ones, only those that
/// could spell a scheme or an address are read, since no name stands for a letter.
fn reference(text: &str) -> Option<(char, usize)> {
    const NAMED: [(&str, char); 14] = [
        ("amp;", '&'),
        ("apos;", '\''),
        ("bsol;", '\\'),
        ("colon;", ':'),
        ("gt;", '>'),
        ("lpar;", '('),
        ("lt;", '<'),
        ("newline;", '\n'),
        ("NewLine;", '\n'),
        ("num;", '#'),
        ("period;", '.'),
        ("quot;", '"'),
        ("sol;", '/'),
        ("Tab;", '\t'),
    ];
    let body = text.strip_prefix('&')?;
    if let Some(number) = body.strip_prefix('#') {
        let (digits, radix, prefix) = match number.strip_prefix(['x', 'X']) {
            Some(hex) => (hex, 16, 3),
            None => (number, 10, 2),
        };
        let count = digits.chars().take_while(|c| c.is_digit(radix)).count();
        if count == 0 {
            return None;
        }
        let code = u32::from_str_radix(&digits[..count], radix).unwrap_or(u32::MAX);
        let semicolon = usize::from(digits[count..].starts_with(';'));
        let decoded = char::from_u32(code).unwrap_or(char::REPLACEMENT_CHARACTER);
        return Some((decoded, prefix + count + semicolon));
    }
    NAMED
        .iter()
        .find(|(name, _)| body.starts_with(name))
        .map(|(name, decoded)| (*decoded, name.len() + 1))
}
