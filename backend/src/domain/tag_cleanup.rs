//! Tag cleanup: spotting near-duplicate tags and rewriting a document's tag list when tags
//! are merged, renamed or deleted. Tags are the free-form strings in `metadata.tags`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::DomainError;

const MAX_TAG_LENGTH: usize = 40;

/// The longest description a tag can carry, the same as a topic's.
pub const MAX_TAG_DESCRIPTION: usize = 280;

/// A tag as used across the documents that carry it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TagUse {
    pub tag: String,
    pub documents: usize,
}

/// A tag with the sentence readers see for it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TagNote {
    pub tag: String,
    pub description: String,
}

/// A tag description as stored: trimmed, at most [`MAX_TAG_DESCRIPTION`] characters. Empty means none.
pub fn parse_tag_description(raw: &str) -> Result<String, DomainError> {
    let description = raw.trim();
    if description.chars().count() > MAX_TAG_DESCRIPTION {
        return Err(DomainError::Validation(format!(
            "a tag description is at most {MAX_TAG_DESCRIPTION} characters"
        )));
    }
    Ok(description.to_owned())
}

/// A tag name as stored: trimmed and lower-cased, matching how readers see tags.
pub fn parse_tag(raw: &str) -> Result<String, DomainError> {
    let tag = raw.trim().to_lowercase();
    if tag.is_empty() {
        return Err(DomainError::Validation("a tag cannot be empty".to_owned()));
    }
    if tag.chars().count() > MAX_TAG_LENGTH {
        return Err(DomainError::Validation(format!(
            "a tag is at most {MAX_TAG_LENGTH} characters"
        )));
    }
    if tag.contains(',') {
        return Err(DomainError::Validation(
            "a tag cannot contain a comma".to_owned(),
        ));
    }
    Ok(tag)
}

/// What two spellings of one tag have in common: `Rust`, `rust` and `rusts` all read `rust`,
/// and `web-security` matches `web security` and `websecurity`.
fn fingerprint(tag: &str) -> String {
    let letters: String = tag
        .chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect();
    match letters.strip_suffix('s') {
        Some(singular) if singular.chars().count() > 2 => singular.to_owned(),
        _ => letters,
    }
}

/// Groups of two or more tags that look like one tag spelled differently, most-used first
/// inside each group so the likeliest survivor leads.
pub fn near_duplicate_groups(uses: &[TagUse]) -> Vec<Vec<TagUse>> {
    let mut by_fingerprint: BTreeMap<String, Vec<TagUse>> = BTreeMap::new();
    for usage in uses {
        by_fingerprint
            .entry(fingerprint(&usage.tag))
            .or_default()
            .push(usage.clone());
    }
    by_fingerprint
        .into_values()
        .filter(|group| group.len() > 1)
        .map(|mut group| {
            group.sort_by(|a, b| {
                b.documents
                    .cmp(&a.documents)
                    .then_with(|| a.tag.cmp(&b.tag))
            });
            group
        })
        .collect()
}

/// `tags` with every tag in `from` replaced by `into` (or dropped when `into` is `None`).
/// Order is kept, the replacement lands where its first source stood, and no tag repeats.
pub fn rewrite_tags(tags: &[String], from: &[String], into: Option<&str>) -> Vec<String> {
    let mut out: Vec<String> = Vec::with_capacity(tags.len());
    for tag in tags {
        let lowered = tag.trim().to_lowercase();
        let replacement = if from.contains(&lowered) {
            match into {
                Some(target) => target.to_owned(),
                None => continue,
            }
        } else {
            lowered
        };
        if !out.contains(&replacement) {
            out.push(replacement);
        }
    }
    out
}

/// One document's tag list exactly as stored.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DocumentTags {
    pub id: Uuid,
    pub tags: Vec<String>,
}

/// What the alias table says about one old spelling; `None` is no row.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AliasState {
    pub alias: String,
    pub tag: Option<String>,
}

/// The part of the tag data one cleanup touched, at one moment: the documents it changed and the alias rows it wrote.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TagState {
    pub documents: Vec<DocumentTags>,
    pub aliases: Vec<AliasState>,
}

/// A cleanup that was made, with the state before and after it so it can be taken back exactly (a merge cannot be undone
/// from the new tag list alone: which documents carried the old spelling, and how each other tag was written, is lost).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagRewrite {
    pub changed: usize,
    pub before: TagState,
    pub after: TagState,
}

impl TagRewrite {
    /// Drops the alias keys the cleanup looked at but did not change, so the journal keeps only what an undo must put back.
    pub fn without_unchanged_aliases(mut self) -> Self {
        let mut kept_before = Vec::new();
        let mut kept_after = Vec::new();
        for (was, now) in self.before.aliases.into_iter().zip(self.after.aliases) {
            if was != now {
                kept_before.push(was);
                kept_after.push(now);
            }
        }
        self.before.aliases = kept_before;
        self.after.aliases = kept_after;
        self
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tag_description_is_trimmed_and_may_be_empty() {
        assert_eq!(
            parse_tag_description("  Ownership and borrowing.  ").unwrap(),
            "Ownership and borrowing."
        );
        assert_eq!(parse_tag_description("   ").unwrap(), "");
    }

    #[test]
    fn tag_description_over_the_limit_is_refused() {
        assert!(parse_tag_description(&"a".repeat(MAX_TAG_DESCRIPTION)).is_ok());
        assert!(parse_tag_description(&"a".repeat(MAX_TAG_DESCRIPTION + 1)).is_err());
    }

    fn used(tag: &str, documents: usize) -> TagUse {
        TagUse {
            tag: tag.to_owned(),
            documents,
        }
    }

    fn strings(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| (*s).to_owned()).collect()
    }

    #[test]
    fn groups_case_plural_and_hyphen_variants() {
        let groups = near_duplicate_groups(&[
            used("rust", 9),
            used("Rust", 2),
            used("web-security", 3),
            used("web security", 1),
            used("go", 4),
        ]);
        assert_eq!(groups.len(), 2);
        assert_eq!(groups[0][0].tag, "rust");
        assert_eq!(groups[1][0].tag, "web-security");
    }

    #[test]
    fn leaves_short_words_alone_when_stripping_plurals() {
        assert!(near_duplicate_groups(&[used("os", 1), used("o", 1)]).is_empty());
    }

    #[test]
    fn merge_keeps_position_and_never_repeats_a_tag() {
        let tags = strings(&["Rustlang", "async", "rust"]);
        assert_eq!(
            rewrite_tags(&tags, &strings(&["rustlang"]), Some("rust")),
            ["rust", "async"]
        );
    }

    #[test]
    fn delete_drops_the_tag_only() {
        let tags = strings(&["draft-idea", "rust"]);
        assert_eq!(
            rewrite_tags(&tags, &strings(&["draft-idea"]), None),
            ["rust"]
        );
    }

    #[test]
    fn rejects_blank_and_comma_tags() {
        assert!(parse_tag("  ").is_err());
        assert!(parse_tag("a,b").is_err());
        assert_eq!(parse_tag(" Rust ").unwrap(), "rust");
    }
}
