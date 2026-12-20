//! Series: a named, ordered run of posts, and a post's place in one.

use serde::{Deserialize, Serialize};

use super::{DomainError, Slug};

/// Which series a document belongs to, and where in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeriesPlacement {
    pub slug: String,
    pub name: String,
    /// 1-based reading position, unique within the series and without gaps.
    pub part: i32,
    /// A word or two naming the part within the series ("reclaim"), shown where the
    /// parts are listed side by side; `None` shows the part number instead.
    pub label: Option<String>,
}

/// Where one document sits, as the series pages store it: the series, the reading position and the part label (`None` for
/// a post that is in no series). Kept as the state of a change to a series' parts, so it can be put back exactly.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Placement {
    pub document: String,
    pub series: Option<String>,
    pub part: Option<i32>,
    pub label: Option<String>,
}

/// Whether the author is still adding parts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SeriesStatus {
    InProgress,
    Complete,
}

impl SeriesStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            SeriesStatus::InProgress => "in_progress",
            SeriesStatus::Complete => "complete",
        }
    }

    pub fn parse(value: &str) -> Result<Self, DomainError> {
        match value {
            "in_progress" => Ok(SeriesStatus::InProgress),
            "complete" => Ok(SeriesStatus::Complete),
            other => Err(DomainError::Validation(format!(
                "unknown series status: {other}"
            ))),
        }
    }
}

/// The series record: what the Series page and the Library edit.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Series {
    pub slug: Slug,
    pub name: String,
    pub description: String,
    pub status: SeriesStatus,
    /// Titles of parts announced but not written yet, read after the written ones.
    pub planned_parts: Vec<String>,
    /// "What you'll be able to do": the board's outcome cards, in the order shown.
    pub outcomes: Vec<SeriesOutcome>,
    /// The completion card's sentence: what a reader can do once every part is read.
    /// Empty when the owner hasn't written one.
    pub completion: String,
}

/// One sentence on a card, not a paragraph.
const MAX_COMPLETION: usize = 280;

/// The board's grid holds two rows of three.
const MAX_OUTCOMES: usize = 6;

impl Series {
    /// A series as the owner describes it. The slug comes from the name, so the
    /// same name always means the same series.
    pub fn new(
        name: &str,
        description: &str,
        status: SeriesStatus,
        planned_parts: Vec<String>,
        outcomes: Vec<SeriesOutcome>,
    ) -> Result<Self, DomainError> {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 120 {
            return Err(DomainError::Validation(
                "series name must be 1 to 120 characters".to_owned(),
            ));
        }
        let slug = Slug::from_title(name).map_err(|_| {
            DomainError::Validation("series name needs a letter or digit".to_owned())
        })?;
        let planned_parts = planned_parts
            .into_iter()
            .map(|title| title.trim().to_owned())
            .filter(|title| !title.is_empty())
            .collect();
        if outcomes.len() > MAX_OUTCOMES {
            return Err(DomainError::Validation(format!(
                "a series shows at most {MAX_OUTCOMES} outcomes"
            )));
        }
        Ok(Self {
            slug,
            name: name.to_owned(),
            description: description.trim().to_owned(),
            status,
            planned_parts,
            outcomes,
            completion: String::new(),
        })
    }

    /// The same series with its completion sentence, trimmed.
    pub fn with_completion(self, completion: &str) -> Result<Self, DomainError> {
        let completion = completion.trim();
        if completion.chars().count() > MAX_COMPLETION {
            return Err(DomainError::Validation(format!(
                "the completion sentence is at most {MAX_COMPLETION} characters"
            )));
        }
        Ok(Self {
            completion: completion.to_owned(),
            ..self
        })
    }
}

/// One outcome card: what a part lets the reader do, in a word, a line and a small
/// box-and-arrow diagram. Built only through `SeriesOutcome::new`, deserialising included.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedOutcome")]
pub struct SeriesOutcome {
    label: String,
    part: i32,
    text: String,
    diagram: Vec<DiagramToken>,
}

/// A step of an outcome's diagram.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DiagramToken {
    Box { text: String, tone: BoxTone },
    Arrow { glyph: Arrow },
}

/// The board's box styles (`.bx` and its `a f v g b d` variants).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BoxTone {
    Plain,
    Outline,
    Filled,
    Violet,
    Green,
    Bad,
    Dashed,
}

/// The arrows the boards draw between boxes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Arrow {
    #[serde(rename = "→")]
    Right,
    #[serde(rename = "←")]
    Left,
    #[serde(rename = "↔")]
    Both,
    #[serde(rename = "⇄")]
    Exchange,
}

#[derive(Deserialize)]
struct UncheckedOutcome {
    label: String,
    part: i32,
    text: String,
    diagram: Vec<DiagramToken>,
}

impl TryFrom<UncheckedOutcome> for SeriesOutcome {
    type Error = DomainError;

    fn try_from(raw: UncheckedOutcome) -> Result<Self, DomainError> {
        SeriesOutcome::new(&raw.label, raw.part, &raw.text, raw.diagram)
    }
}

/// Lengths that keep a card on the board's three-column grid without wrapping.
const MAX_LABEL: usize = 16;
const MAX_TEXT: usize = 140;
const MAX_BOX_TEXT: usize = 10;
const MAX_DIAGRAM: usize = 7;

