//! The diagram compiler (docs/AGENT-PLAN.md W14): a small spec of nodes and edges becomes a laid-out SVG in the site's tokens,
//! with the problems a reader would see (an edge through a node, a label wider than its box, an outline too faint in some theme)
//! reported rather than hoped away. A model writes the spec; it never draws coordinates, so a diagram cannot come out
//! hand-misaligned, and the same spec always compiles to the same picture.

mod emit;
mod layout;
mod verify;

use serde::{Deserialize, Serialize};

pub use verify::{Problem, Severity};

const MAX_NODES: usize = 24;
const MAX_EDGES: usize = 48;
const MAX_LABEL_CHARS: usize = 32;
/// The post's column: a drawing wider than this is shrunk until its 11px text no longer reads.
const COLUMN_WIDTH: u32 = 720;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    /// Layers run left to right.
    #[default]
    Right,
    /// Layers run top to bottom, which fits a narrow column better.
    Down,
}

/// The theme token a node's outline and an edge's label take; every one is a colour the themes define.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Tone {
    #[default]
    Acc,
    Fnc,
    Vio,
    Grn,
    Warn,
    Bad,
    Dim,
}

impl Tone {
    pub(crate) fn token(self) -> &'static str {
        match self {
            Self::Acc => "acc",
            Self::Fnc => "fnc",
            Self::Vio => "vio",
            Self::Grn => "grn",
            Self::Warn => "warn",
            Self::Bad => "bad",
            Self::Dim => "dim",
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct NodeSpec {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub tone: Tone,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EdgeSpec {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub dashed: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Spec {
    #[serde(default)]
    pub direction: Direction,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub desc: Option<String>,
    pub nodes: Vec<NodeSpec>,
    #[serde(default)]
    pub edges: Vec<EdgeSpec>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Placed {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Compiled {
    pub svg: String,
    pub width: u32,
    pub height: u32,
    pub nodes: Vec<Placed>,
    /// Ids of the edges, for a choreography to address.
    pub edges: Vec<String>,
    pub problems: Vec<Problem>,
}

/// Why a spec was refused: every problem found, so a model can fix them in one round.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SpecError {
    pub problems: Vec<String>,
}

impl std::fmt::Display for SpecError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.problems.join("; "))
    }
}

/// Checks the spec's shape: sizes, ids, labels and that every edge joins two nodes.
fn validate(spec: &Spec) -> Result<(), SpecError> {
    let mut problems = Vec::new();
    if spec.nodes.is_empty() {
        problems.push("there are no nodes".to_owned());
    }
    if spec.nodes.len() > MAX_NODES {
        problems.push(format!(
            "a diagram has at most {MAX_NODES} nodes; this has {}",
            spec.nodes.len()
        ));
    }
    if spec.edges.len() > MAX_EDGES {
        problems.push(format!(
            "a diagram has at most {MAX_EDGES} edges; this has {}",
            spec.edges.len()
        ));
    }
    let mut seen = std::collections::HashSet::new();
    for node in &spec.nodes {
        let valid = !node.id.is_empty()
            && node
                .id
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
            && !node.id.starts_with('-')
            && !node.id.ends_with('-');
        if !valid {
            problems.push(format!(
                "node id `{}` must be lower-case letters, digits and hyphens",
                node.id
            ));
        }
        if !seen.insert(node.id.as_str()) {
            problems.push(format!("node id `{}` is used twice", node.id));
        }
        let length = node.label.trim().chars().count();
        if length == 0 || length > MAX_LABEL_CHARS {
            problems.push(format!(
                "the label of `{}` must be 1 to {MAX_LABEL_CHARS} characters",
                node.id
            ));
        }
    }
    for edge in &spec.edges {
        for end in [&edge.from, &edge.to] {
            if !seen.contains(end.as_str()) {
                problems.push(format!(
                    "the edge {} to {} names a node `{end}` that does not exist",
                    edge.from, edge.to
                ));
            }
        }
        if edge
            .label
            .as_deref()
            .is_some_and(|label| label.chars().count() > MAX_LABEL_CHARS)
        {
            problems.push(format!(
                "the label on {} to {} is over {MAX_LABEL_CHARS} characters",
                edge.from, edge.to
            ));
        }
    }
    if problems.is_empty() {
        Ok(())
    } else {
        Err(SpecError { problems })
    }
}

/// Lays out `spec` and draws it. `Err` lists what is wrong with the spec; `Ok` may still carry problems with the picture.
pub fn compile(spec: &Spec) -> Result<Compiled, SpecError> {
    validate(spec)?;
    let mut placed = layout::layout(spec);
    // Too wide for the column read left to right, so it is drawn top to bottom when that is narrower.
    if spec.direction == Direction::Right && placed.width > COLUMN_WIDTH {
        let down = layout::layout(&Spec {
            direction: Direction::Down,
            ..spec.clone()
        });
        if down.width < placed.width {
            placed = down;
        }
    }
    let svg = emit::svg(spec, &placed);
    let problems = verify::verify(spec, &placed);
    Ok(Compiled {
        width: placed.width,
        height: placed.height,
        nodes: placed
            .nodes
            .iter()
            .map(|node| Placed {
                id: node.id.clone(),
                x: node.x,
                y: node.y,
                width: node.width,
                height: node.height,
            })
            .collect(),
        edges: placed.edges.iter().map(|edge| edge.id.clone()).collect(),
        svg,
        problems,
    })
}

/// A `:::diagram` block holding the compiled drawing, with the caption that numbers it as a figure.
pub fn block(compiled: &Compiled, caption: &str) -> String {
    let caption = caption.trim().replace('"', "'");
    let header = if caption.is_empty() {
        ":::diagram".to_owned()
    } else {
        format!(":::diagram \"{caption}\"")
    };
    format!("{header}\n{}\n:::", compiled.svg)
}

#[cfg(test)]
mod tests;
