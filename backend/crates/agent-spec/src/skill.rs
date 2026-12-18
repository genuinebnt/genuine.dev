//! A skill (plan §3, §54): instructions for a kind of task, as a `SKILL.md` text. It can name the tools it expects, and it
//! can never add one: a skill is words the model reads, and the tools and permissions come only from packs and policy.

use std::collections::BTreeSet;

use crate::text::{self, BlockError};

/// The most a skill's text may weigh, so one cannot crowd out the conversation.
pub const MAX_SKILL_BYTES: usize = 16 * 1024;
/// The longest description, which is what the prompt lists for every skill.
pub const MAX_DESCRIPTION_CHARS: usize = 300;
/// The longest name.
pub const MAX_NAME_CHARS: usize = 64;
/// The section every skill must have, so it says how to tell the work is right.
pub const VERIFICATION_HEADING: &str = "Verification";

/// One thing wrong with a skill, with the rule it broke.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SkillIssue {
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
    #[error("front-matter key `{0}` is not one of name, description, tools")]
    UnknownKey(String),
    /// No name.
    #[error("the skill has no name")]
    MissingName,
    /// The name is not lower-case words joined by hyphens.
    #[error("name `{0}` must be lower-case words joined by single hyphens, starting with a letter")]
    BadName(String),
    /// The name is too long.
    #[error("the name is longer than {MAX_NAME_CHARS} characters")]
    NameTooLong,
    /// No description.
    #[error("the skill has no description")]
    MissingDescription,
    /// The description is too long.
    #[error("the description is longer than {MAX_DESCRIPTION_CHARS} characters")]
    DescriptionTooLong,
    /// The text is over the size limit.
    #[error("the skill is {0} bytes; the most is {MAX_SKILL_BYTES}")]
    TooLarge(usize),
    /// The body is empty.
    #[error("the skill has no body")]
    EmptyBody,
    /// There is no Verification section.
    #[error("the skill has no `{VERIFICATION_HEADING}` section")]
    NoVerification,
    /// It names a tool the host does not have.
    #[error("the skill names tool `{0}`, which is not registered")]
    UnknownTool(String),
}

/// A skill that passed its checks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Skill {
    /// Its name, which `load_skill` takes.
    pub name: String,
    /// One line the prompt lists.
    pub description: String,
    /// The tools it expects to be available, by their `<pack>.<tool>` names.
    pub tools: Vec<String>,
    /// The instructions.
    pub body: String,
    /// A hash of the whole text: a run records it, and a rollback is choosing an earlier one.
    pub version: String,
}

impl Skill {
    /// Reads and checks a `SKILL.md` text. Every problem found is reported together, so one edit can fix them all.
    pub fn parse(text: &str) -> Result<Self, Vec<SkillIssue>> {
        let mut issues = Vec::new();
        if text.len() > MAX_SKILL_BYTES {
            issues.push(SkillIssue::TooLarge(text.len()));
        }
        let parts = match text::split(text) {
            Ok(parts) => parts,
            Err(error) => {
                issues.push(match error {
                    BlockError::NoOpeningLine => SkillIssue::NoFrontMatter,
                    BlockError::NoClosingLine => SkillIssue::FrontMatterNotClosed,
                    BlockError::BadLine(line) => SkillIssue::BadLine(line),
                    BlockError::DuplicateKey(key) => SkillIssue::DuplicateKey(key),
                });
                return Err(issues);
            }
        };
        for key in parts.fields.keys() {
            if !["name", "description", "tools"].contains(&key.as_str()) {
                issues.push(SkillIssue::UnknownKey(key.clone()));
            }
        }
        let name = parts.fields.get("name").cloned().unwrap_or_default();
        if name.is_empty() {
            issues.push(SkillIssue::MissingName);
        } else if name.chars().count() > MAX_NAME_CHARS {
            issues.push(SkillIssue::NameTooLong);
        } else if !text::is_kebab(&name) {
            issues.push(SkillIssue::BadName(name.clone()));
        }
        let description = parts.fields.get("description").cloned().unwrap_or_default();
        if description.is_empty() {
            issues.push(SkillIssue::MissingDescription);
        } else if description.chars().count() > MAX_DESCRIPTION_CHARS {
            issues.push(SkillIssue::DescriptionTooLong);
        }
        let body = parts.body.trim().to_owned();
        if body.is_empty() {
            issues.push(SkillIssue::EmptyBody);
        } else if !has_heading(&body, VERIFICATION_HEADING) {
            issues.push(SkillIssue::NoVerification);
        }
        if !issues.is_empty() {
            return Err(issues);
        }
        Ok(Self {
            name,
            description,
            tools: parts
                .fields
                .get("tools")
                .map(|value| text::list(value))
                .unwrap_or_default(),
            body,
            version: text::version_of(text),
        })
    }

