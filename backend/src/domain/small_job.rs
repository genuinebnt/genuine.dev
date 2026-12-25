//! The kinds of work the light model may be given, and when it loses one of them.

use serde::{Deserialize, Serialize};

/// A kind of work the light model does well enough to start on. Writing an article, and anything with a program in it, is none.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SmallJob {
    /// Running text said in another way, and what stands under a picture.
    Words,
    Table,
    Chart,
    Drawing,
    /// Any other block of the site.
    Block,
    /// A question in the chat that changes nothing.
    Question,
    /// A change asked for in the chat.
    Change,
}

impl SmallJob {
    pub const ALL: [Self; 7] = [
        Self::Words,
        Self::Table,
        Self::Chart,
        Self::Drawing,
        Self::Block,
        Self::Question,
        Self::Change,
    ];

    /// The word it is kept as.
    pub fn key(self) -> &'static str {
        match self {
            Self::Words => "words",
            Self::Table => "table",
            Self::Chart => "chart",
            Self::Drawing => "drawing",
            Self::Block => "block",
            Self::Question => "question",
            Self::Change => "change",
        }
    }

    pub fn parse(key: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|job| job.key() == key)
    }
}

/// How many of the newest decisions count.
pub const COUNTED: u32 = 10;
/// So many of them turned down take the job away.
const TURNED_DOWN: u32 = 3;

/// What the owner made of the light model's newest work of one kind.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Score {
    /// At most [`COUNTED`].
    pub decided: u32,
    pub turned_down: u32,
}

impl Score {
    /// Whether the job goes to the model of the owner's work from now on.
    pub fn is_lost(self) -> bool {
        self.turned_down >= TURNED_DOWN
    }
}
