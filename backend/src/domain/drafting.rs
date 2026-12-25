//! Writing from one idea: what a brief asks for, what a plan must look like before anything is written from it, and how a
//! writing job moves from planned to done.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use thiserror::Error;

use super::metadata_registry::SUMMARY_MAX;

pub const MAX_IDEA_CHARS: usize = 500;
const MAX_AUDIENCES: usize = 3;
pub const MAX_NOTES_CHARS: usize = 40_000;
/// A change asked for while the job runs, or to the plan before it does.
pub const MAX_GUIDANCE_CHARS: usize = 1_000;
const MAX_TITLE_CHARS: usize = 120;
const MAX_LINE_CHARS: usize = 300;
/// What a section is about is the writer's whole order for it, so there is room for a paragraph.
const MAX_ABOUT_CHARS: usize = 1_500;
const MAX_PARTS: usize = 12;
const MIN_SECTIONS: usize = 2;
const MAX_SECTIONS: usize = 12;
const MAX_TAGS: usize = 6;
const MAX_TERMS: usize = 12;

/// Markdown that is not a `:::` block but that a plan may still ask a section for.
pub const PLAIN_BLOCKS: [&str; 2] = ["code", "table"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Make {
    Series,
    Article,
    Wiki,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Depth {
    Short,
    #[default]
    Deep,
    Book,
}

impl Depth {
    /// About how long one section comes out; the plan's word estimate and each section's ask are made from this.
    pub fn words_per_section(self) -> u32 {
        match self {
            Depth::Short => 250,
            Depth::Deep => 500,
            Depth::Book => 900,
        }
    }
}

/// What the owner asked for, from the first message and the tap questions.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Brief {
    pub idea: String,
    /// `None` leaves the shape to the plan.
    #[serde(default)]
    pub make: Option<Make>,
    #[serde(default)]
    pub audience: String,
    /// Readers the assistant guessed, offered as choices while the job is still asking.
    #[serde(default)]
    pub audiences: Vec<String>,
    #[serde(default)]
    pub depth: Depth,
    /// The owner's own material: the only source for what happened to them.
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum BriefError {
    #[error("say what to write about")]
    NoIdea,
    #[error("the idea is longer than {MAX_IDEA_CHARS} characters; put the detail in the notes")]
    IdeaTooLong,
    #[error("the notes are longer than {MAX_NOTES_CHARS} characters")]
    NotesTooLong,
}

impl Brief {
    pub fn checked(mut self) -> Result<Self, BriefError> {
        self.idea = self.idea.trim().to_owned();
        self.audience = clipped(&self.audience, MAX_LINE_CHARS);
        self.audiences = lines(&self.audiences, MAX_AUDIENCES);
        self.notes = self.notes.trim().to_owned();
        if self.idea.is_empty() {
            return Err(BriefError::NoIdea);
        }
        if self.idea.chars().count() > MAX_IDEA_CHARS {
            return Err(BriefError::IdeaTooLong);
        }
        if self.notes.chars().count() > MAX_NOTES_CHARS {
            return Err(BriefError::NotesTooLong);
        }
        Ok(self)
    }
}

/// What will be written: the parts of a series (or the one article, or the wiki pages) and their sections.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Plan {
    pub title: String,
    pub make: Make,
    #[serde(default)]
    pub topic: String,
    pub parts: Vec<PlanPart>,
    /// Words worth a glossary entry.
    #[serde(default)]
    pub terms: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlanPart {
    pub title: String,
    /// What the reader can do after this part, in a sentence.
    #[serde(default)]
    pub promise: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
    pub sections: Vec<PlanSection>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlanSection {
    pub title: String,
    /// What the section says and what it shows.
    #[serde(default)]
    pub about: String,
    /// The blocks that carry it: what is better shown than told.
    #[serde(default)]
    pub blocks: Vec<String>,
}

impl Plan {
    /// What a job holds before it has a plan.
    pub fn none(make: Make) -> Self {
        Self {
            title: String::new(),
            make,
            topic: String::new(),
            parts: Vec::new(),
            terms: Vec::new(),
        }
    }

    pub fn section_count(&self) -> usize {
        self.parts.iter().map(|part| part.sections.len()).sum()
    }

    /// The plan as it may be written, or why not, in words a model can act on. Text is clipped and blocks the site does not
    /// have are dropped, so only a wrong shape costs another round.
    pub fn judged(
        mut self,
        brief: &Brief,
        is_block: impl Fn(&str) -> bool,
    ) -> Result<Self, String> {
        if let Some(make) = brief.make {
            self.make = make;
        }
        self.title = clipped(&self.title, MAX_TITLE_CHARS);
        self.topic = clipped(&self.topic, MAX_TITLE_CHARS);
        if self.title.is_empty() {
            return Err("the plan needs a title.".to_owned());
        }
        match (self.make, self.parts.len()) {
            (_, 0) => return Err("the plan has no parts.".to_owned()),
            (_, many) if many > MAX_PARTS => {
                return Err(format!("the plan has {many} parts; at most {MAX_PARTS}."));
            }
            (Make::Article, many) if many != 1 => {
                return Err("one article is one part.".to_owned());
            }
            (Make::Series, 1) => return Err("a series has at least two parts.".to_owned()),
            _ => {}
        }
        let mut titles = BTreeSet::new();
        for part in &mut self.parts {
            part.title = clipped(&part.title, MAX_TITLE_CHARS);
            part.promise = whole_sentences(&part.promise, MAX_LINE_CHARS);
            part.summary = whole_sentences(&part.summary, SUMMARY_MAX);
            part.tags = lines(&part.tags, MAX_TAGS);
            if part.title.is_empty() || !titles.insert(part.title.to_lowercase()) {
                return Err("every part needs a title of its own.".to_owned());
            }
            if !(MIN_SECTIONS..=MAX_SECTIONS).contains(&part.sections.len()) {
                return Err(format!(
                    "“{}” needs {MIN_SECTIONS} to {MAX_SECTIONS} sections.",
                    part.title
                ));
            }
            let mut headings = BTreeSet::new();
            for section in &mut part.sections {
                section.title = clipped(&section.title, MAX_TITLE_CHARS);
                section.about = whole_sentences(&section.about, MAX_ABOUT_CHARS);
                section
                    .blocks
                    .retain(|name| PLAIN_BLOCKS.contains(&name.as_str()) || is_block(name));
                if section.title.is_empty() || !headings.insert(section.title.to_lowercase()) {
                    return Err(format!(
                        "every section of “{}” needs a heading of its own.",
                        part.title
                    ));
                }
            }
        }
        self.terms = lines(&self.terms, MAX_TERMS);
        Ok(self)
    }
}

fn clipped(text: &str, limit: usize) -> String {
    let one_line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    one_line.chars().take(limit).collect()
}

/// The sentences of `text` that fit in `limit`: readers see a summary, and one that stops in the middle of a word reads as
/// broken. A first sentence that is too long by itself ends at a word, with an ellipsis.
fn whole_sentences(text: &str, limit: usize) -> String {
    let one_line = clipped(text, usize::MAX);
    if one_line.chars().count() <= limit {
        return one_line;
    }
    let start = clipped(&one_line, limit);
    if let Some(end) = [". ", "? ", "! "]
        .iter()
        .filter_map(|stop| start.rfind(stop))
        .max()
    {
        return start[..=end].to_owned();
    }
    let words = clipped(&one_line, limit.saturating_sub(1));
    let end = words.rfind(' ').unwrap_or(words.len());
    format!("{}…", words[..end].trim_end_matches([',', ';', ':']))
}

fn lines(items: &[String], limit: usize) -> Vec<String> {
    let mut seen = BTreeSet::new();
    items
        .iter()
        .map(|item| clipped(item, MAX_TITLE_CHARS))
        .filter(|item| !item.is_empty() && seen.insert(item.to_lowercase()))
        .take(limit)
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum JobState {
    /// Waiting for the owner's choices; there is no plan yet.
    Asking,
    /// Waiting for the owner's yes.
    Planned,
    Writing,
    Paused,
    Stopped,
    Done,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobEvent {
    /// The owner answered and a plan came back.
    Plan,
    Start,
    Pause,
    Resume,
    Stop,
    Finish,
    /// Failed sections were put back in line.
    Retry,
}

impl JobState {
    /// Where `event` takes a job, or `None` when it cannot happen from here. A stopped job can be taken up again.
    pub fn on(self, event: JobEvent) -> Option<JobState> {
        use JobEvent as E;
        use JobState as S;
        match (self, event) {
            (S::Asking, E::Plan) => Some(S::Planned),
            (S::Planned, E::Start) | (S::Paused | S::Stopped, E::Resume) => Some(S::Writing),
            (S::Writing, E::Pause) => Some(S::Paused),
            (S::Asking | S::Planned | S::Writing | S::Paused, E::Stop) => Some(S::Stopped),
            (S::Writing, E::Finish) => Some(S::Done),
            (S::Done | S::Paused | S::Stopped, E::Retry) => Some(S::Writing),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn part(title: &str, sections: usize) -> PlanPart {
        PlanPart {
            title: title.to_owned(),
            promise: String::new(),
            summary: String::new(),
            tags: vec![],
            sections: (1..=sections)
                .map(|n| PlanSection {
                    title: format!("Section {n}"),
                    about: String::new(),
                    blocks: vec!["diagram".into(), "code".into(), "quiz".into()],
                })
                .collect(),
        }
    }

    fn plan(make: Make, parts: Vec<PlanPart>) -> Plan {
        Plan {
            title: "MVCC".into(),
            make,
            topic: String::new(),
            parts,
            terms: vec!["xmin".into(), "XMIN".into(), " ".into()],
        }
    }

    fn judged(brief: &Brief, plan: Plan) -> Result<Plan, String> {
        plan.judged(brief, |name| name == "diagram")
    }

    #[test]
    fn a_brief_needs_an_idea() {
        let brief = Brief {
            idea: "  ".into(),
            ..Brief::default()
        };
        assert_eq!(brief.checked(), Err(BriefError::NoIdea));
    }

    #[test]
    fn a_plan_keeps_only_blocks_the_site_has_and_terms_once() {
        let kept =
            judged(&Brief::default(), plan(Make::Article, vec![part("One", 3)])).expect("fine");
        assert_eq!(kept.parts[0].sections[0].blocks, ["diagram", "code"]);
        assert_eq!(kept.terms, ["xmin"]);
        assert_eq!(kept.section_count(), 3);
    }

    #[test]
    fn the_owners_choice_of_shape_wins_over_the_models() {
        let brief = Brief {
            make: Some(Make::Article),
            ..Brief::default()
        };
        let two = plan(Make::Series, vec![part("One", 3), part("Two", 3)]);
        assert_eq!(judged(&brief, two), Err("one article is one part.".into()));
    }

    #[test]
    fn a_plan_of_the_wrong_shape_is_refused() {
        let brief = Brief::default();
        assert!(judged(&brief, plan(Make::Series, vec![part("One", 3)])).is_err());
        assert!(judged(&brief, plan(Make::Article, vec![part("One", 1)])).is_err());
        let twins = vec![part("Same", 3), part("same", 3)];
        assert!(judged(&brief, plan(Make::Series, twins)).is_err());
    }

    #[test]
    fn a_long_summary_ends_with_a_sentence_and_what_a_section_is_about_is_kept() {
        let mut long = part("One", 3);
        long.summary = format!(
            "A heap orders timers that never run. {}",
            "word ".repeat(100)
        );
        let about = "Say why cancelling costs more than it looks. ".repeat(10);
        long.sections[0].about.clone_from(&about);
        long.sections[1].about = "word ".repeat(400);

        let plan = judged(&Brief::default(), plan(Make::Article, vec![long])).expect("fine");

        assert_eq!(
            plan.parts[0].summary,
            "A heap orders timers that never run."
        );
        assert_eq!(plan.parts[0].sections[0].about, about.trim());
        assert!(plan.parts[0].sections[1].about.ends_with(" word…"));
    }

    #[test]
    fn a_job_moves_only_along_its_own_paths() {
        use JobEvent::*;
        assert_eq!(JobState::Planned.on(Start), Some(JobState::Writing));
        assert_eq!(JobState::Writing.on(Pause), Some(JobState::Paused));
        assert_eq!(JobState::Stopped.on(Resume), Some(JobState::Writing));
        assert_eq!(JobState::Planned.on(Pause), None);
        assert_eq!(JobState::Done.on(Resume), None);
        assert_eq!(JobState::Done.on(Stop), None);
        assert_eq!(JobState::Done.on(Retry), Some(JobState::Writing));
        assert_eq!(JobState::Planned.on(Retry), None);
        assert_eq!(JobState::Asking.on(Plan), Some(JobState::Planned));
        assert_eq!(JobState::Asking.on(Start), None);
    }
}
