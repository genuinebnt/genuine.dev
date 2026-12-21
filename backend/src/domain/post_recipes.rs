//! The owner's changes to the "Start a post" recipes (docs/AGENT-PLAN.md §68 N4, board A1 "Edit this recipe").
//! The recipes themselves are data in the editor; this keeps only what the owner changed, so a recipe the owner
//! never touched keeps following the shipped one.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::DomainError;

const KINDS: [&str; 6] = [
    "tutorial",
    "post-mortem",
    "benchmark",
    "deep-dive",
    "comparison",
    "explainer",
];
const MAX_HEADINGS: usize = 10;
const MAX_HEADING_CHARS: usize = 60;
const MAX_EXTRA_NEEDS: usize = 6;
const MAX_NEED_CHARS: usize = 60;

/// What the owner changed in one kind's recipe.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct RecipeChange {
    /// The headings the outline starts from, replacing the shipped ones.
    pub skeleton: Vec<String>,
    /// Extra things the kind needs; each is met by a heading that says it.
    pub extra_needs: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct PostRecipes {
    pub kinds: BTreeMap<String, RecipeChange>,
}

impl PostRecipes {
    pub const SETTINGS_KEY: &'static str = "post_recipes";

    pub fn validate(&self) -> Result<(), DomainError> {
        for (kind, change) in &self.kinds {
            if !KINDS.contains(&kind.as_str()) {
                return Err(DomainError::Validation(format!(
                    "{kind} is not a post kind"
                )));
            }
            check_lines(
                "headings",
                &change.skeleton,
                MAX_HEADINGS,
                MAX_HEADING_CHARS,
            )?;
            check_lines(
                "needs",
                &change.extra_needs,
                MAX_EXTRA_NEEDS,
                MAX_NEED_CHARS,
            )?;
            if !change.skeleton.is_empty() && change.skeleton.len() < 2 {
                return Err(DomainError::Validation(
                    "an outline needs at least two headings".to_owned(),
                ));
            }
        }
        Ok(())
    }
}

fn check_lines(
    what: &str,
    lines: &[String],
    max_count: usize,
    max_chars: usize,
) -> Result<(), DomainError> {
    if lines.len() > max_count {
        return Err(DomainError::Validation(format!(
            "at most {max_count} {what}"
        )));
    }
    for line in lines {
        let chars = line.trim().chars().count();
        if chars == 0 || chars > max_chars {
            return Err(DomainError::Validation(format!(
                "each of the {what} is 1 to {max_chars} characters"
            )));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with(kind: &str, skeleton: &[&str], needs: &[&str]) -> PostRecipes {
        let change = RecipeChange {
            skeleton: skeleton.iter().map(|s| (*s).to_owned()).collect(),
            extra_needs: needs.iter().map(|s| (*s).to_owned()).collect(),
        };
        PostRecipes {
            kinds: BTreeMap::from([(kind.to_owned(), change)]),
        }
    }

    #[test]
    fn nothing_changed_is_valid() {
        assert!(PostRecipes::default().validate().is_ok());
    }

    #[test]
    fn an_unknown_kind_is_refused() {
        assert!(with("essay", &["One", "Two"], &[]).validate().is_err());
    }

    #[test]
    fn an_outline_of_one_heading_is_refused_but_keeping_the_shipped_one_is_not() {
        assert!(with("tutorial", &["Only"], &[]).validate().is_err());
        assert!(with("tutorial", &[], &["Versions"]).validate().is_ok());
    }

    #[test]
    fn a_blank_or_overlong_heading_is_refused() {
        assert!(with("tutorial", &["One", "  "], &[]).validate().is_err());
        let long = "x".repeat(MAX_HEADING_CHARS + 1);
        assert!(with("tutorial", &["One", &long], &[]).validate().is_err());
    }
}
