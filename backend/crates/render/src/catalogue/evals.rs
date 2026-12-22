//! The directive eval suite, generated from the registry (docs/AGENT-PLAN.md §34.0.1): one case per block a model may write,
//! and the checks its answer must pass. A directive the model cannot produce correctly fails here instead of failing the
//! owner later. The entry's example is the recorded answer the offline run uses.

use super::{DIRECTIVES, Picker, Scope, find};
use crate::access::{self, Severity};
use crate::directive::{self, Node};
use crate::lint;

/// One thing to ask a model for.
#[derive(Debug, Clone)]
pub struct DirectiveCase {
    pub directive: &'static str,
    pub instruction: String,
    /// The answer a recorded model gives: the registry's own example.
    pub recorded: &'static str,
}

/// Every case, in registry order. A recorded run is left out: its block names an export that has to exist, which only the
/// picker knows, so no model should write one from a description.
pub fn eval_cases() -> Vec<DirectiveCase> {
    DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == Scope::Content)
        .filter(|spec| spec.menu.and_then(|menu| menu.picker) != Some(Picker::Trace))
        .map(|spec| DirectiveCase {
            directive: spec.name,
            instruction: format!(
                "Add one `:::{}` block that shows it in use. What it is for: {}",
                spec.name, spec.summary
            ),
            recorded: spec.example,
        })
        .collect()
}

/// What is wrong with an answer to the case for `directive`; empty means it passed. The answer must hold the block, only
/// blocks a post may use, nothing the linter reports and no accessibility or motion warning.
pub fn judge(directive: &str, answer: &str) -> Vec<String> {
    let mut problems: Vec<String> = lint::lint_directives(answer)
        .into_iter()
        .map(|issue| format!("line {}: {}", issue.line, issue.title))
        .collect();
    let (nodes, _) = directive::parse(answer);
    let written: Vec<&str> = nodes
        .iter()
        .filter_map(|node| match node {
            Node::Directive(block) => Some(block.name.as_str()),
            Node::Text(_) | Node::Code(_) => None,
        })
        .collect();
    if !written
        .iter()
        .any(|name| find(name).is_some_and(|spec| spec.name == directive))
    {
        problems.push(format!("the answer has no `:::{directive}` block"));
    }
    for name in written {
        if find(name).is_some_and(|spec| spec.scope == Scope::Page) {
            problems.push(format!("`:::{name}` belongs to one page, not a post"));
        }
    }
    problems.extend(
        access::audit(answer)
            .into_iter()
            .filter(|issue| issue.severity != Severity::Note)
            .map(|issue| format!("line {}: {}", issue.line, issue.title)),
    );
    problems
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn there_is_a_case_for_every_block_a_model_may_write() {
        let cases = eval_cases();
        let content = DIRECTIVES
            .iter()
            .filter(|spec| spec.scope == Scope::Content)
            .count();
        assert_eq!(cases.len(), content - 1, "all but the recorded run");
        assert!(cases.iter().all(|case| case.directive != "trace"));
    }

    #[test]
    fn every_recorded_answer_passes_its_checks() {
        for case in eval_cases() {
            assert_eq!(
                judge(case.directive, case.recorded),
                Vec::<String>::new(),
                ":::{}",
                case.directive
            );
        }
    }

    #[test]
    fn an_answer_without_the_block_with_a_broken_one_or_with_a_bare_figure_fails() {
        assert_eq!(
            judge("callout", "Just prose."),
            ["the answer has no `:::callout` block"]
        );
        assert!(!judge("callout", ":::callout warn \"Heads up\"\nNever closed.").is_empty());
        assert!(!judge("callout", ":::eyebrow Home\n:::\n\n:::callout\nx\n:::").is_empty());
        let bare =
            ":::diagram\n<svg viewBox=\"0 0 10 10\"><rect width=\"10\" height=\"10\"/></svg>\n:::";
        assert!(
            judge("diagram", bare)
                .iter()
                .any(|problem| problem.contains("text alternative"))
        );
    }
}
