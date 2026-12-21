//! "Edit with AI" on an admin form (docs/AGENT-PLAN.md §65.3): which fields of which form the model may be asked to
//! reword, and what a proposed value must look like before the form is shown it.
//!
//! The set of forms is closed ([`EditKind`]) and each form's fields are listed by hand ([`EditKind::fields`]). A field that
//! is not listed cannot be sent or returned, so a secret (a password, a key, a token) cannot reach the model by being
//! added to a form later: it would have to be added here, and the test below names every secret in the settings model.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// The admin forms and list rows that hold the owner's own words.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EditKind {
    /// The Document tab: title, summary, tags, search and share text, cover alt text.
    Document,
    Series,
    Topic,
    GlossaryTerm,
    Idea,
    /// One entry of a post's reference list; its address is never offered.
    Reference,
    /// A redirect's target; the old address names the rule and stays.
    Redirect,
    /// The site's tagline.
    SiteText,
    /// A tag: its name (a rename) and the sentence readers see for it.
    Tag,
    /// The note on the next newsletter digest: its subject and intro.
    DigestNote,
}

/// What a field's value looks like, which is also what a proposal is checked against.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FieldShape {
    /// One line of text.
    Line { max_chars: usize },
    /// Prose that may run over several lines.
    Paragraph { max_chars: usize },
    /// One entry per line, empty lines dropped.
    Lines {
        max_lines: usize,
        max_line_chars: usize,
    },
    /// A comma-separated list of lowercase tags.
    Tags { max_count: usize },
    /// One lowercase tag.
    Tag,
    /// A site path such as `/writing/new-name`.
    SitePath,
}

impl FieldShape {
    /// What the prompt tells the model about the value it writes.
    pub fn describe(self) -> String {
        match self {
            FieldShape::Line { max_chars } => format!("one line, at most {max_chars} characters"),
            FieldShape::Paragraph { max_chars } => format!("text, at most {max_chars} characters"),
            FieldShape::Lines {
                max_lines,
                max_line_chars,
            } => format!(
                "one entry per line, at most {max_lines} lines of {max_line_chars} characters"
            ),
            FieldShape::Tags { max_count } => {
                format!("lowercase tags separated by commas, at most {max_count}")
            }
            FieldShape::Tag => {
                format!("one lowercase tag, at most {TAG_MAX_CHARS} characters")
            }
            FieldShape::SitePath => {
                "a site path starting with /, for example /writing/a-post".to_owned()
            }
        }
    }

    /// Whether a list-shaped answer (a JSON array of strings) is a fair way to give this value.
    pub fn is_list(self) -> bool {
        matches!(self, FieldShape::Lines { .. } | FieldShape::Tags { .. })
    }
}

/// One editable field of a form.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FieldSpec {
    /// The key in the request and the answer.
    pub name: &'static str,
    /// What the form calls it; the prompt uses it so an instruction like "shorten the description" lands on the right field.
    pub label: &'static str,
    pub shape: FieldShape,
}

const TAG_MAX_CHARS: usize = 40;
/// Prefixes the frontend serves nothing from, so a redirect to one would be a dead end.
const RESERVED_PATH_PREFIXES: [&str; 3] = ["/api", "/admin", "/_next"];
const PATH_MAX_CHARS: usize = 200;

const fn line(name: &'static str, label: &'static str, max_chars: usize) -> FieldSpec {
    FieldSpec {
        name,
        label,
        shape: FieldShape::Line { max_chars },
    }
}

const fn paragraph(name: &'static str, label: &'static str, max_chars: usize) -> FieldSpec {
    FieldSpec {
        name,
        label,
        shape: FieldShape::Paragraph { max_chars },
    }
}

const DOCUMENT: &[FieldSpec] = &[
    line("title", "Title", 140),
    paragraph("summary", "Summary", 160),
    FieldSpec {
        name: "tags",
        label: "Tags",
        shape: FieldShape::Tags { max_count: 12 },
    },
    paragraph("meta_description", "Meta description", 160),
    line("share_title", "Share title", 120),
    line("cover_alt", "Cover alt text", 200),
];

