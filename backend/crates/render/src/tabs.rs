//! `:::tabs`: versions of one thing, one at a time or next to each other.

use std::collections::HashSet;

use similar::{ChangeTag, TextDiff};

use crate::claims;
use crate::directive::{Args, Block, FencedCode, Node};
use crate::html::{
    CodeFence, DocumentFence, MarkdownRenderer, body_nodes, escape_html, inline_label,
    parse_code_fence, render_concept_card, slug_id,
};
use crate::types::Diagnostic;

/// The word on the opening line that lays the tabs next to each other.
pub(crate) const SIDE_BY_SIDE: &str = "side-by-side";

/// Two pieces of code that share less than this are two programs, not one program changed, and marking
/// nearly every line would say nothing.
const LEAST_ALIKE: f32 = 0.3;

impl MarkdownRenderer {
    /// `:::tabs [side-by-side]` holding `:::tab "Label"` blocks, each with Markdown, code or concept cards.
    pub(crate) fn render_tabs(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        block.diagnose_unexpected_children(&["tab"], diagnostics);
        let args = Args::parse(&block.arg, block.line, diagnostics);
        let tabs: Vec<&Block> = block.children_named("tab").collect();
        if (0..args.len()).any(|index| args.word(index) == Some(SIDE_BY_SIDE)) {
            self.render_side_by_side(&tabs, code, diagnostics)
        } else {
            self.render_one_at_a_time(&tabs, code, diagnostics)
        }
    }

    /// Switching and the arrow keys are wired client-side by `DocInteractive` (index-based), so the buttons
    /// carry no inline handler.
    fn render_one_at_a_time(
        &self,
        tabs: &[&Block],
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let mut buttons = String::new();
        let mut panels = String::new();
        for (i, tab) in tabs.iter().enumerate() {
            let label = label_of(tab, diagnostics);
            let (active, selected, focus) = if i == 0 {
                (" active", "true", "0")
            } else {
                ("", "false", "-1")
            };
            buttons.push_str(&format!(
                r#"<button type="button" role="tab" class="tab{active}" aria-selected="{selected}" tabindex="{focus}">{}</button>"#,
                inline_label(&label)
            ));
            panels.push_str(&format!(
                r#"<div class="tab-panel{active}" id="tab-{id}" role="tabpanel" aria-label="{name}">{inside}</div>"#,
                id = slug_id(&label),
                name = spoken(&label),
                inside = self.render_tab_body(tab, code, diagnostics),
            ));
        }
        format!(
            r#"<div class="tabs-wrap"><div class="tabs" role="tablist">{buttons}</div>{panels}</div>"#
        )
    }

