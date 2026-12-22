//! The directive linter and its deterministic repairs (docs/AGENT-PLAN.md §34 W11).
//!
//! The renderer already reports what it cannot make sense of; this module sorts those reports by what can be
//! done about them, so the editor can offer a button that is honest about it:
//!
//! - [`Remedy::Mend`]: a syntax fix with one obvious answer, applied here with no model (a misspelt name, a
//!   fence that never closes);
//! - [`Remedy::Assist`]: a problem inside a directive that needs a rewrite of its body (a missing child, a
//!   malformed entry), which the assistant repairs and the renderer re-checks;
//! - [`Remedy::Yours`]: a choice only the author can make (a stray closer, nesting that is too deep).
//!
//! A mend only ever changes the opening line (its name, or an argument filled in with the directive's documented default,
//! see [`catalogue::ARGUMENT_RULES`]) or adds a closing `:::`; it never touches the text between.

use serde::Serialize;

use crate::catalogue::{self, find, nearest_name, unknown_directive_name};
use crate::directive::{self, Block, Node};
use crate::{Diagnostic, MarkdownRenderer, NoLinkTargets, Renderer};

/// Deepest `:::` nesting the site's blocks are designed for; a deeper block is reported, never changed.
pub const MAX_NESTING: usize = 3;
/// Mends applied in one pass; each re-parses the text, so the loop ends even if a fix would not settle.
const MAX_MENDS: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Remedy {
    Mend,
    Assist,
    Yours,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warn,
    Note,
}

/// How a mend changes the text.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Edit {
    /// Replace the opening line (1-based) with this text.
    ReplaceLine(usize, String),
    /// Insert a closing `:::` so it becomes line `after_line + 1`.
    InsertCloser { after_line: usize },
}

/// One problem with a directive, in the words the editor shows.
#[derive(Debug, Clone, Serialize)]
pub struct DirectiveIssue {
    /// 1-based line of the problem (the opening fence for a block-level one).
    pub line: usize,
    pub severity: Severity,
    pub title: String,
    /// The second line under the title: where, and what the fix would be.
    pub detail: String,
    pub remedy: Remedy,
    #[serde(skip)]
    edit: Option<Edit>,
}

/// The text after the mends, and what is still wrong with it.
#[derive(Debug, Serialize)]
pub struct Mended {
    pub markdown: String,
    pub mended: usize,
    pub left: Vec<DirectiveIssue>,
}

/// Every problem with a directive in `markdown`, in line order.
pub fn lint_directives(markdown: &str) -> Vec<DirectiveIssue> {
    let renderer = MarkdownRenderer::new();
    let diagnostics = renderer.render(markdown, &NoLinkTargets).diagnostics;
    issues_from(markdown, &diagnostics)
}

/// The problems in `after` that `before` did not already have, by title and counting repeats: a change is not blamed for what
/// the text around it was already wrong about.
pub fn added_issues(before: &str, after: &str) -> Vec<DirectiveIssue> {
    let mut had: Vec<String> = lint_directives(before)
        .into_iter()
        .map(|issue| issue.title)
        .collect();
    lint_directives(after)
        .into_iter()
        .filter(
            |issue| match had.iter().position(|title| *title == issue.title) {
                Some(at) => {
                    had.swap_remove(at);
                    false
                }
                None => true,
            },
        )
        .collect()
}

/// The same, from diagnostics the caller already has (the editor renders once and lints that result).
pub fn issues_from(markdown: &str, diagnostics: &[Diagnostic]) -> Vec<DirectiveIssue> {
    let (nodes, _) = directive::parse(markdown);
    let mut blocks = Vec::new();
    collect(&nodes, 1, &mut blocks);

    let mut issues: Vec<DirectiveIssue> = diagnostics
        .iter()
        .filter_map(|diagnostic| classify(markdown, diagnostic, &blocks))
        .collect();
    for (block, depth) in &blocks {
        let first_too_deep = *depth == MAX_NESTING + 1;
        if first_too_deep {
            issues.push(DirectiveIssue {
                line: block.line,
                severity: Severity::Note,
                title: format!("Nesting {depth} deep"),
                detail: format!("line {} · limit is {MAX_NESTING}, left for you", block.line),
                remedy: Remedy::Yours,
                edit: None,
            });
        }
    }
    for (block, _) in &blocks {
        issues.extend(
            catalogue::broken_arguments(block).map(|rule| argument_issue(markdown, block, rule)),
        );
    }
    issues.sort_by_key(|issue| issue.line);
    issues
}

