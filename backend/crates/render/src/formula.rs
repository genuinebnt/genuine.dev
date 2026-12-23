//! `$…$` and `$$…$$` in a sentence: which dollars make a formula, shared by the renderer and the editor's codec.
//!
//! The Markdown parser finds formulas, so one keeps the backslashes and underscores Markdown would take from it. It leaves prices
//! alone (`$5 and $10`), but not words that hold dollars, such as `$argon2id$v=19$…` or `$HOME:$PATH`.

use std::ops::Range;

use comrak::nodes::{AstNode, LineColumn, NodeMath, NodeValue};
use comrak::{Arena, Options, parse_document};

/// Each pass settles the first false formula of every paragraph. One with more than this many keeps what stands between
/// the rest as plain words.
const MAX_PASSES: usize = 32;

/// Parses `markdown` with formulas. Dollars that belong to words are read as if they were escaped, so what stands between
/// them is still Markdown.
pub(crate) fn parse<'a>(
    arena: &'a Arena<'a>,
    markdown: &str,
    options: &Options<'_>,
) -> &'a AstNode<'a> {
    let mut options = options.clone();
    options.extension.math_dollars = true;
    let mut source = markdown.to_owned();
    for _ in 0..MAX_PASSES {
        let root = parse_document(arena, &source, &options);
        let words = dollars_of_words(root, &source);
        if words.is_empty() {
            return root;
        }
        for at in words.into_iter().rev() {
            source.insert(at, '\\');
        }
    }
    let root = parse_document(arena, &source, &options);
    for node in root.descendants().filter(|node| is_words(node)) {
        let text = node.data().value.clone();
        if let NodeValue::Math(math) = text {
            node.data_mut().value = NodeValue::Text(source_of(&math).into());
        }
    }
    root
}

/// The formula as it is written, dollars included.
pub(crate) fn source_of(math: &NodeMath) -> String {
    let dollars = if math.display_math { "$$" } else { "$" };
    format!("{dollars}{}{dollars}", math.literal)
}

/// Where the dollars stand in `source` that each paragraph's first false formula turns into plain text, in order: its own
/// opening one, and the lone ones before it, which would otherwise look past it for a partner. Only the first formula: the
/// parser paired what follows it from the wrong dollar on.
fn dollars_of_words<'a>(root: &'a AstNode<'a>, source: &str) -> Vec<usize> {
    let mut line_starts = vec![0];
    line_starts.extend(source.match_indices('\n').map(|(at, _)| at + 1));
    let offset = |place: LineColumn| {
        Some(line_starts.get(place.line.checked_sub(1)?)? + place.column.checked_sub(1)?)
    };
    let mut dollars = Vec::new();
    for block in root
        .descendants()
        .filter(|node| node.data().value.contains_inlines())
    {
        let Some(words) = block.descendants().find(|node| is_words(node)) else {
            continue;
        };
        let place = |node: &'a AstNode<'a>| {
            let place = node.data().sourcepos;
            Some((offset(place.start)?, offset(place.end)?))
        };
        let (Some((from, _)), Some((opening, _))) = (place(block), place(words)) else {
            continue;
        };
        if source.as_bytes().get(opening) != Some(&b'$') {
            continue;
        }
        let whole: Vec<(usize, usize)> = block
            .descendants()
            .filter(|node| keeps_its_dollars(&node.data().value))
            .filter_map(place)
            .collect();
        let lone = source[from..opening]
            .match_indices('$')
            .map(|(at, _)| from + at)
            .filter(|&at| !is_escaped(source, at))
            .filter(|&at| {
                !whole
                    .iter()
                    .any(|&(start, end)| (start..=end).contains(&at))
            });
        dollars.extend(lone);
        dollars.push(opening);
        if matches!(&words.data().value, NodeValue::Math(math) if math.display_math) {
            dollars.push(opening + 1);
        }
    }
    dollars.sort_unstable();
    dollars.dedup();
    dollars
}

/// Whether a backslash that is not itself escaped stands before `at`.
fn is_escaped(source: &str, at: usize) -> bool {
    let backslashes = source.as_bytes()[..at]
        .iter()
        .rev()
        .take_while(|&&byte| byte == b'\\')
        .count();
    backslashes % 2 == 1
}

