//! What kind of work a request is, read from what it is about, so that no model has to be asked.

use render::catalogue::{self, MenuGroup};

use super::blocks_in;
use crate::domain::SmallJob;

/// The longest text that is small work.
const SMALL_CHARS: usize = 6_000;
/// Languages of a fence that is no program.
const DRAWN_OR_SAID: [&str; 6] = ["mermaid", "math", "latex", "text", "txt", "markdown"];

/// What it is to write a block of `kind` out of `text`, which may be that block already. Any name that is no block means words. `None`
/// is work for the model of the owner's own work: a long text, or a program.
pub fn small_job(text: &str, kind: &str) -> Option<SmallJob> {
    let is_large = text.chars().count() > SMALL_CHARS || is_program(kind) || holds_program(text);
    (!is_large).then(|| job_of_block(kind))
}

/// Whether a block of this name is a program, or works by one.
pub fn is_program(name: &str) -> bool {
    matches!(name, "code" | "codebase" | "toy" | "explore")
}

/// Whether a program stands in `text`: a fence in a language, or a block that holds one.
pub fn holds_program(text: &str) -> bool {
    let mut open: Option<&str> = None;
    for line in text.lines().map(str::trim_start) {
        let ticks = line.len() - line.trim_start_matches(['`', '~']).len();
        if ticks < 3 {
            continue;
        }
        let (fence, language) = line.split_at(ticks);
        match open {
            Some(opened) if language.trim().is_empty() && fence.starts_with(opened) => open = None,
            Some(_) => {}
            None => {
                let language = language
                    .split([' ', ',', '{'])
                    .find(|word| !word.is_empty())
                    .unwrap_or("text");
                if !DRAWN_OR_SAID.contains(&language.to_lowercase().as_str()) {
                    return true;
                }
                open = Some(fence);
            }
        }
    }
    blocks_in(text).iter().any(|name| is_program(name))
}

fn job_of_block(name: &str) -> SmallJob {
    let Some(spec) = catalogue::find(name) else {
        // Not a `:::` block: the editor's own names for what plain Markdown writes, and for what Mermaid draws.
        return match name {
            "table" => SmallJob::Table,
            "sequence" | "states" => SmallJob::Drawing,
            _ => SmallJob::Words,
        };
    };
    match (spec.name, spec.menu.map(|menu| menu.group)) {
        ("chart", _) => SmallJob::Chart,
        ("matrix", _) => SmallJob::Table,
        (_, Some(MenuGroup::Diagrams)) => SmallJob::Drawing,
        _ => SmallJob::Block,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn work_is_told_by_the_block_it_is_about() {
        let job = |kind| small_job("A sentence.", kind);
        assert_eq!(job("text"), Some(SmallJob::Words));
        assert_eq!(job("table"), Some(SmallJob::Table));
        assert_eq!(job("matrix"), Some(SmallJob::Table));
        assert_eq!(job("chart"), Some(SmallJob::Chart));
        assert_eq!(job("flow"), Some(SmallJob::Drawing));
        assert_eq!(job("svg"), Some(SmallJob::Drawing));
        assert_eq!(job("callout"), Some(SmallJob::Block));
    }

    #[test]
    fn a_program_or_a_long_text_is_not_small() {
        assert_eq!(small_job("```rust\nfn main() {}\n```", "text"), None);
        assert_eq!(small_job("The steps.", "codebase"), None);
        assert_eq!(small_job("The steps.", "code"), None);
        assert_eq!(small_job(&"word ".repeat(2_000), "text"), None);
    }

    #[test]
    fn a_program_is_seen_behind_a_drawing_and_a_closing_fence_opens_nothing() {
        assert!(holds_program(
            "```mermaid\ngraph LR\n```\n\n~~~go\nfunc main() {}\n~~~"
        ));
        assert!(!holds_program("```text\nrust\n```\nand `one` word"));
        assert!(!holds_program("```\nplain output\n```"));
    }
}
