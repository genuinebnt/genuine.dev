//! The skills and prompt segments a host registered, read from its sources and checked once at startup (plan §3, §36, §54).
//!
//! The library holds mechanism and the host holds content: a source hands over raw texts, `agent-spec` checks each one,
//! and anything wrong is a startup error that names every problem, so a bad skill never reaches a run.

use std::collections::{BTreeMap, BTreeSet};

use agent_ports::{PromptSource, SkillSource, SourceError};
use agent_spec::prompt::{PromptSegment, RenderError, SegmentKind};
use agent_spec::skill::Skill;

/// Why a catalogue could not be built.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CatalogueError {
    /// The source could not be read.
    #[error(transparent)]
    Source(#[from] SourceError),
    /// One or more entries failed their checks; each is listed with what is wrong.
    #[error("{} entries are invalid: {}", .0.len(), describe(.0))]
    Invalid(Vec<(String, Vec<String>)>),
}

fn describe(entries: &[(String, Vec<String>)]) -> String {
    entries
        .iter()
        .map(|(name, problems)| format!("{name}: {}", problems.join("; ")))
        .collect::<Vec<_>>()
        .join(" | ")
}

/// The skills a host has, by name.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SkillCatalogue {
    skills: BTreeMap<String, Skill>,
}

impl SkillCatalogue {
    /// Reads every skill, checks it, and checks the tools it names against `registered_tools` (`<pack>.<tool>` names).
    /// The registered name and the skill's own name must agree, and no name may appear twice.
    pub async fn load(
        source: &dyn SkillSource,
        registered_tools: &BTreeSet<String>,
    ) -> Result<Self, CatalogueError> {
        let mut skills = BTreeMap::new();
        let mut invalid = Vec::new();
        for item in source.list().await? {
            match Skill::parse(&item.text) {
                Err(issues) => {
                    invalid.push((item.name, issues.iter().map(ToString::to_string).collect()))
                }
                Ok(skill) => {
                    let mut problems: Vec<String> = skill
                        .check_tools(registered_tools)
                        .iter()
                        .map(ToString::to_string)
                        .collect();
                    if skill.name != item.name {
                        problems.push(format!(
                            "it is registered as `{}` but calls itself `{}`",
                            item.name, skill.name
                        ));
                    }
                    if skills.contains_key(&skill.name) {
                        problems.push(format!("another skill is already named `{}`", skill.name));
                    }
                    if problems.is_empty() {
                        skills.insert(skill.name.clone(), skill);
                    } else {
                        invalid.push((item.name, problems));
                    }
                }
            }
        }
        if invalid.is_empty() {
            Ok(Self { skills })
        } else {
            Err(CatalogueError::Invalid(invalid))
        }
    }

    /// The skill called `name`.
    pub fn get(&self, name: &str) -> Option<&Skill> {
        self.skills.get(name)
    }

    /// Each skill's name and one-line description, in name order: what the prompt lists so the model can ask for one.
    pub fn listing(&self) -> Vec<(&str, &str)> {
        self.skills
            .values()
            .map(|skill| (skill.name.as_str(), skill.description.as_str()))
            .collect()
    }

    /// The versions of every skill, so a run can record what it could see.
    pub fn versions(&self) -> BTreeMap<&str, &str> {
        self.skills
            .values()
            .map(|skill| (skill.name.as_str(), skill.version.as_str()))
            .collect()
    }
}

/// The prompt segments a host has, by name.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PromptCatalogue {
    segments: BTreeMap<String, PromptSegment>,
}

impl PromptCatalogue {
    /// Reads every segment and checks it; `provided` are the placeholders the host fills in.
    pub async fn load(
        source: &dyn PromptSource,
        provided: &BTreeSet<&str>,
    ) -> Result<Self, CatalogueError> {
        let mut segments = BTreeMap::new();
        let mut invalid = Vec::new();
        for item in source.list().await? {
            match PromptSegment::parse(&item.name, &item.text, provided) {
                Err(issues) => {
                    invalid.push((item.name, issues.iter().map(ToString::to_string).collect()))
                }
                Ok(segment) => {
                    if segments.insert(item.name.clone(), segment).is_some() {
                        invalid.push((item.name, vec!["the name is used twice".to_owned()]));
                    }
                }
            }
        }
        if invalid.is_empty() {
            Ok(Self { segments })
        } else {
            Err(CatalogueError::Invalid(invalid))
        }
    }

    /// The segment called `name`.
    pub fn get(&self, name: &str) -> Option<&PromptSegment> {
        self.segments.get(name)
    }

    /// The named segments filled in and joined, system first, then style, then task, and by name within a kind, so the same
    /// choice always gives the same text (the prompt cache depends on it).
    pub fn compose(
        &self,
        names: &[&str],
        values: &BTreeMap<&str, &str>,
    ) -> Result<String, ComposeError> {
        let mut chosen: Vec<&PromptSegment> = Vec::new();
        for name in names {
            chosen.push(
                self.segments
                    .get(*name)
                    .ok_or_else(|| ComposeError::UnknownSegment((*name).to_owned()))?,
            );
        }
        chosen.sort_by(|a, b| (kind_rank(a.kind), &a.name).cmp(&(kind_rank(b.kind), &b.name)));
        let mut parts = Vec::with_capacity(chosen.len());
        for segment in chosen {
            parts.push(segment.render(values)?);
        }
        Ok(parts.join("\n\n"))
    }

