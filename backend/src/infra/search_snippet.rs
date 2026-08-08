//! Turns a `ts_headline` excerpt of raw markdown into readable prose.
//!
//! Excerpts come from `documents.body_markdown` (the column the search index
//! is built over), so they arrive carrying `**bold**`, `[text](url)`,
//! `[[wikilinks]]` and fence markers.
//!
//! Hand-rolled rather than a regex dependency: these are a few exact rules,
//! and parsing markdown properly is explicitly not the goal. The one hard
//! requirement is never dropping or unbalancing the match sentinels.

use super::repo::{MATCH_END, MATCH_START};

/// Maximum characters in a cleaned excerpt, so one long paragraph can't push a
/// result row to four lines.
const MAX_LENGTH: usize = 220;

/// Strips markdown noise from an excerpt while preserving the highlight
/// sentinels and the words between them.
pub fn clean(snippet: &str) -> String {
    let text = strip_block_syntax(snippet);
    let text = strip_inline_syntax(&text);
    let text = collapse_whitespace(&text);
    truncate_on_word_boundary(&text, MAX_LENGTH)
}

/// Drops whole lines that are structure rather than prose.
///
/// A `:::callout ✦ "How to use this"` line is the author configuring a block;
/// quoting it back at a searcher is quoting the scaffolding. The block's body
/// is prose and stays. Code fences go too — an excerpt of Rust in the middle
/// of a sentence reads as garbage, and the title above it already says what
/// the post is about.
fn strip_block_syntax(input: &str) -> String {
    let mut kept: Vec<&str> = Vec::new();
    let mut in_code_fence = false;

    for line in input.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            continue;
        }
        if in_code_fence || trimmed.starts_with(":::") {
            continue;
        }
        kept.push(line);
    }
    kept.join("\n")
}

/// Unwraps the markdown constructs that carry visible text, and drops the
/// markers that don't.
///
/// Link and wikilink targets go, labels stay: `[NotiQ](/projects/notiq)` is
/// three quarters punctuation and one quarter the only part worth reading.
fn strip_inline_syntax(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut index = 0;

    while index < chars.len() {
        match chars[index] {
            // `[[slug|label]]` → label, `[[slug]]` → slug.
            '[' if chars.get(index + 1) == Some(&'[') => {
                if let Some(close) = find(&chars, index + 2, "]]") {
                    let inner: String = chars[index + 2..close].iter().collect();
                    let label = inner
                        .split_once('|')
                        .map_or(inner.clone(), |(_, l)| l.to_owned());
                    out.push_str(&label);
                    index = close + 2;
                    continue;
                }
                out.push(chars[index]);
            }
            // `[text](url)` → text. A `[` with no matching `](…)` is just a
            // bracket in prose and is left alone.
            '[' => {
                if let Some(close) = find(&chars, index + 1, "]")
                    && chars.get(close + 1) == Some(&'(')
                    && let Some(paren) = find(&chars, close + 2, ")")
                {
                    out.extend(&chars[index + 1..close]);
                    index = paren + 1;
                    continue;
                }
                out.push(chars[index]);
            }
            // Emphasis and inline code markers carry no text of their own.
            '*' | '_' | '`' | '#' | '>' => {}
            // An image's `!` is only markup when it introduces a link, which
            // the `[` arm above has already unwrapped by the time we see it.
            '!' if chars.get(index + 1) == Some(&'[') => {}
            other => out.push(other),
        }
        index += 1;
    }
    out
}

fn find(chars: &[char], from: usize, needle: &str) -> Option<usize> {
    let needle: Vec<char> = needle.chars().collect();
    (from..chars.len().saturating_sub(needle.len() - 1))
        .find(|&i| chars[i..i + needle.len()] == needle[..])
}

/// Newlines and runs of spaces become single spaces — an excerpt is one line
/// in the UI, and a fragment spanning a paragraph break shouldn't show the gap.
fn collapse_whitespace(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut pending_space = false;
    for ch in input.chars() {
        if ch.is_whitespace() {
            pending_space = !out.is_empty();
            continue;
        }
        if pending_space {
            out.push(' ');
            pending_space = false;
        }
        out.push(ch);
    }
    out
}

/// Cuts at a word boundary and appends an ellipsis, never splitting a
/// highlight across the cut — a dangling `MATCH_START` would leave the
/// frontend with an unpaired sentinel.
fn truncate_on_word_boundary(input: &str, limit: usize) -> String {
    if input.chars().count() <= limit {
        return input.to_owned();
    }
    let head: String = input.chars().take(limit).collect();
    let cut = head.rfind(' ').unwrap_or(head.len());
    let mut trimmed = head[..cut].trim_end().to_owned();

    let opens = trimmed.matches(MATCH_START).count();
    let closes = trimmed.matches(MATCH_END).count();
    if opens > closes {
        trimmed.push_str(MATCH_END);
    }
    trimmed.push('…');
    trimmed
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mark(text: &str) -> String {
        format!("{MATCH_START}{text}{MATCH_END}")
    }

    #[test]
    fn unwraps_a_markdown_link_to_its_label() {
        assert_eq!(
            clean("used at [NotiQ](/projects/notiq) daily"),
            "used at NotiQ daily"
        );
    }

    #[test]
    fn unwraps_a_wikilink_to_its_label_or_slug() {
        assert_eq!(clean("see [[ownership|how it works]]"), "see how it works");
        assert_eq!(clean("see [[ownership]]"), "see ownership");
    }

    #[test]
    fn drops_emphasis_heading_and_code_markers() {
        assert_eq!(
            clean("## The **memory reclamation** problem uses `Acquire`"),
            "The memory reclamation problem uses Acquire"
        );
    }

    #[test]
    fn collapses_a_fragment_that_spans_a_paragraph_break() {
        assert_eq!(
            clean("answers.\n\n## Hazard pointers\n\nEach thread"),
            "answers. Hazard pointers Each thread"
        );
    }

    #[test]
    fn keeps_the_highlight_sentinels_intact() {
        let cleaned = clean(&format!("the **{}** approach", mark("hazard")));
        assert_eq!(cleaned, format!("the {} approach", mark("hazard")));
    }

    #[test]
    fn drops_directive_and_fence_lines_but_keeps_their_prose() {
        let excerpt = ":::callout ✦ \"How to use this\"\nFive chapters, in order.\n:::";
        assert_eq!(clean(excerpt), "Five chapters, in order.");
    }

    #[test]
    fn drops_a_fenced_code_block_entirely() {
        let excerpt = "before\n```rust\nlet x = 1;\n```\nafter";
        assert_eq!(clean(excerpt), "before after");
    }

    #[test]
    fn leaves_a_bracket_that_is_not_a_link_alone() {
        assert_eq!(clean("an array[0] index"), "an array[0] index");
    }

    #[test]
    fn truncation_never_leaves_an_unclosed_highlight() {
        // A cut inside a highlight would hand the frontend an opener with no
        // closer, and everything after it would render as one long match.
        let long = format!("{} {}", "word ".repeat(60), mark("match"));
        let cleaned = clean(&long);
        assert_eq!(
            cleaned.matches(MATCH_START).count(),
            cleaned.matches(MATCH_END).count(),
            "sentinels must stay balanced: {cleaned}"
        );
    }

    #[test]
    fn truncates_at_a_word_boundary() {
        let cleaned = clean(&"alpha ".repeat(80));
        assert!(cleaned.ends_with('…'));
        assert!(!cleaned.contains("alph…"));
        assert!(cleaned.chars().count() <= MAX_LENGTH + 1);
    }
}
