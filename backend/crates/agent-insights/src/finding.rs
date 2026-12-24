use serde::{Deserialize, Serialize};
use serde_json::Value;
use time::OffsetDateTime;

/// How much a finding matters. Ordered: a warning outranks a note, and anything outranks what is only good to know.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    /// Good to know: nothing is wrong and nothing has to be done.
    Calm,
    /// Worth knowing.
    Note,
    /// Worth doing soon.
    Warn,
    /// Something is wrong now.
    Act,
}

impl Severity {
    /// The stored word.
    pub fn as_str(self) -> &'static str {
        match self {
            Severity::Calm => "calm",
            Severity::Note => "note",
            Severity::Warn => "warn",
            Severity::Act => "act",
        }
    }

    /// The other direction of [`Severity::as_str`]; an unknown word reads as a note.
    pub fn from_word(word: &str) -> Self {
        match word {
            "calm" => Severity::Calm,
            "warn" => Severity::Warn,
            "act" => Severity::Act,
            _ => Severity::Note,
        }
    }
}

/// What a finding is about: a kind of thing and which one ("document", "raft-leader-election").
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Subject {
    /// The kind of thing.
    pub kind: String,
    /// Which one of that kind.
    pub id: String,
}

impl Subject {
    /// A subject of `kind` named `id`.
    pub fn new(kind: impl Into<String>, id: impl Into<String>) -> Self {
        Self {
            kind: kind.into(),
            id: id.into(),
        }
    }
}

/// One number or name a finding rests on, with the question that produced it, so "Why" can show both.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Fact {
    /// What it measures ("days since update").
    pub name: String,
    /// The value: a number, a string or a list of them.
    pub value: Value,
    /// Where it came from, in the host's words ("now() - documents.updated_at").
    pub source: String,
}

impl Fact {
    /// A fact called `name` with `value`, read from `source`.
    pub fn new(
        name: impl Into<String>,
        value: impl Into<Value>,
        source: impl Into<String>,
    ) -> Self {
        Self {
            name: name.into(),
            value: value.into(),
            source: source.into(),
        }
    }
}

/// The one thing a reader can do about a finding: a label and where it leads.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Action {
    /// The button's words.
    pub label: String,
    /// A deep link inside the app.
    pub href: String,
}

/// A question a finding hands to the assistant: it opens drafted in the panel and is sent only when the owner sends it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Ask {
    /// The button's words.
    pub label: String,
    /// The drafted question, written from the finding's own facts.
    pub prompt: String,
}

/// What a detector saw: the fixed sentence, the numbers behind it, and how much it matters.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Finding {
    /// The detector's id.
    pub detector: String,
    /// What it is about.
    pub subject: Subject,
    /// How much it matters.
    pub severity: Severity,
    /// The numbers and names the headline and body use, and nothing else.
    pub facts: Vec<Fact>,
    /// The fixed headline.
    pub headline: String,
    /// The fixed one-line body.
    pub body: String,
    /// The next step, when there is one.
    pub action: Option<Action>,
    /// A prepared question for the assistant, when the next step is a proposal rather than a page.
    pub ask: Option<Ask>,
    /// Surfaces that may show it ("articles", "library", "home").
    pub surfaces: Vec<String>,
    /// How much it is worth, 0 to 1.
    pub value: f32,
    /// How sure the detector is, 0 to 1. Small samples lower it.
    pub confidence: f32,
    /// When it stops being true by itself, if known.
    pub valid_until: Option<OffsetDateTime>,
}

/// A check that reads one prepared input and reports what it found. Pure: no I/O, no clock but `now`.
pub trait Detector<Input>: Send + Sync {
    /// A stable id, used in keys, switches and the acted-on rate.
    fn id(&self) -> &'static str;
    /// What the check does, in a line, for the settings screen.
    fn describes(&self) -> &'static str;
    /// Findings over `input` as of `now`.
    fn detect(&self, input: &Input, now: OffsetDateTime) -> Vec<Finding>;
}

const OFFSET: u64 = 0xcbf2_9ce4_8422_2325;
const PRIME: u64 = 0x0100_0000_01b3;

/// FNV-1a: the same number in every process and version, which a stored key must have.
pub(crate) fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(OFFSET, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(PRIME)
    })
}

/// The stable identity of a finding: the same detector about the same subject is one row, whatever its numbers.
pub fn key(detector: &str, subject: &Subject) -> String {
    format!(
        "{:016x}",
        fnv1a(format!("{detector}\u{1f}{}\u{1f}{}", subject.kind, subject.id).as_bytes())
    )
}

/// A hash of the facts' names and values, to know whether wording written for them is still true.
pub fn facts_hash(facts: &[Fact]) -> String {
    let mut text = String::new();
    for fact in facts {
        text.push_str(&fact.name);
        text.push('\u{1f}');
        text.push_str(&fact.value.to_string());
        text.push('\u{1e}');
    }
    format!("{:016x}", fnv1a(text.as_bytes()))
}
