//! A long post split into a series (docs/AGENT-PLAN.md §65.4, C5): the rules for what a proposed part must hold and how each
//! part's draft reads once its recap and its links to the neighbouring parts are added.

use super::error::DomainError;
use super::slug::Slug;

/// A series needs at least this many parts to be a series.
pub const MIN_PARTS: usize = 2;
/// More parts than this is a different project, not a split.
pub const MAX_PARTS: usize = 8;
/// The longest a part's title or its recap may be, in characters.
pub const MAX_TITLE_CHARS: usize = 120;
pub const MAX_RECAP_CHARS: usize = 400;

/// One proposed part: its title, the recap that opens it and the text it keeps from the original post.
#[derive(Debug, Clone)]
pub struct SplitPart {
    pub title: String,
    pub recap: String,
    pub body: String,
}

/// Checks the parts as a whole before any draft is made, so a bad proposal fails with nothing created.
pub fn validate_parts(parts: &[SplitPart]) -> Result<(), DomainError> {
    let invalid = |reason: String| Err(DomainError::Validation(reason));
    if !(MIN_PARTS..=MAX_PARTS).contains(&parts.len()) {
        return invalid(format!(
            "a series has {MIN_PARTS} to {MAX_PARTS} parts, not {}",
            parts.len()
        ));
    }
    for (index, part) in parts.iter().enumerate() {
        let number = index + 1;
        if part.title.trim().is_empty() || part.title.chars().count() > MAX_TITLE_CHARS {
            return invalid(format!(
                "part {number} needs a title of at most {MAX_TITLE_CHARS} characters"
            ));
        }
        if part.body.trim().is_empty() {
            return invalid(format!("part {number} has no text"));
        }
        if part.recap.chars().count() > MAX_RECAP_CHARS {
            return invalid(format!(
                "part {number}'s recap is over {MAX_RECAP_CHARS} characters"
            ));
        }
        // A recap is a plain sentence; a block in it would be a layout the author never looked at.
        if part.recap.contains(":::") || part.recap.contains("```") || part.recap.contains('\n') {
            return invalid(format!("part {number}'s recap must be one plain line"));
        }
    }
    Ok(())
}

/// The Markdown of part `index`: a recap line, the text, and links to the parts either side. `slugs` are the addresses the
/// drafts will have, in order, so the links are right before any draft exists.
pub fn part_markdown(parts: &[SplitPart], slugs: &[Slug], index: usize) -> String {
    let part = &parts[index];
    let mut out = String::new();
    if !part.recap.trim().is_empty() {
        let lead = if index == 0 {
            "In this part"
        } else {
            "Previously"
        };
        out.push_str(&format!("> **{lead}.** {}\n\n", part.recap.trim()));
    }
    out.push_str(part.body.trim());
    out.push_str("\n\n---\n\n");
    let link = |neighbour: usize, word: &str| {
        format!(
            "{word}: [{}](/writing/{})",
            parts[neighbour].title.trim(),
            slugs[neighbour].as_str()
        )
    };
    let mut links = Vec::new();
    if index > 0 {
        links.push(link(index - 1, "Previous"));
    }
    if index + 1 < parts.len() {
        links.push(link(index + 1, "Next"));
    }
    out.push_str(&links.join(" · "));
    out.push('\n');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(title: &str, recap: &str, body: &str) -> SplitPart {
        SplitPart {
            title: title.to_owned(),
            recap: recap.to_owned(),
            body: body.to_owned(),
        }
    }

    fn three() -> Vec<SplitPart> {
        vec![
            part(
                "Why locks exist",
                "The problem of shared state.",
                "## Why\n\nText one.",
            ),
            part(
                "Mutex and RwLock",
                "Part one set up the problem.",
                "## Mutex\n\nText two.",
            ),
            part(
                "Atomics",
                "Part two covered locks.",
                "## Atomics\n\nText three.",
            ),
        ]
    }

    fn slugs(parts: &[SplitPart]) -> Vec<Slug> {
        parts
            .iter()
            .map(|one| Slug::from_title(&one.title).unwrap())
            .collect()
    }

    #[test]
    fn a_single_part_or_nine_parts_are_not_a_series() {
        assert!(validate_parts(&three()[..1]).is_err());
        let nine: Vec<_> = (0..9).map(|n| part(&format!("P{n}"), "", "text")).collect();
        assert!(validate_parts(&nine).is_err());
        assert!(validate_parts(&three()).is_ok());
    }

    #[test]
    fn an_empty_part_or_a_recap_that_is_a_block_is_refused() {
        let mut empty = three();
        empty[1].body = "  ".to_owned();
        assert!(
            validate_parts(&empty)
                .unwrap_err()
                .to_string()
                .contains("part 2 has no text")
        );
        let mut block = three();
        block[2].recap = ":::callout note\nx\n:::".to_owned();
        assert!(
            validate_parts(&block)
                .unwrap_err()
                .to_string()
                .contains("part 3")
        );
    }

    #[test]
    fn the_first_part_links_only_forward_and_the_last_only_back() {
        let parts = three();
        let slugs = slugs(&parts);
        let first = part_markdown(&parts, &slugs, 0);
        let last = part_markdown(&parts, &slugs, 2);
        assert!(first.contains("Next: [Mutex and RwLock](/writing/mutex-and-rwlock)"));
        assert!(!first.contains("Previous"));
        assert!(last.contains("Previous: [Mutex and RwLock](/writing/mutex-and-rwlock)"));
        assert!(!last.contains("Next"));
    }

    #[test]
    fn a_middle_part_opens_with_its_recap_and_links_both_ways() {
        let parts = three();
        let middle = part_markdown(&parts, &slugs(&parts), 1);
        assert!(middle.starts_with("> **Previously.** Part one set up the problem.\n\n## Mutex"));
        assert!(middle.contains("Previous: [Why locks exist](/writing/why-locks-exist) · Next: [Atomics](/writing/atomics)"));
    }

    #[test]
    fn no_text_of_the_original_is_changed_or_dropped() {
        let parts = three();
        let md = part_markdown(&parts, &slugs(&parts), 0);
        assert!(md.contains("## Why\n\nText one."));
    }
}
