//! Parser for the `:::directive` block language.
//!
//! Parsing is separated from rendering so there is exactly one scanner. Previously the
//! top-level preprocessor and the nested-block collector each implemented their own
//! depth tracking: the nested one carried no line numbers and silently dropped any
//! child whose name it wasn't looking for.
//!
//! The parser never fails. A malformed document still yields a tree — the problems come
//! back as [`Diagnostic`]s alongside it, so the author sees them in the editor preview.

pub mod args;

pub use args::Args;

use crate::types::Diagnostic;

/// A `:::name arg` block: its raw inner text plus any directives nested inside it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Block {
    pub name: String,
    /// Everything after the name on the opening line.
    pub arg: String,
    /// 1-based line of the opening fence, for diagnostics.
    pub line: usize,
    /// 1-based line of the closing `:::`, or of the last line when the block is never closed.
    pub end_line: usize,
    /// Raw inner text, nested fences included. Leaf directives render this directly.
    pub body: String,
    /// Directives nested one level inside. Container directives render these.
    pub children: Vec<Block>,
}

impl Block {
    /// Children with the given name, in source order.
    pub fn children_named<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a Block> {
        self.children.iter().filter(move |c| c.name == name)
    }

    /// Report every child that isn't one of `expected`. A container renders only the
    /// children it knows, so an unexpected one would otherwise vanish without a word.
    pub fn diagnose_unexpected_children(
        &self,
        expected: &[&str],
        diagnostics: &mut Vec<Diagnostic>,
    ) {
        for child in &self.children {
            if !expected.contains(&child.name.as_str()) {
                let wanted = expected.join("`, `:::");
                diagnostics.push(Diagnostic {
                    line: child.line,
                    message: format!(
                        "`:::{}` is not valid inside `:::{}` and was dropped — expected `:::{wanted}`",
                        child.name, self.name
                    ),
                });
            }
        }
    }
}

/// A document is a sequence of raw text and directive blocks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Node {
    Text(String),
    Directive(Block),
}

/// Parse `src` into nodes, collecting problems rather than failing.
pub fn parse(src: &str) -> (Vec<Node>, Vec<Diagnostic>) {
    let lines: Vec<(usize, &str)> = src.lines().enumerate().map(|(i, l)| (i + 1, l)).collect();
    let mut cursor = 0;
    let mut diagnostics = Vec::new();
    let nodes = parse_nodes(&lines, &mut cursor, None, &mut diagnostics);
    (nodes, diagnostics)
}