const SERIES: &[FieldSpec] = &[
    line("name", "Name", 120),
    paragraph("description", "Description", 600),
    paragraph("completion", "When finished", 280),
    FieldSpec {
        name: "planned_parts",
        label: "Planned parts",
        shape: FieldShape::Lines {
            max_lines: 30,
            max_line_chars: 120,
        },
    },
];

const TOPIC: &[FieldSpec] = &[
    line("label", "Label", 40),
    paragraph("description", "Description", 280),
];

const GLOSSARY_TERM: &[FieldSpec] = &[
    line("term", "Term", 60),
    paragraph("definition", "Definition", 400),
];

const IDEA: &[FieldSpec] = &[line("title", "Title", 120), paragraph("note", "Note", 500)];

const REFERENCE: &[FieldSpec] = &[
    line("title", "Title", 200),
    line("author", "Author, channel or site", 120),
    paragraph("note", "Why it is listed", 400),
];

const REDIRECT: &[FieldSpec] = &[FieldSpec {
    name: "to",
    label: "Target",
    shape: FieldShape::SitePath,
}];

const SITE_TEXT: &[FieldSpec] = &[line("tagline", "Tagline", 140)];

const TAG: &[FieldSpec] = &[
    FieldSpec {
        name: "name",
        label: "Name",
        shape: FieldShape::Tag,
    },
    paragraph("description", "Description", 280),
];

const DIGEST_NOTE: &[FieldSpec] = &[
    line("subject", "Subject", 120),
    paragraph("intro", "Intro", 600),
];

impl EditKind {
    pub const ALL: [EditKind; 10] = [
        EditKind::Document,
        EditKind::Series,
        EditKind::Topic,
        EditKind::GlossaryTerm,
        EditKind::Idea,
        EditKind::Reference,
        EditKind::Redirect,
        EditKind::SiteText,
        EditKind::Tag,
        EditKind::DigestNote,
    ];

    /// The fields the model may be asked to reword on this form. Everything else on the form (addresses, switches,
    /// numbers, colours, anything secret) is never sent and never accepted back.
    pub fn fields(self) -> &'static [FieldSpec] {
        match self {
            EditKind::Document => DOCUMENT,
            EditKind::Series => SERIES,
            EditKind::Topic => TOPIC,
            EditKind::GlossaryTerm => GLOSSARY_TERM,
            EditKind::Idea => IDEA,
            EditKind::Reference => REFERENCE,
            EditKind::Redirect => REDIRECT,
            EditKind::SiteText => SITE_TEXT,
            EditKind::Tag => TAG,
            EditKind::DigestNote => DIGEST_NOTE,
        }
    }

    pub fn field(self, name: &str) -> Option<&'static FieldSpec> {
        self.fields().iter().find(|spec| spec.name == name)
    }

    /// How the prompt names the thing being edited.
    pub fn noun(self) -> &'static str {
        match self {
            EditKind::Document => "document's details",
            EditKind::Series => "series",
            EditKind::Topic => "topic",
            EditKind::GlossaryTerm => "glossary term",
            EditKind::Idea => "post idea",
            EditKind::Reference => "reference",
            EditKind::Redirect => "redirect",
            EditKind::SiteText => "site text",
            EditKind::Tag => "tag",
            EditKind::DigestNote => "note on the next newsletter digest",
        }
    }
}

/// The most characters one current value may hold in a request: a long field is still only one field, but the request
/// must not be a way to push a document through the model.
pub const MAX_CURRENT_VALUE_CHARS: usize = 4_000;

