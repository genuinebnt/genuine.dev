//! `:::steps`: instructions, one numbered step after another.

use crate::directive::{Args, Block};
use crate::html::{DocumentFence, MarkdownRenderer, body_nodes, inline_label};
use crate::types::Diagnostic;

impl MarkdownRenderer {
    /// `:::steps` holding `:::step "Title"` blocks, each with Markdown, code, pictures or other blocks.
    ///
    /// The numbers become buttons a reader ticks in `lib/stepTicks.ts`; the line above the list is as tall without them,
    /// so nothing moves when they arrive.
    pub(crate) fn render_steps(
        &self,
        block: &Block,
        code: &[DocumentFence<'_>],
        diagnostics: &mut Vec<Diagnostic>,
    ) -> String {
        block.diagnose_unexpected_children(&["step"], diagnostics);
        let steps: Vec<&Block> = block.children_named("step").collect();
        let items: String = steps
            .iter()
            .enumerate()
            .map(|(index, step)| {
                let title = title_of(step, diagnostics);
                let nodes = body_nodes(step, diagnostics);
                let body = self.render_body_nodes(&nodes, code, diagnostics);
                format!(
                    r#"<li><span class="step-n" aria-hidden="true">{number}</span><h4>{title}</h4><div class="step-b">{body}</div></li>"#,
                    number = index + 1,
                    title = inline_label(&title),
                )
            })
            .collect();
        let count = match steps.len() {
            1 => "1 step".to_owned(),
            many => format!("{many} steps"),
        };
        format!(
            r#"<div class="steps-wrap"><div class="steps-top"><b>{count}</b></div><ol role="list">{items}</ol></div>"#
        )
    }
}

/// The title on a step's opening line. One written without quotes is the whole line, not its first word.
pub(crate) fn title_of(step: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    Args::parse(&step.arg, step.line, diagnostics)
        .quoted(0)
        .unwrap_or(step.arg.trim())
        .to_owned()
}

#[cfg(test)]
mod tests {
    use crate::fallback::plain_markdown;
    use crate::types::{NoLinkTargets, Rendered, Renderer};
    use crate::{MarkdownRenderer, runnable_sources};

    fn render(markdown: &str) -> Rendered {
        MarkdownRenderer::new().render(markdown, &NoLinkTargets)
    }

    #[test]
    fn a_step_holds_words_code_and_another_block_in_the_order_written() {
        let out = render(
            ":::steps\n:::step \"Add an `index`\"\nWithout it **every** worker reads the table.\n\n```sql\nCREATE INDEX a ON b (c);\n```\n\n:::callout tip \"Small\"\nIt is quick.\n:::\n:::\n:::step \"Try it\"\nOpen two windows.\n:::\n:::",
        );
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        let at = |part: &str| {
            out.html
                .find(part)
                .unwrap_or_else(|| panic!("no {part} in {}", out.html))
        };
        assert!(at("2 steps") < at("<h4>Add an <code>index</code></h4>"));
        assert!(at("<strong>every</strong>") < at("<figure class=\"cb\""));
        assert!(at("<figure class=\"cb\"") < at("callout-tip"));
        assert!(at("callout-tip") < at("<h4>Try it</h4>"));
    }

    #[test]
    fn a_title_without_quotes_is_all_of_its_words_and_a_step_without_one_is_reported() {
        assert!(
            render(":::steps\n:::step Add an index\n:::\n:::")
                .html
                .contains("<h4>Add an index</h4>")
        );
        let untitled = crate::directive::parse(":::steps\n:::step\nWords.\n:::\n:::").0;
        let crate::directive::Node::Directive(block) = &untitled[0] else {
            panic!("no block")
        };
        assert_eq!(crate::catalogue::broken_arguments(block).count(), 1);
    }

    #[test]
    fn code_in_a_step_can_be_run() {
        let md = ":::steps\n:::step \"Run it\"\n```py run=\"true\"\nprint(1)\n```\n:::\n:::";
        assert!(render(md).html.contains(r#"data-run="0""#));
        assert_eq!(runnable_sources(md).len(), 1);
    }

    #[test]
    fn without_the_block_the_steps_are_a_numbered_list_that_keeps_its_code() {
        let steps: String = (1..=10)
            .map(|n| format!(":::step \"Step {n}\"\nDo it.\n\n```sh\nrun {n}\n```\n:::\n"))
            .collect();
        let plain = plain_markdown(&format!(":::steps\n{steps}:::"));
        assert!(
            plain.starts_with("1. **Step 1**\n\n   Do it.\n\n   ```sh\n   run 1\n   ```\n\n2. ")
        );
        assert!(plain.contains("10. **Step 10**\n\n    Do it."));
        let html = render(&plain).html;
        assert_eq!(html.matches("<ol>").count(), 1, "{html}");
        assert_eq!(html.matches("<figure class=\"cb\"").count(), 10);
    }
}
