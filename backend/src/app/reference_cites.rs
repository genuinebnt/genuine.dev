//! Where each reference's cited sentence is in a document's body (AGENT-PLAN §39, R3): the anchors are searched for in
//! the blocks the editor's codec reads, so the answer is the one the editor gives for the same body.

use crate::domain::{CiteState, Reference};

/// One state per reference, in the references' order.
pub fn cite_states(body_markdown: &str, references: &[Reference]) -> Vec<CiteState> {
    let blocks = render::editor::block_texts(body_markdown);
    references
        .iter()
        .map(|reference| reference.cite_state(&blocks))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{ReferenceKind, TextQuote};

    fn tied_to(quote: &str) -> Reference {
        Reference {
            kind: ReferenceKind::Paper,
            title: "ABA".to_owned(),
            url: "https://example.com/aba".to_owned(),
            author: None,
            note: None,
            cite: Some(TextQuote {
                quote: quote.to_owned(),
                prefix: None,
                suffix: None,
            }),
        }
    }

    #[test]
    fn a_sentence_is_found_in_its_block_after_the_text_around_it_changed() {
        let references = [tied_to("a recycled address looks identical")];
        let before = "Intro.\n\nSo a recycled address looks identical to the old one.";
        let after =
            "A new opening.\n\nIntro.\n\nSo a recycled address looks identical to the old one.";
        assert_eq!(
            cite_states(before, &references),
            [CiteState::Found {
                block: 1,
                exact: true
            }]
        );
        assert_eq!(
            cite_states(after, &references),
            [CiteState::Found {
                block: 2,
                exact: true
            }]
        );
    }

    #[test]
    fn a_sentence_inside_a_list_item_is_found_and_a_deleted_one_is_gone() {
        let references = [tied_to("use hazard pointers"), tied_to("tag the pointer")];
        let body = "Intro.\n\n- Prefer to use hazard pointers here.\n- Or something else.";
        assert_eq!(
            cite_states(body, &references),
            [
                CiteState::Found {
                    block: 1,
                    exact: true
                },
                CiteState::Gone
            ]
        );
    }
}