    /// The version of each chosen segment, for the run record.
    pub fn versions_of(&self, names: &[&str]) -> BTreeMap<String, String> {
        names
            .iter()
            .filter_map(|name| self.segments.get(*name))
            .map(|segment| (segment.name.clone(), segment.version.clone()))
            .collect()
    }
}

fn kind_rank(kind: SegmentKind) -> u8 {
    match kind {
        SegmentKind::System => 0,
        SegmentKind::Style => 1,
        SegmentKind::Task => 2,
    }
}

/// Why segments could not be put together.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ComposeError {
    /// A name nobody registered.
    #[error("no prompt segment is registered as `{0}`")]
    UnknownSegment(String),
    /// A segment could not be filled in.
    #[error(transparent)]
    Render(#[from] RenderError),
}

#[cfg(test)]
mod tests {
    use agent_testkit::InMemorySource;

    use super::*;

    const VOICE: &str = "---\nname: voice\ndescription: Keep the voice plain.\ntools: [site.search]\n---\n## Verification\nRead it aloud.\n";
    const REVIEW: &str = "---\nname: editor-review\ndescription: Review a draft.\n---\n## Verification\nList each change.\n";

    fn tools() -> BTreeSet<String> {
        ["site.search".to_owned()].into()
    }

    #[tokio::test]
    async fn a_good_set_of_skills_loads_and_is_listed_by_name() {
        let source = InMemorySource::with([("voice", VOICE), ("editor-review", REVIEW)]);
        let catalogue = SkillCatalogue::load(&source, &tools())
            .await
            .expect("loads");
        assert_eq!(
            catalogue.listing(),
            [
                ("editor-review", "Review a draft."),
                ("voice", "Keep the voice plain.")
            ]
        );
        assert!(catalogue.get("voice").is_some());
        assert_eq!(catalogue.versions().len(), 2);
    }

    #[tokio::test]
    async fn one_bad_skill_refuses_the_whole_load_and_every_problem_is_named() {
        let unknown_tool = VOICE.replace("site.search", "site.delete_everything");
        let source = InMemorySource::with([
            ("voice", unknown_tool.as_str()),
            ("editor-review", "no front matter"),
            ("renamed", REVIEW),
        ]);
        let error = SkillCatalogue::load(&source, &tools())
            .await
            .expect_err("refused");
        let text = error.to_string();
        assert!(text.contains("3 entries are invalid"), "{text}");
        assert!(text.contains("site.delete_everything"), "{text}");
        assert!(text.contains("front-matter"), "{text}");
        assert!(
            text.contains("registered as `renamed` but calls itself `editor-review`"),
            "{text}"
        );
    }

    #[tokio::test]
    async fn two_skills_with_one_name_are_refused() {
        let source = InMemorySource::with([("voice", VOICE), ("voice", VOICE)]);
        let error = SkillCatalogue::load(&source, &tools())
            .await
            .expect_err("refused");
        assert!(error.to_string().contains("already named `voice`"));
    }

    #[tokio::test]
    async fn an_unreadable_source_is_its_own_error() {
        let source = InMemorySource::failing("disk gone");
        let error = SkillCatalogue::load(&source, &tools())
            .await
            .expect_err("refused");
        assert_eq!(
            error,
            CatalogueError::Source(SourceError("disk gone".into()))
        );
    }

    fn provided() -> BTreeSet<&'static str> {
        ["site_name"].into()
    }

    #[tokio::test]
    async fn segments_compose_in_a_fixed_order_whatever_order_they_are_asked_for() {
        let source = InMemorySource::with([
            (
                "task-rewrite",
                "---\nkind: task\n---\nRewrite the selection.",
            ),
            ("base", "---\nkind: system\n---\nYou help {{site_name}}."),
            ("brief", "---\nkind: style\n---\nBe brief."),
        ]);
        let catalogue = PromptCatalogue::load(&source, &provided())
            .await
            .expect("loads");
        let values = BTreeMap::from([("site_name", "the blog")]);
        let one = catalogue
            .compose(&["task-rewrite", "brief", "base"], &values)
            .expect("composes");
        let two = catalogue
            .compose(&["base", "brief", "task-rewrite"], &values)
            .expect("composes");
        assert_eq!(one, two);
        assert_eq!(
            one,
            "You help the blog.\n\nBe brief.\n\nRewrite the selection."
        );
        assert_eq!(catalogue.versions_of(&["base"]).len(), 1);
    }

    #[tokio::test]
    async fn an_unknown_segment_or_placeholder_is_an_error() {
        let source = InMemorySource::with([("bad", "---\nkind: system\n---\nHi {{nobody}}")]);
        assert!(PromptCatalogue::load(&source, &provided()).await.is_err());
        let source = InMemorySource::with([("base", "---\nkind: system\n---\nHi")]);
        let catalogue = PromptCatalogue::load(&source, &provided())
            .await
            .expect("loads");
        assert_eq!(
            catalogue.compose(&["missing"], &BTreeMap::new()),
            Err(ComposeError::UnknownSegment("missing".into()))
        );
    }
}
