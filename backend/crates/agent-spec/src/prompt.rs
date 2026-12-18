//! A prompt segment (plan §36, §54): a named, versioned piece of the instructions a run is given, with `{{placeholders}}`
//! the host fills in. The version follows the text, so a run can record which wording it saw and the prompt cache can key
//! on it.

use std::collections::{BTreeMap, BTreeSet};

use crate::text::{self, BlockError};

/// The most a segment may weigh.
pub const MAX_SEGMENT_BYTES: usize = 32 * 1024;

/// Where a segment sits in the prompt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum SegmentKind {
    /// Who the assistant is and what it may not do.
    System,
    /// How it writes.
    Style,
    /// What one kind of task asks of it.
    Task,
}

/// One thing wrong with a segment.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SegmentIssue {
    /// No `---` line opens the front matter.
    #[error("the text must start with a `---` front-matter line")]
    NoFrontMatter,
    /// The front matter never closes.
    #[error("the front matter has no closing `---` line")]
    FrontMatterNotClosed,
    /// A front-matter line is not `key: value`.
    #[error("front-matter line `{0}` is not `key: value`")]
    BadLine(String),
    /// A key appears twice.
    #[error("front-matter key `{0}` appears twice")]
    DuplicateKey(String),
    /// A key the format does not have.
    #[error("front-matter key `{0}` is not one of kind")]
    UnknownKey(String),
    /// `kind` is missing or not system, style or task.
    #[error("kind must be system, style or task")]
    BadKind,
    /// The text is over the size limit.
    #[error("the segment is {0} bytes; the most is {MAX_SEGMENT_BYTES}")]
    TooLarge(usize),
    /// The body is empty.
    #[error("the segment has no body")]
    EmptyBody,
    /// A `{{` with no `}}`, or an empty or oddly named placeholder.
    #[error(
        "`{0}` is not a well-formed placeholder; use {{{{name}}}} with lower-case letters, digits and underscores"
    )]
    BadPlaceholder(String),
    /// A placeholder the host does not provide.
    #[error("placeholder `{0}` is not one the host provides")]
    UnknownPlaceholder(String),
}

/// What filling a segment can get wrong.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RenderError {
    /// A placeholder had no value.
    #[error("no value was given for placeholder `{0}`")]
    Missing(String),
}

/// A segment that passed its checks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PromptSegment {
    /// The name the host registered it under.
    pub name: String,
    /// Where it sits.
    pub kind: SegmentKind,
    /// The text, still with its placeholders.
    pub template: String,
    /// A hash of the whole text.
    pub version: String,
    placeholders: Vec<String>,
}

impl PromptSegment {
    /// Reads and checks a segment. `provided` are the placeholders the host fills in; any other is an error, so a typo
    /// cannot reach a model as literal braces.
    pub fn parse(
        name: &str,
        text: &str,
        provided: &BTreeSet<&str>,
    ) -> Result<Self, Vec<SegmentIssue>> {
        let mut issues = Vec::new();
        if text.len() > MAX_SEGMENT_BYTES {
            issues.push(SegmentIssue::TooLarge(text.len()));
        }
        let parts = match text::split(text) {
            Ok(parts) => parts,
            Err(error) => {
                issues.push(match error {
                    BlockError::NoOpeningLine => SegmentIssue::NoFrontMatter,
                    BlockError::NoClosingLine => SegmentIssue::FrontMatterNotClosed,
                    BlockError::BadLine(line) => SegmentIssue::BadLine(line),
                    BlockError::DuplicateKey(key) => SegmentIssue::DuplicateKey(key),
                });
                return Err(issues);
            }
        };
        for key in parts.fields.keys() {
            if key != "kind" {
                issues.push(SegmentIssue::UnknownKey(key.clone()));
            }
        }
        let kind = match parts.fields.get("kind").map(String::as_str) {
            Some("system") => Some(SegmentKind::System),
            Some("style") => Some(SegmentKind::Style),
            Some("task") => Some(SegmentKind::Task),
            _ => {
                issues.push(SegmentIssue::BadKind);
                None
            }
        };
        let template = parts.body.trim().to_owned();
        if template.is_empty() {
            issues.push(SegmentIssue::EmptyBody);
        }
        let placeholders = match placeholders_of(&template) {
            Ok(found) => found,
            Err(bad) => {
                issues.extend(bad.into_iter().map(SegmentIssue::BadPlaceholder));
                Vec::new()
            }
        };
        for placeholder in &placeholders {
            if !provided.contains(placeholder.as_str()) {
                issues.push(SegmentIssue::UnknownPlaceholder(placeholder.clone()));
            }
        }
        let Some(kind) = kind else { return Err(issues) };
        if !issues.is_empty() {
            return Err(issues);
        }
        Ok(Self {
            name: name.to_owned(),
            kind,
            template,
            version: text::version_of(text),
            placeholders,
        })
    }