/// A missing argument: filled in by rule when the renderer has a default for it, otherwise reported and left for the author.
/// Never an error, because the page already renders (with the default); the fix only makes the choice visible in the text.
fn argument_issue(markdown: &str, block: &Block, rule: &catalogue::ArgumentRule) -> DirectiveIssue {
    let line = block.line;
    let title = format!("`:::{}` {}", block.name, rule.problem);
    let edit = rule
        .filled(&block.arg)
        .and_then(|arguments| opening_line_with(markdown, line, &arguments))
        .map(|text| Edit::ReplaceLine(line, text));
    let (detail, remedy) = match (rule.default, &edit) {
        (Some(default), Some(_)) => (
            format!(
                "line {line} · will use “{}”, the default",
                default.trim_matches('"')
            ),
            Remedy::Mend,
        ),
        _ => (
            format!("line {line} · needs a {}; left for you", rule.argument),
            Remedy::Yours,
        ),
    };
    DirectiveIssue {
        line,
        severity: Severity::Note,
        title,
        detail,
        remedy,
        edit,
    }
}

/// The opening line of the block at `line` with its arguments replaced, keeping its indent, the name as it was written
/// (an alias stays an alias) and any carriage return.
fn opening_line_with(markdown: &str, line: usize, arguments: &str) -> Option<String> {
    let original = markdown.split('\n').nth(line - 1)?;
    let carriage_return = if original.ends_with('\r') { "\r" } else { "" };
    let trimmed = original.trim_start();
    let indent = &original[..original.len() - trimmed.len()];
    let after_colons = trimmed.strip_prefix(":::")?;
    let name_end = after_colons
        .find(char::is_whitespace)
        .unwrap_or(after_colons.len());
    let name = &after_colons[..name_end];
    let separator = if arguments.is_empty() { "" } else { " " };
    Some(format!(
        "{indent}:::{name}{separator}{arguments}{carriage_return}"
    ))
}

/// Applies every mend (or only the one at `only_line`), re-reading the text after each so a fix never rests on a stale line number.
pub fn mend_directives(markdown: &str, only_line: Option<usize>) -> Mended {
    let mut text = markdown.to_owned();
    let mut mended = 0;
    while mended < MAX_MENDS {
        let issues = lint_directives(&text);
        let next = issues
            .iter()
            .find(|issue| issue.edit.is_some() && only_line.is_none_or(|line| line == issue.line));
        let Some(edit) = next.and_then(|issue| issue.edit.as_ref()) else {
            break;
        };
        text = apply(&text, edit);
        mended += 1;
        if only_line.is_some() {
            break;
        }
    }
    let left = lint_directives(&text);
    Mended {
        markdown: text,
        mended,
        left,
    }
}

/// Every block with its depth (1 = top level), for the nesting rule and for finding which block a line is in.
fn collect<'a>(nodes: &'a [Node], depth: usize, out: &mut Vec<(&'a Block, usize)>) {
    for node in nodes {
        if let Node::Directive(block) = node {
            out.push((block, depth));
            collect_children(block, depth + 1, out);
        }
    }
}

fn collect_children<'a>(block: &'a Block, depth: usize, out: &mut Vec<(&'a Block, usize)>) {
    for child in &block.children {
        out.push((child, depth));
        collect_children(child, depth + 1, out);
    }
}

fn classify(
    markdown: &str,
    diagnostic: &Diagnostic,
    blocks: &[(&Block, usize)],
) -> Option<DirectiveIssue> {
    let message = diagnostic.message.as_str();
    let line = diagnostic.line;
    if let Some(name) = unknown_directive_name(message) {
        return Some(match nearest_name(name) {
            Some(fixed) => DirectiveIssue {
                line,
                severity: Severity::Warn,
                title: format!("Unknown directive `:::{name}`"),
                detail: format!("line {line} · did you mean `{fixed}`"),
                remedy: Remedy::Mend,
                edit: catalogue::corrected_line(markdown.split('\n').nth(line - 1)?, message)
                    .map(|corrected| Edit::ReplaceLine(line, corrected)),
            },
            None => DirectiveIssue {
                line,
                severity: Severity::Warn,
                title: format!("Unknown directive `:::{name}`"),
                detail: format!("line {line} · no directive is close to that name, left for you"),
                remedy: Remedy::Yours,
                edit: None,
            },
        });
    }
    if let Some(name) = message
        .strip_prefix("`:::")
        .and_then(|rest| rest.split('`').next())
        .filter(|_| message.contains("is never closed"))
    {
        let closer = closer_line(markdown, line, name);
        return Some(DirectiveIssue {
            line,
            severity: Severity::Error,
            title: format!("Unclosed `:::{name}` fence"),
            detail: format!("line {line} · fix: close after line {closer}"),
            remedy: Remedy::Mend,
            edit: Some(Edit::InsertCloser { after_line: closer }),
        });
    }
    if message.starts_with("stray closing") {
        return Some(DirectiveIssue {
            line,
            severity: Severity::Warn,
            title: "Closing `:::` with nothing open".to_owned(),
            detail: format!("line {line} · an opening line may have been deleted, left for you"),
            remedy: Remedy::Yours,
            edit: None,
        });
    }
    // A wikilink to a page that does not exist is the links check's business.
    if message.contains("links to a page that doesn't exist") {
        return None;
    }
    // Inside a directive the assistant can rewrite the block; anywhere else it is the author's text.
    let inside = blocks
        .iter()
        .any(|(block, _)| block.line <= line && line <= block.end_line);
    Some(DirectiveIssue {
        line,
        severity: Severity::Warn,
        title: sentence(message),
        detail: if inside {
            format!("line {line} · needs an assistant repair")
        } else {
            format!("line {line} · left for you")
        },
        remedy: if inside {
            Remedy::Assist
        } else {
            Remedy::Yours
        },
        edit: None,
    })
}