    /// The problems that need the host's tool list to see: a skill may only name tools that exist.
    pub fn check_tools(&self, registered: &BTreeSet<String>) -> Vec<SkillIssue> {
        self.tools
            .iter()
            .filter(|tool| !registered.contains(*tool))
            .map(|tool| SkillIssue::UnknownTool(tool.clone()))
            .collect()
    }
}

/// Whether a Markdown heading of any level has exactly this text, outside code fences.
fn has_heading(body: &str, heading: &str) -> bool {
    let mut in_fence = false;
    for line in body.lines() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
            continue;
        }
        if !in_fence && trimmed.starts_with('#') {
            let text = trimmed.trim_start_matches('#').trim();
            if text.eq_ignore_ascii_case(heading) {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = "---\nname: voice\ndescription: Keep the owner's voice: plain, concrete, no filler.\ntools: [site.search, site.list_recent]\n---\n# Voice\n\n## Process\nRead two posts first.\n\n## Verification\nRead it aloud.\n";

    #[test]
    fn a_complete_skill_parses_with_its_tools_and_a_version_that_follows_the_text() {
        let skill = Skill::parse(GOOD).expect("a good skill");
        assert_eq!(skill.name, "voice");
        assert_eq!(skill.tools, ["site.search", "site.list_recent"]);
        assert!(skill.body.starts_with("# Voice"));
        let edited = GOOD.replace("Read it aloud.", "Read it twice.");
        assert_ne!(
            skill.version,
            Skill::parse(&edited).expect("edited").version
        );
        assert_eq!(skill.version, Skill::parse(GOOD).expect("again").version);
    }

    #[test]
    fn every_problem_is_reported_at_once() {
        let text = "---\nname: Bad Name\nflavour: x\n---\n# Voice\nno checks here\n";
        let issues = Skill::parse(text).expect_err("refused");
        assert!(issues.contains(&SkillIssue::BadName("Bad Name".into())));
        assert!(issues.contains(&SkillIssue::UnknownKey("flavour".into())));
        assert!(issues.contains(&SkillIssue::MissingDescription));
        assert!(issues.contains(&SkillIssue::NoVerification));
    }

    #[test]
    fn a_verification_heading_inside_a_code_fence_does_not_count() {
        let text = "---\nname: voice\ndescription: d\n---\n# Voice\n```\n## Verification\n```\n";
        assert_eq!(Skill::parse(text), Err(vec![SkillIssue::NoVerification]));
    }

    #[test]
    fn front_matter_mistakes_are_named() {
        assert_eq!(
            Skill::parse("# no front matter"),
            Err(vec![SkillIssue::NoFrontMatter])
        );
        assert_eq!(
            Skill::parse("---\nname: a\n"),
            Err(vec![SkillIssue::FrontMatterNotClosed])
        );
        assert_eq!(
            Skill::parse("---\nname: a\nname: b\n---\nx"),
            Err(vec![SkillIssue::DuplicateKey("name".into())])
        );
        assert_eq!(
            Skill::parse("---\nnot a pair\n---\nx"),
            Err(vec![SkillIssue::BadLine("not a pair".into())])
        );
    }

    #[test]
    fn an_oversized_description_or_text_is_refused() {
        let long = "x".repeat(MAX_DESCRIPTION_CHARS + 1);
        let text = format!("---\nname: a\ndescription: {long}\n---\n## Verification\nok\n");
        assert!(
            Skill::parse(&text)
                .expect_err("long")
                .contains(&SkillIssue::DescriptionTooLong)
        );
        let big = format!("{GOOD}{}", "y".repeat(MAX_SKILL_BYTES));
        assert!(
            matches!(Skill::parse(&big), Err(issues) if issues.iter().any(|i| matches!(i, SkillIssue::TooLarge(_))))
        );
    }

    #[test]
    fn a_skill_may_only_name_tools_the_host_has() {
        let skill = Skill::parse(GOOD).expect("good");
        let registered: BTreeSet<String> = ["site.search".to_owned()].into();
        assert_eq!(
            skill.check_tools(&registered),
            vec![SkillIssue::UnknownTool("site.list_recent".into())]
        );
    }
}
