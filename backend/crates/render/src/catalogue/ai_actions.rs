//! What the assistant can do to a block, derived from its registry entry (docs/AGENT-PLAN.md §68, N14).
//!
//! There is no list to keep by hand: a directive's menu follows from what its entry already says about it, so a directive
//! added to the registry has its menu the day it is registered. Every result of these actions reaches the author as a diff.

use super::{DirectiveSpec, Fallback, Scope};

/// One thing the block's own AI menu offers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AiAction {
    /// Rewrite the words inside the block (each tab, each step) and leave its structure alone.
    ImproveInside,
    /// Add one more of this child directive (a tab, a step, an entry).
    AddPart(&'static str),
    /// Reorder or remove the parts.
    ReorderParts,
    /// Turn the block into another block; the conversion matrix says which.
    TurnInto,
    /// Repair arguments the linter reports.
    FixArgs,
    /// Say in plain words what the block shows and what it needs.
    Explain,
}

impl AiAction {
    /// The name the editor's manifest carries: `add_part:tab` names its part.
    pub fn name(&self) -> String {
        match self {
            Self::ImproveInside => "improve_inside".to_owned(),
            Self::AddPart(part) => format!("add_part:{part}"),
            Self::ReorderParts => "reorder_parts".to_owned(),
            Self::TurnInto => "turn_into".to_owned(),
            Self::FixArgs => "fix_args".to_owned(),
            Self::Explain => "explain".to_owned(),
        }
    }
}

/// Whether the words inside the block are the author's own sentences. Someone else's words are quoted as they were said, a
/// drawing's and a chart's are names and measured numbers, and a source (an equation) has none. A block with no body at all (its
/// example is the opening and closing lines only, like a recorded run) has nothing inside.
fn has_the_authors_prose(spec: &DirectiveSpec) -> bool {
    let has_body = spec.example.lines().count() > 2;
    has_body
        && !matches!(
            spec.fallback,
            Fallback::Quote
                | Fallback::Figure
                | Fallback::Steps
                | Fallback::Numbers
                | Fallback::Layout
                | Fallback::Fence(_)
                | Fallback::Drop
        )
}

/// The actions for one directive. A block built for one page (the home page, `/uses`) is not something the composer offers in a post, so it has none.
pub fn ai_actions(spec: &DirectiveSpec) -> Vec<AiAction> {
    if spec.scope != Scope::Content {
        return Vec::new();
    }
    let mut actions = Vec::new();
    if has_the_authors_prose(spec) {
        actions.push(AiAction::ImproveInside);
    }
    actions.extend(spec.children.iter().map(|part| AiAction::AddPart(part)));
    if !spec.children.is_empty() {
        actions.push(AiAction::ReorderParts);
    }
    actions.extend([AiAction::TurnInto, AiAction::FixArgs, AiAction::Explain]);
    actions
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::{DIRECTIVES, find};

    #[test]
    fn every_content_directive_can_be_explained_turned_into_something_else_and_have_its_arguments_fixed()
     {
        for spec in DIRECTIVES
            .iter()
            .filter(|spec| spec.scope == Scope::Content)
        {
            let actions = ai_actions(spec);
            for required in [AiAction::Explain, AiAction::TurnInto, AiAction::FixArgs] {
                assert!(
                    actions.contains(&required),
                    "`:::{}` has no {:?} action",
                    spec.name,
                    required
                );
            }
        }
    }

    #[test]
    fn a_block_made_of_parts_can_gain_and_reorder_them_and_a_plain_one_cannot() {
        let tabs = ai_actions(find("tabs").unwrap());
        assert!(tabs.contains(&AiAction::AddPart("tab")));
        assert!(tabs.contains(&AiAction::ReorderParts));
        let callout = ai_actions(find("callout").unwrap());
        assert!(
            callout
                .iter()
                .all(|action| !matches!(action, AiAction::AddPart(_) | AiAction::ReorderParts))
        );
    }

    #[test]
    fn only_a_block_of_the_authors_own_sentences_can_be_improved_and_a_page_only_block_has_no_menu()
    {
        for others in ["math", "quote", "diagram", "chart", "memory"] {
            assert!(
                !ai_actions(find(others).unwrap()).contains(&AiAction::ImproveInside),
                "{others}"
            );
        }
        for own in ["callout", "accordion", "matrix", "steps"] {
            assert!(
                ai_actions(find(own).unwrap()).contains(&AiAction::ImproveInside),
                "{own}"
            );
        }
        assert!(ai_actions(find("eyebrow").unwrap()).is_empty());
    }
}
