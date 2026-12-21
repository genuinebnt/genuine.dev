//! The small text format skills and prompt segments share: a front-matter block of `key: value` lines between two
//! `---` lines, then a body. Strict on purpose: an unknown key, a repeated key or a missing closing line is an error, so a
//! typo cannot silently do nothing.

use std::collections::BTreeMap;

use agent_core::hash::fnv1a;

/// A front-matter block split from its body.
pub(crate) struct Parts<'a> {
    pub(crate) fields: BTreeMap<String, String>,
    pub(crate) body: &'a str,
}

/// Why the block could not be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum BlockError {
    NoOpeningLine,
    NoClosingLine,
    BadLine(String),
    DuplicateKey(String),
}

/// Splits `text` into its front-matter fields and body.
pub(crate) fn split(text: &str) -> Result<Parts<'_>, BlockError> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut lines = text.split_inclusive('\n');
    let first = lines.next().ok_or(BlockError::NoOpeningLine)?;
    if first.trim_end() != "---" {
        return Err(BlockError::NoOpeningLine);
    }
    let mut consumed = first.len();
    let mut fields = BTreeMap::new();
    let mut last_key: Option<String> = None;
    for line in lines {
        consumed += line.len();
        let trimmed = line.trim_end();
        if trimmed == "---" {
            return Ok(Parts {
                fields,
                body: &text[consumed..],
            });
        }
        if trimmed.is_empty() {
            continue;
        }
        // An indented line continues the key above it, which is how a nested block such as `metadata:` is written.
        if line.starts_with([' ', '\t'])
            && let Some(last) = last_key.as_ref()
        {
            if let Some(value) = fields.get_mut(last) {
                value.push('\n');
                value.push_str(trimmed.trim_start());
            }
            continue;
        }
        let Some((key, value)) = trimmed.split_once(':') else {
            return Err(BlockError::BadLine(trimmed.to_owned()));
        };
        let key = key.trim().to_owned();
        last_key = Some(key.clone());
        if key.is_empty()
            || fields
                .insert(key.clone(), value.trim().to_owned())
                .is_some()
        {
            return Err(if key.is_empty() {
                BlockError::BadLine(trimmed.to_owned())
            } else {
                BlockError::DuplicateKey(key)
            });
        }
    }
    Err(BlockError::NoClosingLine)
}

/// `[a, b]` or `a, b` as a list of trimmed, non-empty items.
pub(crate) fn list(value: &str) -> Vec<String> {
    value
        .trim()
        .trim_start_matches('[')
        .trim_end_matches(']')
        .split(',')
        .map(|item| item.trim().trim_matches(['"', '\'']).to_owned())
        .filter(|item| !item.is_empty())
        .collect()
}

/// A version that follows the content: the same text gives the same version in every process, so a run can record
/// which one it saw and a rollback is choosing the earlier one.
pub(crate) fn version_of(text: &str) -> String {
    format!("{:016x}", fnv1a(text.as_bytes()))
}

/// Whether `name` is lower-case words joined by single hyphens, starting with a letter.
pub(crate) fn is_kebab(name: &str) -> bool {
    let mut previous_hyphen = true;
    for (index, ch) in name.chars().enumerate() {
        let ok = match ch {
            'a'..='z' => true,
            '0'..='9' => index > 0,
            '-' => !previous_hyphen && index > 0,
            _ => false,
        };
        if !ok {
            return false;
        }
        previous_hyphen = ch == '-';
    }
    !name.is_empty() && !name.ends_with('-')
}

/// A front-matter value without the double quotes that wrap it, with `\"` and `\\` unescaped. A value that is not wrapped is
/// returned as it is.
pub(crate) fn scalar(value: &str) -> String {
    let value = value.trim();
    let Some(inner) = value
        .strip_prefix('"')
        .and_then(|rest| rest.strip_suffix('"'))
    else {
        return value.to_owned();
    };
    let mut out = String::with_capacity(inner.len());
    let mut chars = inner.chars();
    while let Some(ch) = chars.next() {
        match (ch, chars.clone().next()) {
            ('\\', Some(next @ ('"' | '\\'))) => {
                out.push(next);
                chars.next();
            }
            _ => out.push(ch),
        }
    }
    out
}

/// `value` as a front-matter scalar another reader will take as one string: wrapped in quotes when it holds `: `, ` #`, or
/// starts with a character YAML reads as syntax.
pub(crate) fn quoted_if_needed(value: &str) -> String {
    let risky = value.contains(": ")
        || value.contains(" #")
        || value.ends_with(':')
        || value.starts_with([
            '"', '\'', '[', '{', '&', '*', '!', '|', '>', '%', '@', '`', '-', '?', '#',
        ]);
    if risky {
        format!("\"{}\"", value.replace('\\', "\\\\").replace('"', "\\\""))
    } else {
        value.to_owned()
    }
}
