//! What a turn of the assistant was given besides the question (docs/AGENT-PLAN.md §41, "Context drawer"): recorded with the
//! turn so the owner can see it, and the kinds the owner may take out of a conversation.

use serde::{Deserialize, Serialize};

use super::{context, memory, style_sheet};

/// A kind of thing the model is given. The spelling is what the database and the browser use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GivenKind {
    StyleSheet,
    Memories,
    /// The conversation's earlier questions and answers, with the summary of the oldest.
    Earlier,
    /// What tools returned while earlier answers were written.
    Found,
    /// The earlier answer, or the words of one, that this message replies to.
    Reply,
    /// Where the owner is and what they attached: sent by the browser with this message only, so it is not taken out here.
    Page,
    /// The files that went with the question and with the few before it. Earlier ones leave with `Earlier`.
    Files,
}

impl GivenKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::StyleSheet => "style_sheet",
            Self::Memories => "memories",
            Self::Earlier => "earlier",
            Self::Found => "found",
            Self::Reply => "reply",
            Self::Page => "page",
            Self::Files => "files",
        }
    }

    /// The kinds the owner can take out of a conversation.
    pub fn removable(name: &str) -> Option<Self> {
        [Self::StyleSheet, Self::Memories, Self::Earlier, Self::Found]
            .into_iter()
            .find(|kind| kind.as_str() == name)
    }
}

/// One thing the model was given: how much of it, and what it was.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Given {
    pub kind: GivenKind,
    pub count: usize,
    pub chars: usize,
    /// The first few, by name or first words; empty where a count says it all.
    pub names: Vec<String>,
}

const NAMES_SHOWN: usize = 12;
const NAME_CHARS: usize = 120;

impl Given {
    /// Nothing when there was none of it, so an empty row is never shown.
    pub fn of(
        kind: GivenKind,
        count: usize,
        chars: usize,
        names: impl IntoIterator<Item = String>,
    ) -> Option<Self> {
        (count > 0 && chars > 0).then(|| Self {
            kind,
            count,
            chars,
            names: names
                .into_iter()
                .take(NAMES_SHOWN)
                .map(|name| name.chars().take(NAME_CHARS).collect())
                .collect(),
        })
    }
}

/// The most characters of it the server itself adds; the background the browser sends and
/// the files have their own limits.
pub const LIMIT_CHARS: usize =
    context::CONTEXT_TOTAL_CHARS + style_sheet::MAX_BYTES + memory::RECALL_CHAR_BUDGET;

/// What the owner took out of a conversation's context.
#[derive(Debug, Clone, Default)]
pub struct LeftOut(Vec<GivenKind>);

impl LeftOut {
    /// From the stored names; one this version does not know is ignored.
    pub fn from_names(names: &[String]) -> Self {
        Self(
            names
                .iter()
                .filter_map(|name| GivenKind::removable(name))
                .collect(),
        )
    }

    pub fn has(&self, kind: GivenKind) -> bool {
        self.0.contains(&kind)
    }
}
