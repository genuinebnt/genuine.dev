//! The metadata of a post as typed keys with rules (docs/AGENT-PLAN.md §39 "A metadata registry"). A proposal that changes a
//! title, a summary, tags or an image's alt text, and any check of a post's stored `metadata`, reads its limits and its
//! wording from here, so the assistant's tool and the stored keys cannot drift apart.
//!
//! Unknown keys are left alone: `documents.metadata` also holds what other features keep there (references, notify, the
//! reading-path fields), and a registry that refused them would break saves of posts written before it.

use serde_json::Value;

use super::Status;

/// A rule a value broke, in words fit to show the owner or hand back to the model.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violation(pub String);

impl std::fmt::Display for Violation {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

pub const TITLE_MAX: usize = 200;
pub const SUMMARY_MAX: usize = 400;
/// The most of a summary that lists and search results show before they cut it.
pub const SUMMARY_SHOWN: usize = 160;
pub const TAGS_MAX: usize = 12;
pub const TAG_MAX: usize = 40;
pub const ALT_MAX: usize = 300;

/// The title, trimmed: one to [`TITLE_MAX`] characters.
pub fn title(text: &str) -> Result<String, Violation> {
    let text = text.trim();
    if text.is_empty() || text.chars().count() > TITLE_MAX {
        return Err(Violation(format!("a title is 1 to {TITLE_MAX} characters")));
    }
    Ok(text.to_owned())
}

/// The summary, trimmed: empty, or up to [`SUMMARY_MAX`] characters.
pub fn summary(text: &str) -> Result<String, Violation> {
    let text = text.trim();
    if text.chars().count() > SUMMARY_MAX {
        return Err(Violation(format!(
            "a summary is at most {SUMMARY_MAX} characters"
        )));
    }
    Ok(text.to_owned())
}

/// The tags as stored: trimmed, without a leading `#`, lower case, no empty or repeated one, at most [`TAGS_MAX`] of at most
/// [`TAG_MAX`] characters, none with a comma (the editor's tag field is comma separated).
pub fn tags(tags: &[String]) -> Result<Vec<String>, Violation> {
    let mut out: Vec<String> = Vec::new();
    for tag in tags {
        let tag = tag.trim().trim_start_matches('#').to_lowercase();
        if tag.is_empty() || out.contains(&tag) {
            continue;
        }
        if tag.chars().count() > TAG_MAX || tag.contains(',') {
            return Err(Violation(format!(
                "the tag `{tag}` is too long or holds a comma; a tag is at most {TAG_MAX} characters"
            )));
        }
        out.push(tag);
    }
    if out.len() > TAGS_MAX {
        return Err(Violation(format!("a post takes at most {TAGS_MAX} tags")));
    }
    Ok(out)
}

/// An image's alt text, trimmed: one line of at most [`ALT_MAX`] characters with no `]`, which would end it early.
pub fn alt_text(text: &str) -> Result<String, Violation> {
    let text = text.trim();
    if text.chars().count() > ALT_MAX || text.contains(['\n', ']']) {
        return Err(Violation(format!(
            "alt text is one line of at most {ALT_MAX} characters with no `]`"
        )));
    }
    Ok(text.to_owned())
}

/// What a stored key holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Shape {
    Text,
    TextList,
    Number,
    /// `YYYY-MM-DD`, as the due date is kept.
    Day,
    Flag,
}

/// Marks a document with words the owner has not vouched for: it came in from a gist, a notebook, a file or a code project, or
/// was drafted from web pages. `true`, kept for as long as the document is. See `infra::agent::imported_drafts`.
pub const IMPORTED: &str = "imported";

/// Whether a document's words may be someone else's: it was imported, and the owner has not put their name to it by publishing it.
pub fn holds_imported_words(status: Status, metadata: &Value) -> bool {
    status != Status::Published && metadata[IMPORTED] == true
}

/// The stored keys the editor writes and their shape, in the order the Details form shows them.
const STORED: &[(&str, Shape)] = &[
    ("tags", Shape::TextList),
    ("topic", Shape::Text),
    ("glyph", Shape::Text),
    ("level", Shape::Text),
    ("maturity", Shape::Text),
    ("postKind", Shape::Text),
    ("promise", Shape::Text),
    ("coverAlt", Shape::Text),
    ("readFirst", Shape::TextList),
    ("goal", Shape::Number),
    ("due", Shape::Day),
    (IMPORTED, Shape::Flag),
];

/// What is the author's own business: what the post promises, what each section is for, and that it was imported. No public
/// answer carries it.
const OWNER_ONLY: &[&str] = &["promise", "purposes", IMPORTED];

