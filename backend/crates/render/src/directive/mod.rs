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
    /// Fenced code nested one level inside, in source order. A container such as `:::codebase`
    /// owns its files this way; a leaf directive ignores them and reads `body`.
    pub code: Vec<FencedCode>,
    /// Prose between the nested blocks, which a container directive does not render. Kept so a
    /// form editing the container can tell that it would lose something.
    pub loose_text: String,
}

/// A fenced code block, parsed once so the renderer, the runner lookup and the container
/// directives all agree on what is code and where it ends.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FencedCode {
    /// Everything after the opening backticks: language and `key="value"` attributes.
    pub info: String,
    /// The lines between the fences, joined with `\n`.
    pub body: String,
    /// 1-based line of the opening fence.
    pub line: usize,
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
    Code(FencedCode),
}

/// Parse `src` into nodes, collecting problems rather than failing.
pub fn parse(src: &str) -> (Vec<Node>, Vec<Diagnostic>) {
    parse_from(1, src)
}

/// [`parse`] for a part of a document whose first line is line `first` of the whole.
pub(crate) fn parse_from(first: usize, src: &str) -> (Vec<Node>, Vec<Diagnostic>) {
    let lines: Vec<(usize, &str)> = (first..).zip(src.lines()).collect();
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
        if let Some(opener) = fence_opener(raw) {
            flush(&mut text, &mut nodes);
            nodes.push(Node::Code(parse_fence(lines, cursor, opener)));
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

    let mut children = Vec::new();
    let mut code = Vec::new();
    let mut loose_text = String::new();
    for node in inner {
        match node {
            Node::Directive(block) => children.push(block),
            Node::Code(fence) => code.push(fence),
            Node::Text(text) if text.trim().is_empty() => {}
            Node::Text(text) => {
                if !loose_text.is_empty() {
                    loose_text.push('\n');
                }
                loose_text.push_str(text.trim());
            }
        }
    }

    Block {
        name: name.to_owned(),
        arg: arg.to_owned(),
        line,
        end_line: lines
            .get(cursor.saturating_sub(1))
            .map_or(line, |(n, _)| *n),
        body,
        children,
        code,
        loose_text,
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

/// The opening of a fenced code block: the backtick count (a fence closes only on at least as
/// many) and the info string after them. Indentation is allowed, as in lists.
struct FenceOpener<'a> {
    ticks: usize,
    info: &'a str,
}

fn fence_opener(line: &str) -> Option<FenceOpener<'_>> {
    let trimmed = line.trim_start();
    let ticks = trimmed.len() - trimmed.trim_start_matches('`').len();
    if ticks < 3 {
        return None;
    }
    let info = trimmed[ticks..].trim();
    // CommonMark: an info string may not contain a backtick, or the line is inline code.
    (!info.contains('`')).then_some(FenceOpener { ticks, info })
}

/// Whether `line` closes a fence opened with `ticks` backticks: only backticks, at least as many.
/// A longer opener therefore lets a fence show a shorter one as plain text.
fn closes_fence(line: &str, ticks: usize) -> bool {
    let trimmed = line.trim();
    trimmed.len() >= ticks && trimmed.bytes().all(|b| b == b'`')
}

/// Consume a fence from its opening line. An unclosed fence runs to the end of the document.
fn parse_fence(lines: &[(usize, &str)], cursor: &mut usize, opener: FenceOpener<'_>) -> FencedCode {
    let line = lines[*cursor].0;
    *cursor += 1;
    let mut body: Vec<&str> = Vec::new();
    while *cursor < lines.len() {
        let (_, code_line) = lines[*cursor];
        *cursor += 1;
        if closes_fence(code_line, opener.ticks) {
            break;
        }
        body.push(code_line);
    }
    FencedCode {
        info: opener.info.to_owned(),
        body: body.join("\n"),
        line,
    }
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
                Node::Text(_) | Node::Code(_) => None,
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
    fn a_fence_is_a_node_with_its_info_body_and_line() {
        let (nodes, diagnostics) =
            parse("intro\n```rust filename=\"a.rs\"\nlet x = 1;\n```\nafter\n");
        assert!(diagnostics.is_empty(), "{diagnostics:?}");
        match &nodes[1] {
            Node::Code(fence) => {
                assert_eq!(fence.info, "rust filename=\"a.rs\"");
                assert_eq!(fence.body, "let x = 1;");
                assert_eq!(fence.line, 2);
            }
            other => panic!("expected code, got {other:?}"),
        }
    }

    #[test]
    fn a_longer_opener_shows_a_shorter_fence_as_text() {
        let (nodes, _) = parse("````md\n```rust\nfn main() {}\n```\n````\nafter\n");
        let Node::Code(fence) = &nodes[0] else {
            panic!("expected code, got {nodes:?}")
        };
        assert_eq!(fence.body, "```rust\nfn main() {}\n```");
        assert!(matches!(&nodes[1], Node::Text(t) if t == "after\n"));
    }

    #[test]
    fn a_closer_with_text_after_it_does_not_close_the_fence() {
        let (nodes, _) = parse("```\na\n```rust\nb\n```\n");
        let Node::Code(fence) = &nodes[0] else {
            panic!("expected code, got {nodes:?}")
        };
        assert_eq!(fence.body, "a\n```rust\nb");
    }

    #[test]
    fn fences_inside_a_container_belong_to_it_in_order() {
        let src = ":::codebase \"Demo\"\n```rust filename=\"a.rs\"\nA\n```\n:::step a.rs 1\nnote\n:::\n```rust filename=\"b.rs\"\nB\n```\n:::\n";
        let (blocks, diagnostics) = blocks(src);
        assert!(diagnostics.is_empty(), "{diagnostics:?}");
        let project = &blocks[0];
        assert_eq!(project.code.len(), 2);
        assert_eq!(project.code[0].body, "A");
        assert_eq!(project.code[1].line, 8);
        assert_eq!(project.children.len(), 1);
    }

    #[test]
    fn a_directive_line_inside_a_fence_is_code() {
        let (nodes, diagnostics) = parse("```\n:::callout\n```\n");
        assert!(diagnostics.is_empty(), "{diagnostics:?}");
        assert!(matches!(&nodes[0], Node::Code(f) if f.body == ":::callout"));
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
                Node::Directive(_) | Node::Code(_) => None,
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

        /// Prose without fences passes through untouched: nothing dropped, nothing invented. Backticks and tildes
        /// are left out of the alphabet because three of them in a row is a code fence, not prose.
        #[test]
        fn text_without_fences_is_kept_verbatim(lines in prop::collection::vec("[^:\\\\\n`~]{0,40}", 0..12)) {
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
                    Node::Text(_) | Node::Code(_) => None,
                })
                .collect();
            prop_assert_eq!(blocks.len(), 1);
            prop_assert_eq!(&blocks[0].name, &name);
            prop_assert_eq!(blocks[0].arg.trim(), arg.trim());
            prop_assert_eq!(blocks[0].body.trim_end(), body.trim_end());
        }
    }
}