/// A renderer message as a title: its first letter up.
fn sentence(message: &str) -> String {
    let mut chars = message.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect())
        .unwrap_or_default()
}

/// The line after which the closing `:::` of the block opened on `opening_line` goes: the last non-blank line
/// before the next heading (and, for a block that holds no other blocks, before the next `:::` opener), or the
/// end of the text. Code fences are skipped so a `:::` inside code is never taken for a boundary.
fn closer_line(markdown: &str, opening_line: usize, name: &str) -> usize {
    let lines: Vec<&str> = markdown.split('\n').collect();
    let holds_blocks = find(name).is_some_and(|spec| !spec.children.is_empty());
    let mut boundary = lines.len();
    let mut fence: Option<usize> = None;
    for (index, raw) in lines.iter().enumerate().skip(opening_line) {
        let trimmed = raw.trim_start();
        let ticks = trimmed.len() - trimmed.trim_start_matches('`').len();
        match fence {
            Some(open) if ticks >= open && trimmed.trim() == "`".repeat(ticks) => fence = None,
            Some(_) => {}
            None if ticks >= 3 => fence = Some(ticks),
            None => {
                let heading =
                    trimmed.starts_with('#') && trimmed.trim_start_matches('#').starts_with(' ');
                let opener = trimmed.starts_with(":::") && trimmed.trim() != ":::";
                if heading || (opener && !holds_blocks) {
                    boundary = index;
                    break;
                }
            }
        }
    }
    let mut last = boundary;
    while last > opening_line
        && lines
            .get(last - 1)
            .is_none_or(|line| line.trim().is_empty())
    {
        last -= 1;
    }
    last
}

