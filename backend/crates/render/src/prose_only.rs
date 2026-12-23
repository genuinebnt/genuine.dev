//! A Markdown draft with everything that is not a sentence in a `:::` block blanked out.
//!
//! The text keeps its length and its lines, so an offset or a line number found in the result is right in the draft.

use crate::catalogue;

/// Blanks every directive's opening and closing line, and the whole body of a block whose body is data (a drawing, a
/// chart's rows, a struct, Mermaid source). Prose inside a callout or a tab stays. Code fences are left as they are,
/// `:::` lines in them included.
pub fn blank_directives(markdown: &str) -> String {
    let mut out = String::with_capacity(markdown.len());
    let mut fence: Option<char> = None;
    let mut depth = 0usize;
    // The depth of the outermost data block the current line sits in.
    let mut data_from: Option<usize> = None;
    for line in markdown.split_inclusive('\n') {
        let trimmed = line.trim();
        if data_from.is_none() {
            let marker = fence_marker(trimmed);
            if fence.is_some() || marker.is_some() {
                fence = match (fence, marker) {
                    (None, opened) => opened,
                    (Some(open), Some(closing)) if open == closing => None,
                    (still_open, _) => still_open,
                };
                out.push_str(line);
                continue;
            }
        }
        if let Some(rest) = trimmed.strip_prefix(":::") {
            let name = rest
                .trim_start_matches(':')
                .split_whitespace()
                .next()
                .unwrap_or("");
            if name.is_empty() {
                depth = depth.saturating_sub(1);
                if data_from == Some(depth) {
                    data_from = None;
                }
            } else {
                if data_from.is_none()
                    && catalogue::find(name).is_some_and(|spec| spec.body_is_data())
                {
                    data_from = Some(depth);
                }
                depth += 1;
            }
            push_blank(&mut out, line);
        } else if data_from.is_some() {
            push_blank(&mut out, line);
        } else {
            out.push_str(line);
        }
    }
    out
}

/// The fence character when `line` opens or closes a code fence.
pub(crate) fn fence_marker(line: &str) -> Option<char> {
    ['`', '~']
        .into_iter()
        .find(|marker| closes_fence(line, *marker))
}

/// Whether `line` closes a fence that was opened with `marker`.
pub(crate) fn closes_fence(line: &str, marker: char) -> bool {
    line.len() >= 3 && line.chars().take(3).all(|character| character == marker)
}

fn push_blank(out: &mut String, line: &str) {
    out.extend(line.chars().map(|character| {
        if matches!(character, '\n' | '\r') {
            character
        } else {
            ' '
        }
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_every_offset_and_the_prose_inside_a_callout() {
        let draft = "Naïve text.\n:::callout tip \"Títle\"\nRead this.\n:::\nEnd.\n";
        let blanked = blank_directives(draft);
        assert_eq!(blanked.chars().count(), draft.chars().count());
        assert_eq!(blanked.lines().count(), draft.lines().count());
        assert!(blanked.contains("Read this."));
        assert!(!blanked.contains("Títle"));
    }

    #[test]
    fn a_block_of_data_is_blanked_to_its_own_closing_line() {
        let draft = "Before.\n:::diagram-sequence\n:::step \"One\"\n<svg><text>srvr</text></svg>\n:::\n:::\n\
                     :::chart \"Latency\" ms\nq | a | b\nMutx | 1 | 2\n:::\n\
                     :::flow \"Write path\"\napi: API\nlog: Log\napi -> log\n:::\nAfter.";
        let words: Vec<_> = blank_directives(draft)
            .split_whitespace()
            .map(str::to_owned)
            .collect();
        assert_eq!(words, ["Before.", "After."]);
    }

    #[test]
    fn a_directive_shown_in_a_code_fence_does_not_open_a_block() {
        let draft = "```\n:::chart \"x\"\n```\nStill prose.\n";
        assert_eq!(blank_directives(draft), draft);
    }
}
