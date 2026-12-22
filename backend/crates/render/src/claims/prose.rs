//! Reading a Markdown draft as the paragraphs a person would read, without rendering it.
//!
//! Code fences, directive bodies that are not prose (SVG, Mermaid, math), headings and tables are left out; list items and
//! quotes each become their own paragraph; links become their text plus an address kept on the side.

/// One paragraph of prose: plain text, and the addresses it links to with the character offset where each link begins.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Paragraph {
    /// 1-based line the paragraph starts on.
    pub line: usize,
    pub text: String,
    /// `(offset in text counted in chars, address)`; a wikilink's address is `[[slug]]`.
    pub links: Vec<(usize, String)>,
    /// The paragraph sits in a `>` quote.
    pub quoted: bool,
}

/// Directive bodies that are data, not prose.
const NON_PROSE_DIRECTIVES: [&str; 7] = [
    "svg", "safe-svg", "mermaid", "math", "diagram", "codebase", "matrix",
];

pub(super) fn paragraphs(markdown: &str) -> Vec<Paragraph> {
    let mut found = Vec::new();
    let mut open: Option<(usize, bool, Vec<&str>)> = None;
    let mut fence: Option<char> = None;
    let mut skip_depth = 0usize;
    let mut directive_depth = 0usize;
    let mut skip_from_depth: Option<usize> = None;

    let mut flush = |open: &mut Option<(usize, bool, Vec<&str>)>| {
        if let Some((line, quoted, lines)) = open.take() {
            let (text, links) = plain_text(&lines.join(" "));
            if !text.trim().is_empty() {
                found.push(Paragraph {
                    line,
                    text,
                    links,
                    quoted,
                });
            }
        }
    };

    let mut lines = markdown.lines().enumerate().peekable();
    if markdown.starts_with("---") {
        // Front matter is metadata, not prose.
        lines.next();
        for (_, line) in lines.by_ref() {
            if line.trim() == "---" {
                break;
            }
        }
    }
    for (index, raw) in lines {
        let number = index + 1;
        let trimmed = raw.trim();
        if let Some(marker) = fence {
            if trimmed.starts_with(&marker.to_string().repeat(3)) {
                fence = None;
            }
            continue;
        }
        if let Some(marker) = fence_marker(trimmed) {
            flush(&mut open);
            fence = Some(marker);
            continue;
        }
        if let Some(rest) = trimmed.strip_prefix(":::") {
            flush(&mut open);
            let name = rest
                .trim_start_matches(':')
                .split_whitespace()
                .next()
                .unwrap_or("");
            if name.is_empty() {
                directive_depth = directive_depth.saturating_sub(1);
                if skip_from_depth == Some(directive_depth) {
                    skip_from_depth = None;
                    skip_depth = 0;
                }
            } else {
                if skip_from_depth.is_none() && NON_PROSE_DIRECTIVES.contains(&name) {
                    skip_from_depth = Some(directive_depth);
                    skip_depth = 1;
                }
                directive_depth += 1;
            }
            continue;
        }
        if skip_depth > 0 {
            continue;
        }
        if trimmed.is_empty() {
            flush(&mut open);
            continue;
        }
        if trimmed.starts_with('#') || trimmed.starts_with('|') || trimmed.starts_with('<') {
            flush(&mut open);
            continue;
        }
        let (quoted, body) = strip_quote(trimmed);
        let (starts_item, body) = strip_list_marker(body);
        if starts_item {
            flush(&mut open);
        }
        match open.as_mut() {
            Some((_, was_quoted, lines)) if *was_quoted == quoted => lines.push(body),
            Some(_) => {
                flush(&mut open);
                open = Some((number, quoted, vec![body]));
            }
            None => open = Some((number, quoted, vec![body])),
        }
    }
    flush(&mut open);
    found
}

fn fence_marker(line: &str) -> Option<char> {
    ['`', '~']
        .into_iter()
        .find(|marker| line.starts_with(&marker.to_string().repeat(3)))
}

fn strip_quote(line: &str) -> (bool, &str) {
    let mut rest = line;
    let mut quoted = false;
    while let Some(after) = rest.strip_prefix('>') {
        quoted = true;
        rest = after.trim_start();
    }
    (quoted, rest)
}

fn strip_list_marker(line: &str) -> (bool, &str) {
    for bullet in ["- ", "* ", "+ "] {
        if let Some(rest) = line.strip_prefix(bullet) {
            return (true, rest.trim_start());
        }
    }
    let digits = line.chars().take_while(char::is_ascii_digit).count();
    if (1..=9).contains(&digits)
        && let Some(rest) = line[digits..]
            .strip_prefix(". ")
            .or_else(|| line[digits..].strip_prefix(") "))
    {
        return (true, rest.trim_start());
    }
    (false, line)
}