fn apply(markdown: &str, edit: &Edit) -> String {
    let mut lines: Vec<String> = markdown.split('\n').map(str::to_owned).collect();
    match edit {
        Edit::ReplaceLine(line, text) => {
            if let Some(slot) = lines.get_mut(line - 1) {
                slot.clone_from(text);
            }
        }
        Edit::InsertCloser { after_line } => {
            let at = (*after_line).min(lines.len());
            lines.insert(at, ":::".to_owned());
        }
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn titles(markdown: &str) -> Vec<String> {
        lint_directives(markdown)
            .into_iter()
            .map(|issue| issue.title)
            .collect()
    }

    #[test]
    fn a_clean_document_has_no_issues() {
        assert!(lint_directives(":::callout info \"Hi\"\nBody.\n:::\n\n# Next\n").is_empty());
    }

    #[test]
    fn an_unclosed_block_is_closed_before_the_next_heading() {
        let text = ":::callout warn \"Heads up\"\nSomething.\n\n## Next\n\nProse.\n";
        let mended = mend_directives(text, None);
        assert_eq!(mended.mended, 1);
        assert_eq!(
            mended.markdown,
            ":::callout warn \"Heads up\"\nSomething.\n:::\n\n## Next\n\nProse.\n"
        );
        assert!(mended.left.is_empty());
    }

    #[test]
    fn an_unclosed_block_at_the_end_is_closed_after_its_last_line() {
        let mended = mend_directives(":::aside 🦀 \"Ferris\"\nA note.\n", None);
        assert_eq!(mended.markdown, ":::aside 🦀 \"Ferris\"\nA note.\n:::\n");
    }

    #[test]
    fn a_leaf_block_is_closed_before_the_next_block_opens() {
        let text = ":::callout info \"One\"\nFirst.\n\n:::callout warn \"Two\"\nSecond.\n:::\n";
        let mended = mend_directives(text, None);
        assert_eq!(
            mended.markdown,
            ":::callout info \"One\"\nFirst.\n:::\n\n:::callout warn \"Two\"\nSecond.\n:::\n"
        );
    }

    #[test]
    fn two_unclosed_blocks_are_closed_inside_out() {
        let text = ":::tabs\n:::tab One\nText\n\n# Heading\n";
        let mended = mend_directives(text, None);
        assert_eq!(mended.mended, 2);
        assert_eq!(
            mended.markdown,
            ":::tabs\n:::tab One\nText\n:::\n:::\n\n# Heading\n"
        );
        // Both blocks are closed; what stays is the one-tab note, which no rule can repair.
        assert!(mended.left.iter().all(|issue| issue.edit.is_none()));
        assert!(
            mended
                .left
                .iter()
                .all(|issue| issue.title.contains("has one tab"))
        );
    }

    #[test]
    fn a_fence_marker_inside_code_is_not_a_boundary() {
        let text = ":::callout info \"Code\"\n```md\n# not a heading\n```\nAfter.\n\n# Real\n";
        let mended = mend_directives(text, None);
        assert_eq!(
            mended.markdown,
            ":::callout info \"Code\"\n```md\n# not a heading\n```\nAfter.\n:::\n\n# Real\n"
        );
    }

    #[test]
    fn a_misspelt_name_is_mended_and_an_unrelated_one_is_left_for_the_author() {
        let mended = mend_directives(
            ":::callou info \"Hi\"\nBody.\n:::\n\n:::home-divider\nx\n:::\n",
            None,
        );
        assert!(mended.markdown.starts_with(":::callout info"));
        assert_eq!(mended.left.len(), 1);
        assert_eq!(mended.left[0].remedy, Remedy::Yours);
    }

    #[test]
    fn only_the_asked_line_is_mended() {
        let text = ":::callou info \"A\"\nx\n:::\n\n:::acordion\ny\n:::\n";
        let mended = mend_directives(text, Some(5));
        assert_eq!(mended.mended, 1);
        assert!(
            mended.markdown.contains(":::callou info") && mended.markdown.contains(":::accordion")
        );
    }

    #[test]
    fn a_problem_in_a_block_body_needs_the_assistant_and_a_stray_closer_is_left_for_the_author() {
        let found = lint_directives(":::diagram-sequence\nno steps here\n:::\n\n:::\n");
        let remedies: Vec<Remedy> = found.iter().map(|issue| issue.remedy).collect();
        assert_eq!(remedies, vec![Remedy::Assist, Remedy::Yours]);
    }

    #[test]
    fn deep_nesting_is_reported_once_and_never_changed() {
        let text =
            ":::accordion\n:::accordion\n:::accordion\n:::accordion\ndeep\n:::\n:::\n:::\n:::\n";
        let found = titles(text);
        assert!(
            found.iter().any(|title| title == "Nesting 4 deep"),
            "{found:?}"
        );
        let mended = mend_directives(text, None);
        assert_eq!(mended.markdown, text);
    }

    #[test]
    fn a_renderer_problem_outside_any_directive_is_left_for_the_author() {
        let found = lint_directives("A line\n\n:::\n");
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].remedy, Remedy::Yours);
    }

    #[test]
    fn a_wikilink_to_a_missing_page_is_not_a_directive_issue() {
        assert!(lint_directives(":::callout info \"x\"\nSee [[nowhere-yet]].\n:::\n").is_empty());
    }

    #[test]
    fn a_callout_with_no_tone_gets_the_renderers_default_by_rule() {
        let text = ":::callout \"Heads up\"\nBody.\n:::\n";
        let found = lint_directives(text);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].remedy, Remedy::Mend);
        assert_eq!(found[0].severity, Severity::Note);
        assert_eq!(found[0].title, "`:::callout` has no tone");
        assert_eq!(found[0].detail, "line 1 · will use “warn”, the default");
        let mended = mend_directives(text, None);
        assert_eq!(
            mended.markdown,
            ":::callout warn \"Heads up\"\nBody.\n:::\n"
        );
        assert!(mended.left.is_empty());
    }

    #[test]
    fn an_aside_with_nothing_on_its_line_is_filled_in_two_steps_and_then_clean() {
        let mended = mend_directives(":::aside\nA note.\n:::\n", None);
        assert_eq!(mended.mended, 2);
        assert_eq!(
            mended.markdown,
            ":::aside 🦀 \"Ferris' hot tip\"\nA note.\n:::\n"
        );
        assert!(mended.left.is_empty());
    }

    #[test]
    fn a_missing_argument_with_no_default_is_left_for_the_author_and_changes_nothing() {
        let text = ":::tabs\n:::tab One\nText\n:::\n:::\n";
        let found = lint_directives(text);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].remedy, Remedy::Yours);
        assert_eq!(found[0].detail, "line 1 · needs a second tab; left for you");
        assert_eq!(mend_directives(text, None).markdown, text);
    }

    #[test]
    fn filling_an_argument_keeps_indent_alias_and_line_endings() {
        let text = "  :::details\r\nBody.\r\n  :::\r\n";
        let mended = mend_directives(text, None);
        assert!(mended.markdown.starts_with("  :::details \"Details\"\r\n"));
    }
}
