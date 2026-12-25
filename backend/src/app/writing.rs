//! What is done to every text a model writes for a post, whichever part of the site asked for it.

use render::lint::{Severity, lint_directives, mend_directives};

use crate::domain::block_ops;

/// What stands where a block was that could not be drawn. The editor's Checks list every `TODO:` line.
fn left_out(block: &str) -> String {
    let first = block.lines().next().unwrap_or_default();
    let title = first.split('"').nth(1).map(str::trim).unwrap_or_default();
    let name = first
        .trim_start_matches(':')
        .split_whitespace()
        .next()
        .unwrap_or("block");
    match title {
        "" => format!(
            "TODO: a `{name}` block belongs here, but it could not be drawn. Ask for it again."
        ),
        title => format!(
            "TODO: “{title}” belongs here, but the `{name}` block could not be drawn. Ask for it again."
        ),
    }
}

/// Everything in `text` a reader would trip on, each with its line, in words a model can act on.
pub fn problems(text: &str) -> Vec<String> {
    let mut found = render::proposal::problems("", text);
    found.extend(
        lint_directives(text)
            .into_iter()
            .filter(|issue| issue.severity != Severity::Note)
            .map(|issue| format!("line {}: {}. {}", issue.line, issue.title, issue.detail)),
    );
    found
}

/// `text` with what has one obvious repair repaired: a misspelt block name, a closing line that was forgotten, and one that
/// closes nothing.
pub fn mended(text: &str) -> String {
    let mut text = mend_directives(text, None).markdown;
    // Each round takes out one line, so it ends.
    while let Some(line) = lint_directives(&text)
        .iter()
        .map(|issue| issue.line)
        .find(|line| closes_nothing(&text, *line))
    {
        text = text
            .split_inclusive('\n')
            .enumerate()
            .filter(|(index, _)| index + 1 != line)
            .map(|(_, line)| line)
            .collect();
    }
    text
}

/// Whether `line` is a closing `:::` with no block open before it.
fn closes_nothing(text: &str, line: usize) -> bool {
    let start: usize = text
        .split_inclusive('\n')
        .take(line - 1)
        .map(str::len)
        .sum();
    text.lines()
        .nth(line - 1)
        .is_some_and(|line| line.trim() == ":::")
        && render::directive::parse(&text[..start]).1.is_empty()
}

/// `text` without the blocks that have problems, each with a line for the author in its place: one bad figure is no reason to
/// lose the section around it. `None` when something else is wrong too.
pub fn without_broken_blocks(text: &str) -> Option<String> {
    let mut kept = String::with_capacity(text.len());
    let mut end = 0;
    for span in block_ops::blocks(text) {
        let block = &text[span.start..span.end];
        kept.push_str(&text[end..span.start]);
        if block.starts_with(":::") && !problems(block).is_empty() {
            kept.push_str(&left_out(block));
        } else {
            kept.push_str(block);
        }
        end = span.end;
    }
    kept.push_str(&text[end..]);
    problems(&kept).is_empty().then_some(kept)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_closing_line_that_closes_nothing_is_taken_out() {
        let text = "Words.\n\n:::callout info \"Mind\"\nCare.\n:::\n:::\n\nMore.\n";

        assert_eq!(
            mended(text),
            "Words.\n\n:::callout info \"Mind\"\nCare.\n:::\n\nMore.\n"
        );
    }

    #[test]
    fn a_block_that_cannot_be_drawn_leaves_a_line_and_the_section_stays() {
        let good = ":::callout info \"Mind\"\nCare.\n:::";
        let text = format!(
            "Before.\n\n:::explore \"Where it goes\"\nm = slider\n:::\n\nBetween.\n\n{good}\n\nAfter.\n"
        );

        let kept = without_broken_blocks(&text).expect("the rest is fine");

        assert!(kept.contains("TODO: “Where it goes” belongs here"));
        assert!(!kept.contains(":::explore"));
        assert!(kept.contains(good) && kept.contains("Between.") && kept.contains("After."));
    }

    #[test]
    fn what_is_wrong_outside_a_block_is_not_hidden() {
        assert_eq!(
            without_broken_blocks("Words.\n\n<script>steal()</script>\n"),
            None
        );
    }
}