/// Takes the form's current values and refuses anything the kind does not list. Each value is trimmed and kept as sent
/// (not reshaped), because the diff compares against what the form holds.
pub fn check_current_values(
    kind: EditKind,
    sent: &BTreeMap<String, String>,
) -> Result<BTreeMap<&'static str, String>, DomainError> {
    let mut accepted = BTreeMap::new();
    for (name, value) in sent {
        let spec = kind.field(name).ok_or_else(|| {
            DomainError::Validation(format!("`{name}` is not a field the assistant edits here"))
        })?;
        if value.chars().count() > MAX_CURRENT_VALUE_CHARS {
            return Err(DomainError::Validation(format!(
                "{} is too long to send",
                spec.label
            )));
        }
        accepted.insert(spec.name, value.clone());
    }
    if accepted.is_empty() {
        return Err(DomainError::Validation(
            "send at least one field to edit".to_owned(),
        ));
    }
    Ok(accepted)
}

/// Checks a value the model proposed against the field's shape and returns it in the form's own spelling (trimmed, tags
/// lowercased and comma-separated, one entry per line). The error says what is wrong in words the model can act on.
pub fn normalise_proposal(spec: &FieldSpec, raw: &str) -> Result<String, String> {
    let text = raw.trim();
    match spec.shape {
        FieldShape::Line { max_chars } => {
            if text.is_empty() {
                return Err("is empty".to_owned());
            }
            if text.contains('\n') {
                return Err("must be one line".to_owned());
            }
            if text.chars().any(char::is_control) {
                return Err("has a control character".to_owned());
            }
            within(text, max_chars)?;
            Ok(text.to_owned())
        }
        FieldShape::Paragraph { max_chars } => {
            if text.is_empty() {
                return Err("is empty".to_owned());
            }
            within(text, max_chars)?;
            Ok(text.to_owned())
        }
        FieldShape::Lines {
            max_lines,
            max_line_chars,
        } => {
            let lines: Vec<&str> = text
                .lines()
                .map(str::trim)
                .filter(|entry| !entry.is_empty())
                .collect();
            if lines.len() > max_lines {
                return Err(format!("has {} lines, at most {max_lines}", lines.len()));
            }
            if let Some(long) = lines
                .iter()
                .find(|entry| entry.chars().count() > max_line_chars)
            {
                return Err(format!(
                    "has a line of {} characters, at most {max_line_chars}: {long}",
                    long.chars().count()
                ));
            }
            Ok(lines.join("\n"))
        }
        FieldShape::Tags { max_count } => {
            let mut tags: Vec<String> = Vec::new();
            for entry in text.split(',') {
                let tag = parse_tag(entry)?;
                if !tags.contains(&tag) {
                    tags.push(tag);
                }
            }
            if tags.len() > max_count {
                return Err(format!("has {} tags, at most {max_count}", tags.len()));
            }
            Ok(tags.join(", "))
        }
        FieldShape::Tag => parse_tag(text),
        FieldShape::SitePath => parse_site_path(text),
    }
}

fn within(text: &str, max_chars: usize) -> Result<(), String> {
    let count = text.chars().count();
    if count > max_chars {
        Err(format!("is {count} characters, at most {max_chars}"))
    } else {
        Ok(())
    }
}

/// One tag: lowercase words, digits and single hyphens, as the editor's tag input writes them.
fn parse_tag(entry: &str) -> Result<String, String> {
    let tag = entry.trim().trim_start_matches('#').to_lowercase();
    if tag.is_empty() {
        return Err("has an empty tag".to_owned());
    }
    if tag.chars().count() > TAG_MAX_CHARS {
        return Err(format!("has a tag over {TAG_MAX_CHARS} characters: {tag}"));
    }
    let allowed = |c: char| c.is_alphanumeric() || c == '-' || c == ' ' || c == '.' || c == '+';
    if !tag.chars().all(allowed) {
        return Err(format!(
            "has a tag with characters a tag cannot hold: {tag}"
        ));
    }
    Ok(tag)
}