/// Parse until the closing `:::` of `parent`, or to the end of input at the top level.
fn parse_nodes(
    lines: &[(usize, &str)],
    cursor: &mut usize,
    parent: Option<&(usize, String)>,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<Node> {
    let mut nodes = Vec::new();
    let mut text = String::new();

    while *cursor < lines.len() {
        let (line_no, raw) = lines[*cursor];
        let trimmed = raw.trim();

        // `\:::` escapes a line that merely *starts* like a fence — prose such as
        // "\:::mermaid and \:::math emit placeholder nodes" would otherwise open a block
        // and swallow the rest of the document.
        if trimmed.starts_with("\\:::") {
            text.push_str(&unescape_fence(raw));
            text.push('\n');
            *cursor += 1;
            continue;
        }

        // A code fence is opaque: a `:::` line inside one is code, not a directive.
        if is_code_fence(raw) {
            *cursor += 1;
            text.push_str(raw);
            text.push('\n');
            while *cursor < lines.len() {
                let (_, code_line) = lines[*cursor];
                *cursor += 1;
                text.push_str(code_line);
                text.push('\n');
                if is_code_fence(code_line) {
                    break;
                }
            }
            continue;
        }

        if trimmed == ":::" {
            *cursor += 1;
            if parent.is_some() {
                flush(&mut text, &mut nodes);
                return nodes;
            }
            // A closer with nothing open: the author deleted an opening fence, or added
            // one `:::` too many. Silently ignoring it hides the mistake.
            diagnostics.push(Diagnostic {
                line: line_no,
                message: "stray closing `:::` with no open directive".to_owned(),
            });
            continue;
        }

        if let Some(rest) = trimmed.strip_prefix(":::") {
            flush(&mut text, &mut nodes);
            nodes.push(Node::Directive(parse_block(
                lines,
                cursor,
                line_no,
                rest,
                diagnostics,
            )));
            continue;
        }

        text.push_str(raw);
        text.push('\n');
        *cursor += 1;
    }

    if let Some((open_line, name)) = parent {
        diagnostics.push(Diagnostic {
            line: *open_line,
            message: format!(
                "`:::{name}` is never closed — it swallows the rest of the document. Add a closing `:::`."
            ),
        });
    }
    flush(&mut text, &mut nodes);
    nodes
}

/// Consume one block, starting at its opening fence.
fn parse_block(
    lines: &[(usize, &str)],
    cursor: &mut usize,
    line: usize,
    header: &str,
    diagnostics: &mut Vec<Diagnostic>,
) -> Block {
    let (name, arg) = match header.split_once(' ') {
        Some((name, arg)) => (name.trim(), arg.trim()),
        None => (header.trim(), ""),
    };
    *cursor += 1; // step past the opening fence

    let body_start = *cursor;
    let parent = (line, name.to_owned());
    let inner = parse_nodes(lines, cursor, Some(&parent), diagnostics);

    // Raw inner text: everything between the fences, closer excluded. Leaf directives
    // (callout, mermaid, timeline…) read this rather than the child tree.
    let body_end = closing_fence_excluded(lines, *cursor);
    let body = lines[body_start..body_end]
        .iter()
        .map(|(_, l)| unescape_fence(l))
        .collect::<Vec<_>>()
        .join("\n");

    Block {
        name: name.to_owned(),
        arg: arg.to_owned(),
        line,
        end_line: lines
            .get(cursor.saturating_sub(1))
            .map_or(line, |(n, _)| *n),
        body,
        children: inner
            .into_iter()
            .filter_map(|n| match n {
                Node::Directive(block) => Some(block),
                Node::Text(_) => None,
            })
            .collect(),
    }
}

/// `cursor` sits just past the closing fence (or at EOF when it was missing).
fn closing_fence_excluded(lines: &[(usize, &str)], cursor: usize) -> usize {
    let closed = cursor > 0
        && lines
            .get(cursor - 1)
            .is_some_and(|(_, l)| l.trim() == ":::");
    if closed { cursor - 1 } else { cursor }
}

/// Whether `line` opens or closes a ```` ``` ```` code fence. The renderer and this parser share
/// the rule, so the two never disagree about what is code.
pub fn is_code_fence(line: &str) -> bool {
    line.trim_start().starts_with("```")
}

/// Turn a leading `\:::` back into a literal `:::`. Indentation is preserved.
fn unescape_fence(line: &str) -> String {
    match line.trim_start().starts_with("\\:::") {
        true => line.replacen("\\:::", ":::", 1),
        false => line.to_owned(),
    }
}

fn flush(text: &mut String, nodes: &mut Vec<Node>) {
    if !text.is_empty() {
        nodes.push(Node::Text(std::mem::take(text)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn blocks(src: &str) -> (Vec<Block>, Vec<Diagnostic>) {
        let (nodes, diagnostics) = parse(src);
        let blocks = nodes
            .into_iter()
            .filter_map(|n| match n {
                Node::Directive(b) => Some(b),
                Node::Text(_) => None,
            })
            .collect();
        (blocks, diagnostics)
    }

    #[test]
    fn records_the_opening_line_of_every_block() {
        let (blocks, diagnostics) = blocks("intro\n\n:::callout Hi\nbody\n:::\n");
        assert!(diagnostics.is_empty());
        assert_eq!(blocks[0].line, 3);
        assert_eq!(blocks[0].name, "callout");
        assert_eq!(blocks[0].arg, "Hi");
        assert_eq!(blocks[0].body, "body");
    }

    #[test]
    fn nested_children_keep_absolute_line_numbers() {
        // The old nested collector re-scanned a body string, so a child's line number
        // was relative to its parent — useless in a diagnostic.
        let src = "pad\n:::cards\n:::card One\na\n:::\n:::card Two\nb\n:::\n:::\n";
        let (blocks, diagnostics) = blocks(src);
        assert!(diagnostics.is_empty(), "{diagnostics:?}");

        let cards = &blocks[0];
        assert_eq!(cards.children.len(), 2);
        assert_eq!(cards.children[0].line, 3);
        assert_eq!(cards.children[1].line, 6);
        assert_eq!(cards.children[1].arg, "Two");
    }

    #[test]
    fn a_leaf_body_keeps_its_raw_text_including_nested_fences() {
        let (blocks, _) = blocks(":::cards\n:::card One\na\n:::\n:::\n");
        assert_eq!(blocks[0].body, ":::card One\na\n:::");
    }

    #[test]
    fn an_unclosed_block_is_reported_once_at_its_opening_line() {
        let (_, diagnostics) = blocks("intro\n\n:::callout\nbody\n\nmore\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 3);
        assert!(diagnostics[0].message.contains("never closed"));
    }

    #[test]
    fn a_stray_closing_fence_is_reported() {
        let (_, diagnostics) = blocks("text\n:::\nmore\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 2);
        assert!(diagnostics[0].message.contains("stray closing"));
    }

    #[test]
    fn an_unexpected_child_is_reported_rather_than_silently_dropped() {
        let (blocks, mut diagnostics) = blocks(":::cards\n:::car Typo\ngone\n:::\n:::\n");
        blocks[0].diagnose_unexpected_children(&["card"], &mut diagnostics);

        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 2);
        assert!(
            diagnostics[0]
                .message
                .contains("`:::car` is not valid inside `:::cards`")
        );
    }

    #[test]
    fn an_escaped_fence_is_prose_not_a_block() {
        // A concept description on the genuine.dev page literally begins
        // ":::mermaid and :::math emit placeholder nodes" — unescaped, it opened a
        // directive and swallowed the rest of the document.
        let (nodes, diagnostics) = parse("intro\n\\:::mermaid and \\:::math are directives\n");
        assert!(diagnostics.is_empty(), "{diagnostics:?}");
        assert_eq!(nodes.len(), 1);
        match &nodes[0] {
            Node::Text(t) => {
                assert!(
                    t.contains(":::mermaid and \\:::math"),
                    "only the leading fence unescapes: {t:?}"
                );
                assert!(!t.contains("\\:::mermaid"));
            }
            other => panic!("expected text, got {other:?}"),
        }
    }

    #[test]
    fn an_escaped_fence_inside_a_body_survives_as_literal_text() {
        let (blocks, diagnostics) =
            blocks(":::callout \"T\"\n\\:::mermaid renders a diagram\n:::\n");
        assert!(diagnostics.is_empty(), "{diagnostics:?}");
        assert_eq!(blocks[0].body, ":::mermaid renders a diagram");
    }

    #[test]
    fn text_around_blocks_is_preserved_in_order() {
        let (nodes, _) = parse("before\n:::eyebrow Hi\n:::\nafter\n");
        assert_eq!(nodes.len(), 3);
        assert!(matches!(&nodes[0], Node::Text(t) if t == "before\n"));
        assert!(matches!(&nodes[1], Node::Directive(b) if b.name == "eyebrow"));
        assert!(matches!(&nodes[2], Node::Text(t) if t == "after\n"));
    }
}

/// Invariants of the scanner over arbitrary input, which example tests can't cover.
#[cfg(test)]
mod properties {
    use super::*;
    use proptest::prelude::*;

    fn text_of(nodes: &[Node]) -> String {
        nodes
            .iter()
            .filter_map(|n| match n {
                Node::Text(text) => Some(text.as_str()),
                Node::Directive(_) => None,
            })
            .collect()
    }

    proptest! {
        /// The parser never fails, and every diagnostic points at a real line.
        #[test]
        fn diagnostics_always_point_at_a_line_of_the_input(src in "(?s).{0,400}") {
            let (_, diagnostics) = parse(&src);
            let line_count = src.lines().count();
            for diagnostic in diagnostics {
                prop_assert!((1..=line_count).contains(&diagnostic.line), "{diagnostic:?} in {line_count} lines");
            }
        }

        /// Prose without fences passes through untouched: nothing dropped, nothing invented.
        #[test]
        fn text_without_fences_is_kept_verbatim(lines in prop::collection::vec("[^:\\\\\n]{0,40}", 0..12)) {
            let src = lines.join("\n");
            let (nodes, diagnostics) = parse(&src);
            let expected: String = src.lines().map(|line| format!("{line}\n")).collect();
            prop_assert!(diagnostics.is_empty());
            prop_assert_eq!(text_of(&nodes), expected);
        }

        /// A well-formed block comes back with its name, argument line and body.
        #[test]
        fn a_closed_block_round_trips(
            name in "[a-z][a-z-]{0,10}",
            arg in "[a-z0-9 ]{0,20}",
            body_lines in prop::collection::vec("[a-zA-Z0-9 ,.]{0,30}", 0..6),
        ) {
            let body: String = body_lines.iter().map(|line| format!("{line}\n")).collect();
            let src = format!(":::{name} {arg}\n{body}:::\n");
            let (nodes, diagnostics) = parse(&src);
            prop_assert!(diagnostics.is_empty(), "{diagnostics:?}");
            let blocks: Vec<&Block> = nodes
                .iter()
                .filter_map(|n| match n {
                    Node::Directive(block) => Some(block),
                    Node::Text(_) => None,
                })
                .collect();
            prop_assert_eq!(blocks.len(), 1);
            prop_assert_eq!(&blocks[0].name, &name);
            prop_assert_eq!(blocks[0].arg.trim(), arg.trim());
            prop_assert_eq!(blocks[0].body.trim_end(), body.trim_end());
        }
    }
}
