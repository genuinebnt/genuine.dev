//! "What changed" notes (ReaderPlus board): a line the author writes when a published
//! document changes in a way its readers should hear about.

use super::DomainError;

/// Long enough for "Fixed the ordering on line 8: ~~Relaxed~~ ++Release++.", short
/// enough to stay one line in the changes list.
pub const MAX_CHANGE_NOTE: usize = 280;

/// A change note: one line, not empty, at most `MAX_CHANGE_NOTE` characters.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChangeNote(String);

impl ChangeNote {
    /// Runs of whitespace, line breaks included, fold to one space: the list shows a
    /// note as a single line.
    pub fn parse(text: &str) -> Result<Self, DomainError> {
        let note = text.split_whitespace().collect::<Vec<_>>().join(" ");
        if note.is_empty() {
            return Err(DomainError::Validation(
                "a change note needs some text".to_owned(),
            ));
        }
        if note.chars().count() > MAX_CHANGE_NOTE {
            return Err(DomainError::Validation(format!(
                "a change note is at most {MAX_CHANGE_NOTE} characters"
            )));
        }
        Ok(Self(note))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folds_a_pasted_paragraph_onto_one_line() {
        let note = ChangeNote::parse("  Added a note\non `compare_exchange_weak`.\n").unwrap();
        assert_eq!(note.as_str(), "Added a note on `compare_exchange_weak`.");
    }

    #[test]
    fn rejects_an_empty_note_and_one_past_the_limit() {
        assert!(ChangeNote::parse(" \n ").is_err());
        assert!(ChangeNote::parse(&"x".repeat(MAX_CHANGE_NOTE)).is_ok());
        assert!(ChangeNote::parse(&"x".repeat(MAX_CHANGE_NOTE + 1)).is_err());
    }
}
