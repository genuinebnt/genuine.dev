//! The glossary (Extras board): a term and its one-sentence definition.

use super::DomainError;

pub const MAX_TERM: usize = 60;
pub const MAX_DEFINITION: usize = 400;

/// A glossary entry. The term is one line the way readers will meet it in a post, the
/// definition a short paragraph; both fold their whitespace so a pasted block stays tidy.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GlossaryEntry {
    term: String,
    definition: String,
}

fn folded(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

impl GlossaryEntry {
    pub fn parse(term: &str, definition: &str) -> Result<Self, DomainError> {
        let term = folded(term);
        let definition = folded(definition);
        if term.is_empty() || term.chars().count() > MAX_TERM {
            return Err(DomainError::Validation(format!(
                "a term is 1-{MAX_TERM} characters"
            )));
        }
        if definition.is_empty() || definition.chars().count() > MAX_DEFINITION {
            return Err(DomainError::Validation(format!(
                "a definition is 1-{MAX_DEFINITION} characters"
            )));
        }
        Ok(Self { term, definition })
    }

    pub fn term(&self) -> &str {
        &self.term
    }

    pub fn definition(&self) -> &str {
        &self.definition
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folds_whitespace_in_both_fields() {
        let entry = GlossaryEntry::parse("  Memory \n order ", "Which writes\n other threads see.")
            .unwrap();
        assert_eq!(entry.term(), "Memory order");
        assert_eq!(entry.definition(), "Which writes other threads see.");
    }

    #[test]
    fn rejects_an_empty_or_overlong_term_and_definition() {
        assert!(GlossaryEntry::parse(" ", "x").is_err());
        assert!(GlossaryEntry::parse(&"t".repeat(MAX_TERM + 1), "x").is_err());
        assert!(GlossaryEntry::parse("t", "").is_err());
        assert!(GlossaryEntry::parse("t", &"d".repeat(MAX_DEFINITION + 1)).is_err());
        assert!(GlossaryEntry::parse(&"t".repeat(MAX_TERM), &"d".repeat(MAX_DEFINITION)).is_ok());
    }
}