    /// The placeholders the template uses, each once, in order of first use.
    pub fn placeholders(&self) -> &[String] {
        &self.placeholders
    }

    /// The text with every placeholder replaced. A value is inserted as it is and never scanned again, so a value that
    /// contains `{{x}}` stays text.
    pub fn render(&self, values: &BTreeMap<&str, &str>) -> Result<String, RenderError> {
        let mut out = String::with_capacity(self.template.len());
        let mut rest = self.template.as_str();
        while let Some(start) = rest.find("{{") {
            out.push_str(&rest[..start]);
            let after = &rest[start + 2..];
            let Some(end) = after.find("}}") else {
                // `parse` refused an unclosed placeholder; keep the text rather than lose it.
                out.push_str(&rest[start..]);
                return Ok(out);
            };
            let name = after[..end].trim();
            let value = values
                .get(name)
                .ok_or_else(|| RenderError::Missing(name.to_owned()))?;
            out.push_str(value);
            rest = &after[end + 2..];
        }
        out.push_str(rest);
        Ok(out)
    }
}

/// The distinct placeholder names in `template`, or the malformed ones.
fn placeholders_of(template: &str) -> Result<Vec<String>, Vec<String>> {
    let mut found = Vec::new();
    let mut bad = Vec::new();
    let mut rest = template;
    while let Some(start) = rest.find("{{") {
        let after = &rest[start + 2..];
        let Some(end) = after.find("}}") else {
            bad.push(rest[start..].chars().take(24).collect());
            break;
        };
        let name = after[..end].trim();
        let well_formed = !name.is_empty()
            && name
                .chars()
                .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_');
        if well_formed {
            if !found.iter().any(|existing| existing == name) {
                found.push(name.to_owned());
            }
        } else {
            bad.push(format!("{{{{{}}}}}", &after[..end]));
        }
        rest = &after[end + 2..];
    }
    if bad.is_empty() { Ok(found) } else { Err(bad) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn provided() -> BTreeSet<&'static str> {
        ["site_name", "today"].into()
    }

    const GOOD: &str = "---\nkind: system\n---\nYou help with {{site_name}}. Today is {{today}}. Again, {{site_name}}.\n";

    #[test]
    fn a_segment_lists_its_placeholders_once_and_renders_with_values() {
        let segment = PromptSegment::parse("base", GOOD, &provided()).expect("good");
        assert_eq!(segment.kind, SegmentKind::System);
        assert_eq!(segment.placeholders(), ["site_name", "today"]);
        let values = BTreeMap::from([("site_name", "the blog"), ("today", "Friday")]);
        assert_eq!(
            segment.render(&values).expect("renders"),
            "You help with the blog. Today is Friday. Again, the blog."
        );
    }

    #[test]
    fn a_value_that_looks_like_a_placeholder_stays_text() {
        let segment = PromptSegment::parse("base", GOOD, &provided()).expect("good");
        let values = BTreeMap::from([("site_name", "{{today}}"), ("today", "Friday")]);
        assert!(
            segment
                .render(&values)
                .expect("renders")
                .starts_with("You help with {{today}}.")
        );
    }

    #[test]
    fn a_missing_value_is_an_error_not_literal_braces() {
        let segment = PromptSegment::parse("base", GOOD, &provided()).expect("good");
        let values = BTreeMap::from([("site_name", "x")]);
        assert_eq!(
            segment.render(&values),
            Err(RenderError::Missing("today".into()))
        );
    }

    #[test]
    fn unknown_and_malformed_placeholders_are_refused_at_load() {
        let text = "---\nkind: task\n---\nHello {{nme}} and {{Bad Name}} and {{open";
        let issues = PromptSegment::parse("t", text, &provided()).expect_err("refused");
        assert!(issues.contains(&SegmentIssue::BadPlaceholder("{{Bad Name}}".into())));
        assert!(
            issues
                .iter()
                .any(|i| matches!(i, SegmentIssue::BadPlaceholder(p) if p.starts_with("{{open")))
        );
        let only_unknown = "---\nkind: task\n---\nHello {{nme}}";
        assert_eq!(
            PromptSegment::parse("t", only_unknown, &provided()),
            Err(vec![SegmentIssue::UnknownPlaceholder("nme".into())])
        );
    }

    #[test]
    fn kind_is_required_and_the_version_follows_the_wording() {
        assert_eq!(
            PromptSegment::parse("t", "---\n---\nbody", &provided()),
            Err(vec![SegmentIssue::BadKind])
        );
        let a =
            PromptSegment::parse("t", "---\nkind: style\n---\nBe brief.", &provided()).expect("a");
        let b = PromptSegment::parse("t", "---\nkind: style\n---\nBe very brief.", &provided())
            .expect("b");
        assert_ne!(a.version, b.version);
    }
}
