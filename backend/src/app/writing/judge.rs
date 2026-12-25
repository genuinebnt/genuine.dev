//! What is checked and put right in every text a model writes for a post, whichever part of the site asked for it.

use render::lint::{Severity, added_issues, lint_directives, mend_directives};

use super::tidy::tidied;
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

/// One thing wrong with a text, and the line it is on.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fault {
    pub line: usize,
    pub message: String,
}

/// What is wrong with a change to a post.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Faults {
    /// What a reader would trip on: a block that cannot be drawn, an unknown name.
    pub broken: Vec<Fault>,
    /// What a model may not add to a post, such as a script. Text with one of these is never shown, not even to be corrected.
    pub refused: Vec<String>,
}

impl Faults {
    pub fn none(&self) -> bool {
        self.broken.is_empty() && self.refused.is_empty()
    }

    /// All of it, in words a model can act on.
    pub fn told(&self) -> String {
        self.refused
            .iter()
            .map(|what| format!("- it may not add {what}"))
            .chain(
                self.broken
                    .iter()
                    .map(|fault| format!("- line {}: {}", fault.line, fault.message)),
            )
            .collect::<Vec<_>>()
            .join("\n")
    }
}

/// What turning `before` into `after` makes wrong. A post is not blamed for what was wrong in it already.
pub fn faults(before: &str, after: &str) -> Faults {
    Faults {
        broken: added_issues(before, after)
            .into_iter()
            .filter(|issue| issue.severity != Severity::Note)
            .map(|issue| Fault {
                line: issue.line,
                message: issue.title,
            })
            .collect(),
        refused: render::proposal::problems(before, after),
    }
}

/// A model's answer as the text that goes into the post, and what is wrong with it there.
pub struct Judged {
    pub markdown: String,
    pub faults: Faults,
}

/// Judges an answer that takes the place of `replaced` (empty when it is new). What a rule can put right is put right first, so it
/// costs no second answer.
pub fn judge(replaced: &str, answer: &str) -> Judged {
    let markdown = mended(unwrapped(answer));
    let mut faults = faults(replaced, &markdown);
    if markdown.trim().is_empty() {
        faults.broken.push(Fault {
            line: 1,
            message: "the answer is empty".to_owned(),
        });
    }
    Judged { markdown, faults }
}

/// `answer` without the Markdown fence some models put around the whole of it.
pub fn unwrapped(answer: &str) -> &str {
    let whole = answer.trim();
    whole
        .strip_prefix("```")
        .and_then(|rest| rest.split_once('\n'))
        .filter(|(language, _)| matches!(language.trim(), "" | "markdown" | "md"))
        .and_then(|(_, body)| body.trim_end().strip_suffix("```"))
        .map_or(whole, str::trim)
}

/// `text` with what has one obvious repair repaired: what [`tidied`] does, a misspelt block name, a closing line that was forgotten,
/// and one that closes nothing.
pub fn mended(text: &str) -> String {
    let mut text = mend_directives(&tidied(text), None).markdown;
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
        if block.starts_with(":::") && !faults("", block).none() {
            kept.push_str(&left_out(block));
        } else {
            kept.push_str(block);
        }
        end = span.end;
    }
    kept.push_str(&text[end..]);
    faults("", &kept).none().then_some(kept)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_answer_in_a_markdown_fence_is_taken_out_of_it_and_a_program_stays_in_its_own() {
        assert_eq!(
            unwrapped("```markdown\n# Title\n\n```rust\nfn main() {}\n```\n```"),
            "# Title\n\n```rust\nfn main() {}\n```"
        );
        let code = "```rust\nfn main() {}\n```";
        assert_eq!(unwrapped(code), code);
    }

    #[test]
    fn a_change_is_not_blamed_for_what_was_wrong_before_it() {
        let before = "Words.\n\n:::nonsuch\nBody.\n:::\n";

        assert!(faults(before, &format!("{before}\nMore.\n")).none());
        assert!(!faults("", before).none());
    }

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
