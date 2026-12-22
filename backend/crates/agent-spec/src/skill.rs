//! A skill (plan §3, §54): instructions for a kind of task, as a `SKILL.md` text in the agentskills.io format (`name`,
//! `description`, and optionally `license`, `compatibility`, `metadata` and `allowed-tools`). It can name the tools it
//! expects, and it can never add one: `allowed-tools` only restricts, and the tools and permissions come only from packs and
//! policy.

use std::collections::{BTreeMap, BTreeSet};

use crate::text::{self, BlockError};

/// The most a skill's text may weigh, so one cannot crowd out the conversation.
pub const MAX_SKILL_BYTES: usize = 16 * 1024;
/// The longest description. The agentskills.io format allows this many; the prompt lists only the first
/// [`LISTED_DESCRIPTION_CHARS`] of it for every skill.
pub const MAX_DESCRIPTION_CHARS: usize = 1024;
/// How much of a description the prompt lists, so many skills do not crowd the conversation.
pub const LISTED_DESCRIPTION_CHARS: usize = 300;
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
    #[error(
        "front-matter key `{0}` is not one of name, description, license, compatibility, metadata, allowed-tools, tools"
    )]
    UnknownKey(String),
    /// `tools` and `allowed-tools` both given: they say the same thing.
    #[error("give the tools under `allowed-tools` or `tools`, not both")]
    ToolsGivenTwice,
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
    /// The licence it was published under, when it says.
    pub license: Option<String>,
    /// What it needs to run (a product, a package), when it says.
    pub compatibility: Option<String>,
    /// Free `key: value` notes the author attached, such as an author or a version.
    pub metadata: BTreeMap<String, String>,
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
            if ![
                "name",
                "description",
                "tools",
                "allowed-tools",
                "license",
                "compatibility",
                "metadata",
            ]
            .contains(&key.as_str())
            {
                issues.push(SkillIssue::UnknownKey(key.clone()));
            }
        }
        if parts.fields.contains_key("tools") && parts.fields.contains_key("allowed-tools") {
            issues.push(SkillIssue::ToolsGivenTwice);
        }
        let field = |key: &str| parts.fields.get(key).map(|value| text::scalar(value));
        let name = field("name").unwrap_or_default();
        if name.is_empty() {
            issues.push(SkillIssue::MissingName);
        } else if name.chars().count() > MAX_NAME_CHARS {
            issues.push(SkillIssue::NameTooLong);
        } else if !text::is_kebab(&name) {
            issues.push(SkillIssue::BadName(name.clone()));
        }
        let description = field("description").unwrap_or_default();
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
            tools: match (parts.fields.get("allowed-tools"), parts.fields.get("tools")) {
                (Some(allowed), _) => allowed
                    .split([' ', ',', '\n'])
                    .map(|tool| tool.trim().trim_matches(['"', '\'', '[', ']']))
                    .filter(|tool| !tool.is_empty())
                    .map(str::to_owned)
                    .collect(),
                (None, Some(tools)) => text::list(tools),
                (None, None) => Vec::new(),
            },
            license: field("license").filter(|value| !value.is_empty()),
            compatibility: field("compatibility").filter(|value| !value.is_empty()),
            metadata: parts
                .fields
                .get("metadata")
                .map(|block| metadata_of(block))
                .unwrap_or_default(),
            body,
            version: text::version_of(text),
        })
    }

    /// The line the prompt lists for this skill: its description, cut where it runs long.
    pub fn listed_description(&self) -> String {
        if self.description.chars().count() <= LISTED_DESCRIPTION_CHARS {
            return self.description.clone();
        }
        let cut: String = self
            .description
            .chars()
            .take(LISTED_DESCRIPTION_CHARS - 1)
            .collect();
        format!("{}…", cut.trim_end())
    }

    /// This skill as an agentskills.io `SKILL.md`, which other tools that read that format can open. What it says is the
    /// same as what was parsed, so `Skill::parse` of the result gives these fields back.
    pub fn to_agentskills(&self) -> String {
        let mut out = format!(
            "---\nname: {}\ndescription: {}\n",
            self.name,
            text::quoted_if_needed(&self.description)
        );
        if let Some(license) = &self.license {
            out.push_str(&format!("license: {}\n", text::quoted_if_needed(license)));
        }
        if let Some(compatibility) = &self.compatibility {
            out.push_str(&format!(
                "compatibility: {}\n",
                text::quoted_if_needed(compatibility)
            ));
        }
        if !self.tools.is_empty() {
            out.push_str(&format!("allowed-tools: {}\n", self.tools.join(" ")));
        }
        if !self.metadata.is_empty() {
            out.push_str("metadata:\n");
            for (key, value) in &self.metadata {
                out.push_str(&format!("  {key}: {}\n", text::quoted_if_needed(value)));
            }
        }
        out.push_str("---\n");
        out.push_str(&self.body);
        out.push('\n');
        out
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

/// The `key: value` lines of a `metadata:` block, as the parser joined them.
fn metadata_of(block: &str) -> BTreeMap<String, String> {
    block
        .lines()
        .filter_map(|line| line.split_once(':'))
        .map(|(key, value)| (key.trim().to_owned(), text::scalar(value)))
        .filter(|(key, _)| !key.is_empty())
        .collect()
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

    const IMPORTED: &str = "---\nname: pdf-processing\ndescription: \"Extract text: from PDFs, fill forms.\"\nlicense: Apache-2.0\ncompatibility: Needs python 3\nallowed-tools: site.search site.list_recent\nmetadata:\n  author: example-org\n  version: \"1.0\"\n---\n# PDF\n\n## Verification\nOpen the result.\n";

    #[test]
    fn a_skill_in_the_agentskills_format_keeps_its_notes_and_reads_allowed_tools_as_a_list() {
        let skill = Skill::parse(IMPORTED).expect("an imported skill");
        assert_eq!(skill.description, "Extract text: from PDFs, fill forms.");
        assert_eq!(skill.tools, ["site.search", "site.list_recent"]);
        assert_eq!(skill.license.as_deref(), Some("Apache-2.0"));
        assert_eq!(skill.compatibility.as_deref(), Some("Needs python 3"));
        assert_eq!(
            skill.metadata.get("author").map(String::as_str),
            Some("example-org")
        );
        assert_eq!(
            skill.metadata.get("version").map(String::as_str),
            Some("1.0")
        );
    }

    #[test]
    fn exporting_and_reading_a_skill_back_gives_the_same_skill() {
        for text in [GOOD, IMPORTED] {
            let skill = Skill::parse(text).expect("parses");
            let exported = skill.to_agentskills();
            let back = Skill::parse(&exported).expect("the export parses");
            assert_eq!(
                (
                    &back.name,
                    &back.description,
                    &back.tools,
                    &back.license,
                    &back.compatibility,
                    &back.metadata,
                    &back.body
                ),
                (
                    &skill.name,
                    &skill.description,
                    &skill.tools,
                    &skill.license,
                    &skill.compatibility,
                    &skill.metadata,
                    &skill.body
                )
            );
        }
    }

    #[test]
    fn the_tools_are_given_once_and_a_skill_cannot_add_one() {
        let both = "---\nname: a\ndescription: d\ntools: [x.y]\nallowed-tools: x.y\n---\n## Verification\nok\n";
        assert!(
            Skill::parse(both)
                .expect_err("refused")
                .contains(&SkillIssue::ToolsGivenTwice)
        );
        let skill = Skill::parse(IMPORTED).expect("parses");
        let registered = BTreeSet::from(["site.search".to_owned()]);
        assert_eq!(
            skill.check_tools(&registered),
            [SkillIssue::UnknownTool("site.list_recent".into())],
            "a tool the host does not have is reported, never granted"
        );
    }

    #[test]
    fn a_long_description_is_kept_whole_but_listed_cut() {
        let long = "x".repeat(900);
        let text = format!("---\nname: a\ndescription: {long}\n---\n## Verification\nok\n");
        let skill = Skill::parse(&text).expect("within the format's limit");
        assert_eq!(skill.description.len(), 900);
        assert_eq!(
            skill.listed_description().chars().count(),
            LISTED_DESCRIPTION_CHARS
        );
    }
}