/// Whether a dollar inside this is no opening dollar of a formula, and a backslash before it would show.
fn keeps_its_dollars(value: &NodeValue) -> bool {
    matches!(
        value,
        NodeValue::Math(_)
            | NodeValue::Code(_)
            | NodeValue::HtmlInline(_)
            | NodeValue::Link(_)
            | NodeValue::WikiLink(_)
    )
}

/// Whether TeX could not hold this: a backtick belongs to a code span, and `<br>` ends a line of a table cell.
fn is_no_tex(inner: &str) -> bool {
    inner.contains('`') || inner.contains("<br>")
}

/// A pair of dollars is not a formula when it touches a letter or a digit, or when it holds what TeX cannot.
fn is_words<'a>(node: &'a AstNode<'a>) -> bool {
    let NodeValue::Math(math) = &node.data().value else {
        return false;
    };
    let touches = |neighbour: Option<&'a AstNode<'a>>, edge: fn(&str) -> Option<char>| {
        neighbour.is_some_and(|node| match &node.data().value {
            NodeValue::Text(text) => edge(text).is_some_and(char::is_alphanumeric),
            _ => false,
        })
    };
    is_no_tex(&math.literal)
        || !math.display_math
            && (touches(node.previous_sibling(), |text| text.chars().next_back())
                || touches(node.next_sibling(), |text| text.chars().next()))
}

/// How long the formula is that begins at the start of `text`, dollars included, by the parser's rules; `before` is the
/// character ahead of it and `after` the one behind the text. For the editor's writer, which must leave a formula as it was typed.
pub(crate) fn length_at_start(
    before: Option<char>,
    text: &str,
    after: Option<char>,
) -> Option<usize> {
    let dollars = text.bytes().take_while(|&byte| byte == b'$').count();
    let inner = &text[dollars..];
    let end = match dollars {
        1 if !before.is_some_and(char::is_alphanumeric) => inline_end(inner, after)?,
        2 => display_end(inner)?,
        _ => return None,
    };
    (!is_no_tex(&inner[..end])).then_some(end + 2 * dollars)
}

/// Where the formulas stand in a stretch of the editor's text, dollars included: what the writer would keep as one, so the
/// editor draws exactly what the page will.
pub fn formulas_in(text: &str) -> Vec<Range<usize>> {
    let mut formulas = Vec::new();
    let mut at = 0;
    while let Some(next) = text[at..].find('$') {
        at += next;
        let before = text[..at].chars().next_back();
        match length_at_start(before, &text[at..], None) {
            Some(length) => {
                formulas.push(at..at + length);
                at += length;
            }
            None => at += text[at..].bytes().take_while(|&byte| byte == b'$').count(),
        }
    }
    formulas
}

fn display_end(inner: &str) -> Option<usize> {
    let mut escaped = false;
    inner.char_indices().find_map(|(at, ch)| {
        let closes = !escaped && inner[at..].starts_with("$$");
        escaped = ch == '\\' && !escaped;
        closes.then_some(at)
    })
}

fn inline_end(inner: &str, after: Option<char>) -> Option<usize> {
    let mut escaped = false;
    let mut previous = None;
    for (at, ch) in inner.char_indices() {
        if ch == '$' && !escaped {
            let after = inner[at + 1..].chars().next().or(after);
            let closes = previous.is_some_and(|c: char| !c.is_ascii_whitespace())
                && !after.is_some_and(char::is_alphanumeric);
            return closes.then_some(at);
        }
        if previous.is_none() && ch.is_ascii_whitespace() {
            return None;
        }
        // As the parser has it: a backslash that is itself escaped does not escape the dollar after it.
        escaped = ch == '\\' && !escaped;
        previous = Some(ch);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::formulas_in;

    #[test]
    fn finds_each_formula_and_leaves_prices_and_variables() {
        let found = |text: &'static str| -> Vec<&str> {
            formulas_in(text).into_iter().map(|at| &text[at]).collect()
        };
        assert_eq!(
            found(r"Of $n$ keys, $\log_{367} n$ é $$a^2$$."),
            ["$n$", r"$\log_{367} n$", "$$a^2$$"]
        );
        assert_eq!(found("It costs $5 and $10, or US$5$."), [""; 0]);
        assert_eq!(found("$HOME:$PATH then $x$"), ["$x$"]);
        assert_eq!(found(r"$5\$$ and $a`b$"), [r"$5\$$"]);
        assert_eq!(found(r"$a\\$ b$"), [r"$a\\$"]);
        assert_eq!(found(r"$$a\$$ b$$"), [r"$$a\$$ b$$"]);
    }
}