fn check_length(what: &str, value: &str, max: usize) -> Result<(), DomainError> {
    let count = value.chars().count();
    if count == 0 || count > max {
        return Err(DomainError::Validation(format!(
            "outcome {what} must be 1 to {max} characters"
        )));
    }
    Ok(())
}

impl SeriesOutcome {
    pub fn new(
        label: &str,
        part: i32,
        text: &str,
        diagram: Vec<DiagramToken>,
    ) -> Result<Self, DomainError> {
        let label = label.trim();
        let text = text.trim();
        check_length("label", label, MAX_LABEL)?;
        check_length("text", text, MAX_TEXT)?;
        if part < 1 {
            return Err(DomainError::Validation(
                "an outcome names the part it comes from, 1 or later".to_owned(),
            ));
        }
        if diagram.is_empty() || diagram.len() > MAX_DIAGRAM {
            return Err(DomainError::Validation(format!(
                "an outcome's diagram has 1 to {MAX_DIAGRAM} steps"
            )));
        }
        let diagram = diagram
            .into_iter()
            .map(|token| match token {
                DiagramToken::Box { text, tone } => {
                    let text = text.trim().to_owned();
                    check_length("box", &text, MAX_BOX_TEXT)?;
                    Ok(DiagramToken::Box { text, tone })
                }
                arrow => Ok(arrow),
            })
            .collect::<Result<_, DomainError>>()?;
        Ok(Self {
            label: label.to_owned(),
            part,
            text: text.to_owned(),
            diagram,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_slug_is_derived_from_the_name() {
        let series = Series::new(
            "Lock-free data structures in Rust",
            "",
            SeriesStatus::InProgress,
            vec![],
            vec![],
        )
        .unwrap();
        assert_eq!(series.slug.as_str(), "lock-free-data-structures-in-rust");
    }

    #[test]
    fn rejects_a_blank_name_or_one_without_letters() {
        assert!(Series::new("  ", "", SeriesStatus::InProgress, vec![], vec![]).is_err());
        assert!(Series::new("—", "", SeriesStatus::InProgress, vec![], vec![]).is_err());
    }

    #[test]
    fn drops_blank_planned_parts() {
        let series = Series::new(
            "db",
            "",
            SeriesStatus::Complete,
            vec![" A Treiber stack ".to_owned(), "  ".to_owned()],
            vec![],
        )
        .unwrap();
        assert_eq!(series.planned_parts, vec!["A Treiber stack".to_owned()]);
    }

    #[test]
    fn trims_the_completion_sentence_and_rejects_a_paragraph() {
        let series = Series::new("db", "", SeriesStatus::Complete, vec![], vec![]).unwrap();
        let trimmed = series
            .clone()
            .with_completion("  You can now run it.  ")
            .unwrap();
        assert_eq!(trimmed.completion, "You can now run it.");
        assert!(series.with_completion(&"x".repeat(281)).is_err());
    }

    #[test]
    fn parses_only_known_statuses() {
        assert_eq!(SeriesStatus::parse("complete"), Ok(SeriesStatus::Complete));
        assert!(SeriesStatus::parse("archived").is_err());
    }

    fn boxes(texts: &[&str]) -> Vec<DiagramToken> {
        texts
            .iter()
            .map(|text| DiagramToken::Box {
                text: (*text).to_owned(),
                tone: BoxTone::Plain,
            })
            .collect()
    }

    #[test]
    fn reads_an_outcome_as_the_frontend_writes_it() {
        let outcome: SeriesOutcome = serde_json::from_value(serde_json::json!({
            "label": "Reclaim",
            "part": 2,
            "text": "Free popped nodes without a use-after-free.",
            "diagram": [
                { "kind": "box", "text": "hp[0]", "tone": "violet" },
                { "kind": "arrow", "glyph": "↔" },
                { "kind": "box", "text": "epoch 7", "tone": "green" }
            ]
        }))
        .unwrap();
        assert_eq!(outcome.part, 2);
        assert_eq!(outcome.diagram.len(), 3);
    }

    #[test]
    fn deserialising_rejects_an_outcome_new_would_reject() {
        let blank_label = serde_json::json!({
            "label": " ", "part": 1, "text": "x", "diagram": [{ "kind": "arrow", "glyph": "→" }]
        });
        assert!(serde_json::from_value::<SeriesOutcome>(blank_label).is_err());
    }

    #[test]
    fn rejects_part_zero_an_empty_diagram_and_a_box_too_wide_for_the_card() {
        assert!(SeriesOutcome::new("Build", 0, "x", boxes(&["A"])).is_err());
        assert!(SeriesOutcome::new("Build", 1, "x", vec![]).is_err());
        assert!(SeriesOutcome::new("Build", 1, "x", boxes(&["a very long box"])).is_err());
    }

    #[test]
    fn a_series_holds_at_most_two_rows_of_outcomes() {
        let one = SeriesOutcome::new("Build", 1, "x", boxes(&["A"])).unwrap();
        let seven = vec![one; 7];
        assert!(Series::new("db", "", SeriesStatus::Complete, vec![], seven).is_err());
    }
}