    /// Every tab in view. One that is a single unnamed piece of code is that code block with the label for its
    /// name; half a column has no width for line numbers. Of two versions of the same code, the changed lines
    /// are marked unless the author marked some.
    fn render_side_by_side(
        &self,
        tabs: &[&Block],
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let mut only_code: Vec<Option<(CodeFence, &FencedCode)>> =
            tabs.iter().map(|tab| only_code_of(tab)).collect();
        if let [Some((before, old)), Some((after, new))] = only_code.as_mut_slice() {
            mark_changes(before, &old.body, after, &new.body);
        }
        let panels: String = tabs
            .iter()
            .zip(only_code)
            .map(|(tab, only_code)| {
                let label = label_of(tab, diagnostics);
                let inside = match only_code {
                    Some((mut fence, fenced)) if fence.filename.is_none() => {
                        fence.filename = Some(claims::plain_text(&label).trim().to_owned());
                        fence.line_numbers = false;
                        let run_index = code
                            .iter()
                            .find(|each| each.fenced.line == fenced.line)
                            .and_then(|each| each.run_index);
                        self.render_code_block(fence, &fenced.body, run_index)
                    }
                    _ => format!(
                        r#"<div class="tab-h">{}</div>{}"#,
                        inline_label(&label),
                        self.render_tab_body(tab, code, diagnostics)
                    ),
                };
                format!(
                    r#"<div class="tab-panel" role="group" aria-label="{}">{inside}</div>"#,
                    spoken(&label)
                )
            })
            .collect();
        format!(r#"<div class="tabs-wrap abreast">{panels}</div>"#)
    }

    /// Concept cards that follow each other share a grid; everything else reads as it would in the page.
    fn render_tab_body(
        &self,
        tab: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        let is_card =
            |node: &Node| matches!(node, Node::Directive(block) if block.name == "concept");
        let mut nodes = body_nodes(tab, diagnostics);
        nodes.retain(|node| !matches!(node, Node::Text(text) if text.trim().is_empty()));
        nodes
            .chunk_by(|one, next| is_card(one) == is_card(next))
            .map(|run| {
                if !is_card(&run[0]) {
                    return self.render_body_nodes(run, code, diagnostics);
                }
                let cards: String = run
                    .iter()
                    .filter_map(|node| match node {
                        Node::Directive(card) => Some(render_concept_card(card, diagnostics)),
                        Node::Text(_) | Node::Code(_) => None,
                    })
                    .collect();
                format!(r#"<div class="concept-grid">{cards}</div>"#)
            })
            .collect()
    }
}

fn label_of(tab: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    Args::parse(&tab.arg, tab.line, diagnostics)
        .text(0)
        .to_owned()
}

/// A label as an attribute holds it: its words, without their formatting.
fn spoken(label: &str) -> String {
    escape_html(claims::plain_text(label).trim())
}

/// The code of a tab that holds nothing else.
fn only_code_of(tab: &Block) -> Option<(CodeFence, &FencedCode)> {
    match tab.code.as_slice() {
        [fenced] if tab.children.is_empty() && tab.loose_text.trim().is_empty() => {
            Some((parse_code_fence(&fenced.info), fenced))
        }
        _ => None,
    }
}

/// Marks the lines only `old` has as removed and the lines only `new` has as added.
fn mark_changes(before: &mut CodeFence, old: &str, after: &mut CodeFence, new: &str) {
    if before.language != after.language || before.marks.any() || after.marks.any() {
        return;
    }
    let trimmed = |code: &str| {
        code.lines()
            .map(|line| line.trim_end().to_owned() + "\n")
            .collect::<String>()
    };
    let (old, new) = (trimmed(old), trimmed(new));
    let diff = TextDiff::configure()
        .indent_heuristic(true)
        .diff_lines(&old, &new);
    if diff.ratio() < LEAST_ALIKE {
        return;
    }
    let mut removed = HashSet::new();
    let mut added = HashSet::new();
    for change in diff.iter_all_changes() {
        match (change.tag(), change.old_index(), change.new_index()) {
            (ChangeTag::Delete, Some(line), _) => removed.insert(line + 1),
            (ChangeTag::Insert, _, Some(line)) => added.insert(line + 1),
            _ => continue,
        };
    }
    before.marks.deleted = removed;
    after.marks.inserted = added;
}

#[cfg(test)]
mod tests {
    use crate::types::{NoLinkTargets, Rendered, Renderer};
    use crate::{MarkdownRenderer, runnable_sources};

    fn render(markdown: &str) -> Rendered {
        MarkdownRenderer::new().render(markdown, &NoLinkTargets)
    }

    fn two_versions(info: &str, old: &str, new: &str) -> String {
        render(&format!(
            ":::tabs side-by-side\n:::tab \"Before\"\n```{info}\n{old}\n```\n:::\n:::tab \"After\"\n```rust\n{new}\n```\n:::\n:::"
        ))
        .html
    }

    #[test]
    fn side_by_side_shows_every_tab_and_only_code_takes_the_label_as_its_name() {
        let out = render(
            ":::tabs side-by-side\n:::tab \"Before\"\n```rust\nlet a = 1;\n```\n:::\n:::tab \"After\"\nJust **words**.\n:::\n:::",
        );
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        assert!(!out.html.contains("tablist"));
        assert!(out.html.contains(r#"<figure class="cb nolines""#));
        assert!(out.html.contains(r#"<span class="fn">Before</span>"#));
        assert!(out.html.contains(r#"<div class="tab-h">After</div>"#));
        assert!(out.html.contains("<strong>words</strong>"));
    }

    #[test]
    fn the_changed_lines_of_two_versions_are_marked_by_themselves() {
        let html = two_versions(
            "rust",
            "let page = lock.write();\nlet row = page.find(key);",
            "let page = lock.read();\nlet row = page.find(key);\ndrop(page);",
        );
        assert_eq!(html.matches(r#"class="ln del""#).count(), 1);
        assert_eq!(html.matches(r#"class="ln add""#).count(), 2);
        assert!(html.contains(r#"class="ln del" data-line="1""#));
    }

    #[test]
    fn a_new_function_is_marked_from_its_own_attribute_to_the_blank_line_after_it() {
        let one = "#[test]\nfn a() {}\n\n#[test]\nfn c() {}";
        let two = "#[test]\nfn a() {}\n\n#[test]\nfn b() {}\n\n#[test]\nfn c() {}";
        let html = two_versions("rust", one, two);
        let added: Vec<usize> = (1..=8)
            .filter(|line| html.contains(&format!(r#"class="ln add" data-line="{line}""#)))
            .collect();
        assert_eq!(added, [4, 5, 6]);
    }

    #[test]
    fn changes_are_not_marked_over_the_authors_own_marks_or_between_two_programs() {
        for (info, old, new) in [
            ("rust highlight=\"2\"", "a();\nb();", "a();\nc();"),
            ("go", "a();\nb();", "a();\nc();"),
            ("rust", "a();\nb();\nc();", "x();\ny();\nz();"),
        ] {
            let html = two_versions(info, old, new);
            assert!(
                !html.contains("ln del") && !html.contains("ln add"),
                "{info}: {html}"
            );
        }
    }

    #[test]
    fn a_tab_holds_words_code_and_cards_in_the_order_written() {
        let out = render(
            ":::tabs\n:::tab \"One\"\nFirst **words**.\n\n:::concept rust \"Card\"\nIts text.\n:::\n\n```rust\nlet a = 1;\n```\n:::\n:::tab \"Two\"\nOther.\n:::\n:::",
        );
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        let at = |part: &str| {
            out.html
                .find(part)
                .unwrap_or_else(|| panic!("no {part} in {}", out.html))
        };
        assert!(at("<strong>words</strong>") < at("concept-grid"));
        assert!(at("concept-grid") < at("<figure class=\"cb\""));
    }

    #[test]
    fn runnable_code_two_blocks_deep_has_a_button_and_a_source() {
        let md = "```py run=\"true\"\nprint(0)\n```\n\n:::tabs side-by-side\n:::tab \"Before\"\n```py run=\"true\"\nprint(1)\n```\n:::\n:::tab \"After\"\n```py run=\"true\"\nprint(2)\n```\n:::\n:::";
        let html = render(md).html;
        assert!(html.contains(r#"data-run="1""#) && html.contains(r#"data-run="2""#));
        assert_eq!(runnable_sources(md).len(), 3);
    }
}