/// Inline Markdown to plain text, collecting link addresses against the offset of their text.
fn plain_text(source: &str) -> (String, Vec<(usize, String)>) {
    let chars: Vec<char> = source.chars().collect();
    let mut text = String::new();
    let mut length = 0usize;
    let mut links = Vec::new();
    let mut index = 0;
    let push = |text: &mut String, length: &mut usize, character: char| {
        text.push(character);
        *length += 1;
    };
    while index < chars.len() {
        let character = chars[index];
        match character {
            '`' => index += 1,
            '*' | '~' => index += 1,
            '!' if chars.get(index + 1) == Some(&'[') => {
                index = skip_link(&chars, index + 1).map_or(index + 1, |(end, _, _)| end);
            }
            '[' if chars.get(index + 1) == Some(&'[') => {
                if let Some(close) = find_pair(&chars, index + 2, "]]") {
                    let inner: String = chars[index + 2..close].iter().collect();
                    let (target, label) = inner.split_once('|').unwrap_or((&inner, &inner));
                    links.push((length, format!("[[{}]]", target.trim())));
                    for label_character in label.trim().chars() {
                        push(&mut text, &mut length, label_character);
                    }
                    index = close + 2;
                } else {
                    push(&mut text, &mut length, character);
                    index += 1;
                }
            }
            '[' if chars.get(index + 1) == Some(&'^') => {
                index = find_pair(&chars, index, "]").map_or(index + 1, |close| close + 1);
            }
            '[' => match skip_link(&chars, index) {
                Some((end, label, address)) => {
                    links.push((length, address));
                    let (inner, _) = plain_text(&label);
                    for label_character in inner.chars() {
                        push(&mut text, &mut length, label_character);
                    }
                    index = end;
                }
                None => {
                    push(&mut text, &mut length, character);
                    index += 1;
                }
            },
            'h' if starts_with_at(&chars, index, "http://")
                || starts_with_at(&chars, index, "https://") =>
            {
                let end = (index..chars.len())
                    .find(|&at| chars[at].is_whitespace() || chars[at] == ')')
                    .unwrap_or(chars.len());
                let address: String = chars[index..end].iter().collect();
                let address = address.trim_end_matches(['.', ',', ';', ':']).to_owned();
                let host = address
                    .split("//")
                    .nth(1)
                    .and_then(|rest| rest.split('/').next())
                    .unwrap_or("")
                    .to_owned();
                links.push((length, address));
                for host_character in host.chars() {
                    push(&mut text, &mut length, host_character);
                }
                index = end;
            }
            _ => {
                push(&mut text, &mut length, character);
                index += 1;
            }
        }
    }
    (collapse_spaces(&text), links)
}

fn collapse_spaces(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn starts_with_at(chars: &[char], at: usize, needle: &str) -> bool {
    needle
        .chars()
        .enumerate()
        .all(|(offset, expected)| chars.get(at + offset) == Some(&expected))
}

fn find_pair(chars: &[char], from: usize, needle: &str) -> Option<usize> {
    (from..chars.len()).find(|&at| starts_with_at(chars, at, needle))
}

/// `[label](address)` starting at `open` (the `[`): where it ends, its label and its address.
fn skip_link(chars: &[char], open: usize) -> Option<(usize, String, String)> {
    let mut depth = 0usize;
    let mut close = None;
    for (at, character) in chars.iter().enumerate().skip(open) {
        match character {
            '[' => depth += 1,
            ']' => {
                depth -= 1;
                if depth == 0 {
                    close = Some(at);
                    break;
                }
            }
            _ => {}
        }
    }
    let close = close?;
    if chars.get(close + 1) != Some(&'(') {
        return None;
    }
    let mut parens = 0usize;
    let mut end = None;
    for (at, character) in chars.iter().enumerate().skip(close + 1) {
        match character {
            '(' => parens += 1,
            ')' => {
                parens -= 1;
                if parens == 0 {
                    end = Some(at);
                    break;
                }
            }
            _ => {}
        }
    }
    let end = end?;
    let label: String = chars[open + 1..close].iter().collect();
    let inside: String = chars[close + 2..end].iter().collect();
    let address = inside
        .trim()
        .trim_start_matches('<')
        .split(['>', ' ', '"'])
        .next()
        .unwrap_or("")
        .to_owned();
    Some((end + 1, label, address))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(markdown: &str) -> Vec<String> {
        paragraphs(markdown).into_iter().map(|p| p.text).collect()
    }

    #[test]
    fn leaves_out_code_headings_tables_and_front_matter() {
        let markdown = "---\ntitle: x\n---\n# Heading 40%\n\nProse here.\n\n```rust\nlet x = 40%;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nMore prose.";
        assert_eq!(texts(markdown), ["Prose here.", "More prose."]);
    }

    #[test]
    fn leaves_out_directive_bodies_that_are_data_but_keeps_callout_text() {
        let markdown = ":::callout warn \"Careful\"\nNever do this.\n:::\n\n:::svg\n<svg>always</svg>\n:::\n\nAfter.";
        assert_eq!(texts(markdown), ["Never do this.", "After."]);
    }

    #[test]
    fn a_list_item_and_a_quote_are_paragraphs_of_their_own() {
        let markdown = "- one item\n- another item\n\n> quoted words here";
        let found = paragraphs(markdown);
        assert_eq!(found.len(), 3);
        assert!(found[2].quoted);
    }

    #[test]
    fn links_become_their_text_with_the_address_kept_at_the_offset() {
        let found =
            paragraphs("See [the paper](https://example.com/p) and [[cache-post|my cache post]].");
        assert_eq!(found[0].text, "See the paper and my cache post.");
        assert_eq!(found[0].links[0], (4, "https://example.com/p".to_owned()));
        assert_eq!(found[0].links[1], (18, "[[cache-post]]".to_owned()));
    }

    #[test]
    fn bare_addresses_count_as_links_and_emphasis_is_dropped() {
        let found = paragraphs("It is **40% faster** per https://example.com/x.");
        assert_eq!(found[0].links.len(), 1);
        assert!(
            found[0]
                .text
                .starts_with("It is 40% faster per example.com")
        );
    }

    #[test]
    fn a_footnote_marker_and_an_image_leave_no_text() {
        assert_eq!(texts("Fact.[^1] ![alt](a.png) end."), ["Fact. end."]);
    }
}
