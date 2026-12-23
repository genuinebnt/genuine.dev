//! The drawing a post's author chose for its cover, kept in the document's `metadata.cover`: an animation of the site's
//! catalogue by its id, and the seed that sets its details. The catalogue itself lives with the drawings, in the frontend.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// The longest id the catalogue uses is under forty characters.
const MOTIF_MAX: usize = 64;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DrawnCover {
    motif: String,
    seed: u32,
}

impl DrawnCover {
    pub const METADATA_KEY: &'static str = "cover";

    /// The cover when its id is one the catalogue could have: small letters and digits in words joined by single hyphens.
    pub fn checked(self) -> Result<Self, DomainError> {
        let is_word = |word: &str| {
            !word.is_empty()
                && word
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
        };
        if self.motif.len() <= MOTIF_MAX && self.motif.split('-').all(is_word) {
            Ok(self)
        } else {
            Err(DomainError::Validation(
                "a cover is named by its id in the catalogue, like ds-queue".to_owned(),
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(motif: &str) -> Result<DrawnCover, DomainError> {
        DrawnCover {
            motif: motif.to_owned(),
            seed: 7,
        }
        .checked()
    }

    #[test]
    fn takes_an_id_of_the_catalogue_and_nothing_that_could_carry_markup() {
        assert!(named("ds-queue").is_ok());
        for motif in ["", "-", "ds--queue", "DS-queue", "a b", "<svg>", "x\"y"] {
            assert!(named(motif).is_err(), "{motif:?} should be refused");
        }
    }
}