/// `metadata` as readers may have it.
pub fn for_readers(mut metadata: Value) -> Value {
    if let Some(keys) = metadata.as_object_mut() {
        for key in OWNER_ONLY {
            keys.remove(*key);
        }
    }
    metadata
}

fn is_day(text: &str) -> bool {
    let bytes = text.as_bytes();
    bytes.len() == 10
        && bytes.iter().enumerate().all(|(index, byte)| match index {
            4 | 7 => *byte == b'-',
            _ => byte.is_ascii_digit(),
        })
}

fn fits(shape: Shape, value: &Value) -> bool {
    match shape {
        Shape::Text => value.is_string(),
        Shape::TextList => value
            .as_array()
            .is_some_and(|list| list.iter().all(Value::is_string)),
        Shape::Number => value.is_number(),
        Shape::Flag => value.is_boolean(),
        Shape::Day => value.as_str().is_some_and(is_day),
    }
}

/// The problems with a post's stored `metadata`: a key the editor writes that holds the wrong kind of value, and tags that
/// break [`tags`]. Keys the registry does not know are not problems.
pub fn check_stored(metadata: &Value) -> Vec<Violation> {
    let Some(object) = metadata.as_object() else {
        return vec![Violation(
            "metadata is a set of keys, not a single value".to_owned(),
        )];
    };
    let mut problems: Vec<Violation> = STORED
        .iter()
        .filter_map(|(key, shape)| {
            let value = object.get(*key)?;
            (!fits(*shape, value)).then(|| {
                Violation(format!(
                    "`{key}` should be {}",
                    match shape {
                        Shape::Text => "text",
                        Shape::TextList => "a list of text",
                        Shape::Number => "a number",
                        Shape::Day => "a day written YYYY-MM-DD",
                        Shape::Flag => "yes or no",
                    }
                ))
            })
        })
        .collect();
    if let Some(list) = object.get("tags").and_then(Value::as_array) {
        let words: Vec<String> = list
            .iter()
            .filter_map(|tag| tag.as_str().map(str::to_owned))
            .collect();
        if let Err(violation) = tags(&words) {
            problems.push(violation);
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn an_imported_draft_holds_someone_elses_words_until_it_is_published() {
        let imported = json!({ "imported": true });

        assert!(holds_imported_words(Status::Draft, &imported));
        assert!(holds_imported_words(Status::Scheduled, &imported));
        assert!(!holds_imported_words(Status::Published, &imported));
        assert!(!holds_imported_words(Status::Draft, &json!({})));
    }

    #[test]
    fn readers_never_get_the_authors_notes() {
        let stored = json!({ "topic": "rust", "promise": "build a queue", "purposes": [{ "heading": "Why", "line": "Show it" }] });

        assert_eq!(for_readers(stored), json!({ "topic": "rust" }));
    }

    #[test]
    fn tags_are_cleaned_and_a_repeat_or_empty_one_is_dropped() {
        let given = ["  #Rust ", "rust", "", "WAL"].map(str::to_owned);

        assert_eq!(tags(&given).expect("tags"), ["rust", "wal"]);
    }

    #[test]
    fn a_tag_with_a_comma_is_refused_because_the_editors_tag_field_would_split_it() {
        assert!(tags(&["a,b".to_owned()]).is_err());
    }

    #[test]
    fn a_post_takes_at_most_twelve_tags() {
        let many: Vec<String> = (0..13).map(|n| format!("t{n}")).collect();

        assert!(tags(&many).expect_err("too many").0.contains("at most 12"));
    }

    #[test]
    fn alt_text_must_be_one_line_without_a_closing_bracket() {
        assert!(alt_text("a timeline of three threads").is_ok());
        assert!(alt_text("two\nlines").is_err());
        assert!(alt_text("ends ] early").is_err());
    }

    #[test]
    fn a_summary_may_be_empty_but_a_title_may_not() {
        assert_eq!(summary("  ").expect("empty summary"), "");
        assert!(title("  ").is_err());
    }

    #[test]
    fn stored_metadata_with_a_key_of_the_wrong_kind_is_reported_by_key() {
        let problems = check_stored(
            &json!({ "goal": "lots", "due": "next week", "topic": "databases", "references": [] }),
        );

        let said: Vec<String> = problems.iter().map(ToString::to_string).collect();
        assert_eq!(
            said,
            [
                "`goal` should be a number",
                "`due` should be a day written YYYY-MM-DD"
            ]
        );
    }

    #[test]
    fn stored_metadata_the_registry_does_not_know_is_left_alone() {
        assert!(
            check_stored(&json!({ "notify": false, "wiki": { "book": "x" }, "due": "2026-12-25" }))
                .is_empty()
        );
    }
}