/// A site path as redirect rules hold it: one leading `/`, no query, fragment or spaces, nowhere the site serves nothing.
fn parse_site_path(text: &str) -> Result<String, String> {
    if !text.starts_with('/') || text.starts_with("//") {
        return Err("must be a site path starting with one /".to_owned());
    }
    if text.contains(['?', '#', ' ', '\n']) {
        return Err("must not hold a query, a fragment or a space".to_owned());
    }
    if text.chars().count() > PATH_MAX_CHARS {
        return Err(format!("is longer than {PATH_MAX_CHARS} characters"));
    }
    let path = text.trim_end_matches('/');
    let path = if path.is_empty() { "/" } else { path };
    if RESERVED_PATH_PREFIXES
        .iter()
        .any(|prefix| path == *prefix || path.starts_with(&format!("{prefix}/")))
    {
        return Err("points at a part of the site that serves no pages".to_owned());
    }
    Ok(path.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{AiSettings, EmbeddingSettings};

    fn spec(kind: EditKind, name: &str) -> &'static FieldSpec {
        kind.field(name).expect("the field exists")
    }

    const SECRET_FRAGMENTS: [&str; 6] =
        ["key", "token", "secret", "password", "passphrase", "smtp"];

    /// The names of every field of a serialised settings value that holds a secret.
    fn secret_names(value: &serde_json::Value) -> Vec<String> {
        value
            .as_object()
            .expect("settings serialise to an object")
            .keys()
            .filter(|name| SECRET_FRAGMENTS.iter().any(|secret| name.contains(secret)))
            .cloned()
            .collect()
    }

    #[test]
    fn every_secret_field_of_the_settings_models_is_outside_every_kind() {
        let ai = AiSettings {
            api_key: Some("sk-secret".to_owned()),
            ..AiSettings::default_unconfigured()
        };
        let embeddings = EmbeddingSettings {
            api_key: Some("sk-secret".to_owned()),
            ..EmbeddingSettings::default_unconfigured()
        };
        let mut secrets = secret_names(&serde_json::to_value(ai).unwrap());
        secrets.extend(secret_names(&serde_json::to_value(embeddings).unwrap()));
        assert!(
            secrets.contains(&"api_key".to_owned()),
            "the settings models no longer name their key the way this test looks for: {secrets:?}"
        );
        // The sign-in forms' own fields (api/auth.rs) are secrets too.
        secrets
            .extend(["passphrase", "current_password", "new_password", "token"].map(str::to_owned));
        for kind in EditKind::ALL {
            for secret in &secrets {
                assert!(
                    kind.field(secret).is_none(),
                    "{kind:?} lists the secret field `{secret}`"
                );
            }
        }
    }

    #[test]
    fn no_field_name_of_any_kind_looks_like_a_secret() {
        for kind in EditKind::ALL {
            for field in kind.fields() {
                assert!(
                    !SECRET_FRAGMENTS
                        .iter()
                        .any(|secret| field.name.contains(secret)),
                    "{kind:?}.{} looks like a secret",
                    field.name
                );
            }
        }
    }

    #[test]
    fn every_kind_lists_at_least_one_field_and_no_name_twice() {
        for kind in EditKind::ALL {
            let names: Vec<_> = kind.fields().iter().map(|field| field.name).collect();
            assert!(!names.is_empty(), "{kind:?} lists no fields");
            let mut unique = names.clone();
            unique.sort_unstable();
            unique.dedup();
            assert_eq!(unique.len(), names.len(), "{kind:?} repeats a field");
        }
    }

    #[test]
    fn a_field_the_kind_does_not_list_is_refused_with_its_name() {
        let sent = BTreeMap::from([("api_key".to_owned(), "sk-123".to_owned())]);
        let refused = check_current_values(EditKind::SiteText, &sent).unwrap_err();
        assert!(refused.to_string().contains("api_key"), "{refused}");
    }

    #[test]
    fn a_listed_field_of_another_kind_is_refused_too() {
        let sent = BTreeMap::from([("definition".to_owned(), "x".to_owned())]);
        assert!(check_current_values(EditKind::Series, &sent).is_err());
    }

    #[test]
    fn a_tag_can_have_its_name_and_description_edited() {
        let names: Vec<_> = EditKind::Tag
            .fields()
            .iter()
            .map(|field| field.name)
            .collect();
        assert_eq!(names, ["name", "description"]);
        assert!(normalise_proposal(spec(EditKind::Tag, "description"), &"a".repeat(281)).is_err());
        assert_eq!(
            normalise_proposal(
                spec(EditKind::Tag, "description"),
                "  Ownership, borrowing and lifetimes.  "
            )
            .unwrap(),
            "Ownership, borrowing and lifetimes."
        );
    }

    #[test]
    fn a_request_with_no_fields_is_refused() {
        assert!(check_current_values(EditKind::Series, &BTreeMap::new()).is_err());
    }

    #[test]
    fn a_current_value_past_the_limit_is_refused() {
        let sent = BTreeMap::from([(
            "description".to_owned(),
            "x".repeat(MAX_CURRENT_VALUE_CHARS + 1),
        )]);
        assert!(check_current_values(EditKind::Series, &sent).is_err());
    }

    #[test]
    fn a_line_field_refuses_two_lines_and_a_long_value() {
        let title = spec(EditKind::Series, "name");
        assert_eq!(
            normalise_proposal(title, "  Lock-free in Rust \n").unwrap(),
            "Lock-free in Rust"
        );
        assert!(normalise_proposal(title, "one\ntwo").is_err());
        assert!(normalise_proposal(title, &"a".repeat(121)).is_err());
        assert!(normalise_proposal(title, "   ").is_err());
    }

    #[test]
    fn a_paragraph_field_reports_how_far_over_it_is() {
        let completion = spec(EditKind::Series, "completion");
        let reason = normalise_proposal(completion, &"a".repeat(300)).unwrap_err();
        assert_eq!(reason, "is 300 characters, at most 280");
        assert!(normalise_proposal(completion, &"a".repeat(280)).is_ok());
    }

    #[test]
    fn tags_are_lowercased_deduplicated_and_counted() {
        let tags = spec(EditKind::Document, "tags");
        assert_eq!(
            normalise_proposal(tags, "Rust, #atomics, rust ,  memory ordering").unwrap(),
            "rust, atomics, memory ordering"
        );
        assert!(normalise_proposal(tags, "rust,,atomics").is_err());
        assert!(normalise_proposal(tags, "rust, <script>").is_err());
        let thirteen: Vec<String> = (0..13).map(|n| format!("t{n}")).collect();
        assert!(normalise_proposal(tags, &thirteen.join(",")).is_err());
    }

    #[test]
    fn a_site_path_keeps_to_the_site() {
        let target = spec(EditKind::Redirect, "to");
        assert_eq!(
            normalise_proposal(target, "/writing/new-name/").unwrap(),
            "/writing/new-name"
        );
        for bad in [
            "writing/x",
            "//evil.example/x",
            "/writing/x?y=1",
            "/a b",
            "/admin/settings",
            "/api",
        ] {
            assert!(
                normalise_proposal(target, bad).is_err(),
                "{bad} was accepted"
            );
        }
    }

    #[test]
    fn planned_parts_keep_one_title_a_line_and_drop_blank_lines() {
        let parts = spec(EditKind::Series, "planned_parts");
        assert_eq!(
            normalise_proposal(parts, "Atomics\n\n  Ordering  \n").unwrap(),
            "Atomics\nOrdering"
        );
        assert!(normalise_proposal(parts, &"x".repeat(121)).is_err());
    }

    #[test]
    fn a_digest_note_subject_is_one_clean_line_and_the_intro_is_text() {
        let subject = spec(EditKind::DigestNote, "subject");
        assert!(normalise_proposal(subject, "two\nlines").is_err());
        assert!(normalise_proposal(subject, "tab\there").is_err());
        assert!(normalise_proposal(subject, &"x".repeat(121)).is_err());
        let intro = spec(EditKind::DigestNote, "intro");
        assert!(normalise_proposal(intro, "Part 3 is out.\n\nStart there.").is_ok());
    }

    #[test]
    fn the_kind_names_on_the_wire_are_snake_case() {
        assert_eq!(
            serde_json::to_string(&EditKind::GlossaryTerm).unwrap(),
            "\"glossary_term\""
        );
        assert!(serde_json::from_str::<EditKind>("\"ai_settings\"").is_err());
    }
}
