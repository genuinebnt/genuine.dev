//! The diagram compiler (docs/AGENT-PLAN.md W14): a small spec of nodes and edges becomes a laid-out SVG in the site's tokens,
//! with the problems a reader would see (an edge through a node, a label wider than its box, an outline too faint in some theme)
//! reported rather than hoped away. A model writes the spec; it never draws coordinates, so a diagram cannot come out
//! hand-misaligned, and the same spec always compiles to the same picture. A post keeps the spec as the few lines of a `:::flow`
//! ([`recipe`]), and [`edit`] changes them one part at a time.

pub mod edit;
mod emit;
mod groups;
mod layout;
pub mod recipe;
pub mod stepped;
mod steps;
mod verify;

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::directive::{Args, Block};
use crate::html;
use crate::svg::figure;
use crate::types::Diagnostic;

pub use groups::GroupSpec;
use layout::{CLOSE, COMPACT, Layout, ROOMY, STACKED, STACKED_AND_WRAPPED, WRAPPED};
pub use steps::{StepSpec, part_drawn_as};
pub use verify::{Problem, Severity};

const MAX_NODES: usize = 24;
const MAX_EDGES: usize = 48;
const MAX_LABEL_CHARS: usize = 32;
/// A character of a box's label, 12px mono.
const CHAR_WIDTH: f64 = 7.3;
/// The post's column: a drawing wider than this is shrunk until its 11px text no longer reads.
const COLUMN_WIDTH: u32 = 720;
/// The room a phone leaves for a drawing. One that is wider gets a second layout for narrow columns.
const PHONE_WIDTH: u32 = 340;
/// The tallest a drawing may be that stays on a phone's screen while its text is read.
const FOLLOWING_PHONE_HEIGHT: u32 = 300;
/// The same on a wide screen.
const FOLLOWING_HEIGHT: u32 = 420;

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

    fn named(word: &str) -> Option<Self> {
        [
            Self::Acc,
            Self::Fnc,
            Self::Vio,
            Self::Grn,
            Self::Warn,
            Self::Bad,
            Self::Dim,
        ]
        .into_iter()
        .find(|tone| tone.token() == word)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct NodeSpec {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub tone: Tone,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct EdgeSpec {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub dashed: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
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
    /// Boxes drawn round some of the others: what lives together.
    #[serde(default)]
    pub groups: Vec<GroupSpec>,
    /// The order the drawing is told in; empty for one that is only looked at.
    #[serde(default)]
    pub steps: Vec<StepSpec>,
    /// The steps are paragraphs of the post, and the drawing stays in view and lights the one being read. Otherwise a reader plays them.
    #[serde(default)]
    pub follow: bool,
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
    problems.extend(groups::problems(spec));
    problems.extend(steps::problems(spec));
    if problems.is_empty() {
        Ok(())
    } else {
        Err(SpecError { problems })
    }
}

/// Lays out `spec` and draws it. `Err` lists what is wrong with the spec; `Ok` may still carry problems with the picture.
pub fn compile(spec: &Spec) -> Result<Compiled, SpecError> {
    validate(spec)?;
    if spec.direction == Direction::Down {
        return Ok(compiled(spec, &layout::layout(spec, &ROOMY)));
    }
    if let Some(across) = across_the_column(spec) {
        return Ok(compiled(spec, &across));
    }
    // One that stays in view while its text is read has no height to spare for being turned.
    if spec.follow {
        let closest = layout::layout(spec, &COMPACT);
        if closest.width <= COLUMN_WIDTH {
            let mut drawn = compiled(spec, &closest);
            drawn.problems.push(Problem {
                severity: Severity::Warning,
                message: "there is no room for the words on its arrows, so they are left out; shorter words or fewer boxes in a row would bring them back".to_owned(),
            });
            return Ok(drawn);
        }
    }
    Ok(compiled(spec, &turned_if_narrower(spec)))
}

/// Left to right in the reading column, closer together when that is what it takes. Turned, arrows that share a box run close together
/// and their words stand in each other's way, so that comes last.
fn across_the_column(spec: &Spec) -> Option<Layout> {
    [&ROOMY, &CLOSE]
        .into_iter()
        .map(|metrics| layout::layout(spec, metrics))
        .find(|across| across.width <= COLUMN_WIDTH)
}

fn turned_if_narrower(spec: &Spec) -> Layout {
    let across = layout::layout(spec, &ROOMY);
    let down = layout::layout(&running_down(spec), &ROOMY);
    if down.width < across.width {
        down
    } else {
        across
    }
}

fn running_down(spec: &Spec) -> Spec {
    Spec {
        direction: Direction::Down,
        ..spec.clone()
    }
}

/// Top to bottom for a phone. Boxes round boxes take room of their own there, so when they make it too wide everything is drawn closer,
/// and then one under another. Without them closer is only for what then fits: words crowd round the arrows, and one that still has to be
/// moved sideways is clearer with room. The names of the boxes go on two lines last, which leaves everything else its room.
fn narrowest_down(spec: &Spec) -> Layout {
    let down = running_down(spec);
    let mut narrowest = layout::layout(&down, &ROOMY);
    let has_groups = !spec.groups.is_empty();
    let broken = if has_groups {
        &STACKED_AND_WRAPPED
    } else {
        &WRAPPED
    };
    for (metrics, is_worth_it) in [(&CLOSE, has_groups), (&STACKED, has_groups), (broken, true)] {
        if narrowest.width <= PHONE_WIDTH {
            break;
        }
        let closer = layout::layout(&down, metrics);
        if closer.width < narrowest.width && (is_worth_it || closer.width <= PHONE_WIDTH) {
            narrowest = closer;
        }
    }
    narrowest
}

fn compiled(spec: &Spec, placed: &Layout) -> Compiled {
    let svg = emit::svg(spec, placed);
    let problems = verify::verify(spec, placed);
    Compiled {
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
    }
}

/// The id each edge of `spec` is drawn with, in order: `edge-api-db`, then `edge-api-db-2` for another between the same two.
fn edge_ids(spec: &Spec) -> Vec<String> {
    let mut used: HashMap<(&str, &str), usize> = HashMap::new();
    spec.edges
        .iter()
        .map(|edge| {
            let seen = used.entry((&edge.from, &edge.to)).or_insert(0);
            *seen += 1;
            let base = format!("edge-{}-{}", edge.from, edge.to);
            if *seen == 1 {
                base
            } else {
                format!("{base}-{seen}")
            }
        })
        .collect()
}

/// One drawing for a wide column and, when that one is too wide for a phone, one for a narrow column.
#[derive(Debug, Clone, Serialize)]
pub struct Drawn {
    pub wide: Compiled,
    pub narrow: Option<Compiled>,
}

/// [`compile`]s `spec` for the reading column and for a phone.
pub fn draw(spec: &Spec) -> Result<Drawn, SpecError> {
    let wide = compile(spec)?;
    let narrow = if wide.width > PHONE_WIDTH && spec.direction == Direction::Right {
        let close = spec
            .follow
            .then(|| compiled(spec, &layout::layout(spec, &COMPACT)))
            .filter(|close| close.width <= PHONE_WIDTH);
        match close {
            Some(close) => Some(close),
            // One that would push its own text off the screen keeps its wide layout, which moves sideways to what is read.
            None => Some(compiled(&running_down(spec), &narrowest_down(spec))).filter(|down| {
                down.width < wide.width && (!spec.follow || down.height <= FOLLOWING_PHONE_HEIGHT)
            }),
        }
    } else {
        None
    };
    Ok(Drawn { wide, narrow })
}

/// `:::flow "Caption"`: the drawing its lines describe, as a figure with a layout for each column width.
pub(crate) fn render(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let caption = args.quoted(0).unwrap_or_default();
    let mut report = |message: String| {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: format!("`:::flow`: {message}"),
        });
    };
    if caption.trim().is_empty() {
        report("give it a caption in quotes that says what it shows".to_owned());
    }
    let spec = recipe::from_block(block);
    if spec
        .as_ref()
        .is_ok_and(|spec| spec.follow && spec.steps.is_empty())
    {
        report("it has no text to follow: add a `@step` line for each paragraph".to_owned());
    }
    let drawn = spec.and_then(|spec| match draw(&spec) {
        Ok(drawn) => Ok(figure(&spec, &drawn, caption)),
        Err(error) => Err(error.problems),
    });
    match drawn {
        Ok(figure) => figure,
        Err(problems) => {
            problems.into_iter().for_each(&mut report);
            String::new()
        }
    }
}

fn figure(spec: &Spec, drawn: &Drawn, caption: &str) -> String {
    // Two layouts, and two drawings on a page, name their parts alike; an id has to be one element's.
    let key = figure::fingerprint(&drawn.wide.svg);
    let strip = |compiled: &Compiled, class: &str| {
        let svg = figure::scope_ids(&name_parts(&compiled.svg), &format!("{class}{key:x}-"));
        let sizes: Vec<_> = figure::measure(&svg).into_iter().collect();
        format!(
            r#"<div class="fig-strip {class}"{}>{}</div>"#,
            figure::size_style(&sizes),
            html::without_blank_lines(&svg)
        )
    };
    let strips = match &drawn.narrow {
        Some(narrow) => strip(&drawn.wide, "flow-wide") + &strip(narrow, "flow-tall"),
        None => strip(&drawn.wide, "flow-only"),
    };
    let caption = html::inline_label(caption);
    if spec.follow && !spec.steps.is_empty() {
        return along(spec, &strips, &caption);
    }
    if spec.steps.is_empty() {
        return format!(
            r#"<figure class="diagram-wrap flow" data-figure>{strips}{}<figcaption>{caption}</figcaption></figure>"#,
            html::OPEN_FIGURE,
        );
    }
    let steps: Vec<_> = spec
        .steps
        .iter()
        .map(|step| html::PlayerStep {
            caption: html::inline_label(&step.text),
            lights: steps::lit(spec, step),
        })
        .collect();
    let stage = format!(r#"<div class="diagram-wrap flow">{strips}</div>"#);
    html::player(&stage, &steps, Some(&caption))
}

/// The drawing over its steps as paragraphs of the post. `lib/followText.ts` lights the part being read; without it every
/// paragraph and every part is there to read.
fn along(spec: &Spec, strips: &str, caption: &str) -> String {
    let rail = "<i></i>".repeat(spec.steps.len());
    let mut out = format!(
        r#"<div class="along"><div class="al-stage"><figure class="diagram-wrap flow" data-figure>{strips}<div class="al-rail" aria-hidden="true">{rail}</div>{}<figcaption>{caption}</figcaption></figure></div>"#,
        html::OPEN_FIGURE,
    );
    for step in &spec.steps {
        out.push_str(&format!(
            r#"<p class="al-step" data-lights="{}">{}</p>"#,
            steps::lit(spec, step).join(" "),
            html::inline_label(&step.text)
        ));
    }
    out + "</div>"
}

/// `svg` with each box and arrow's id repeated as `data-part`, which stays the same in every layout and on every page.
fn name_parts(svg: &str) -> String {
    const GROUP: &str = "<g id=\"";
    let mut pieces = svg.split(GROUP);
    let mut out = pieces.next().unwrap_or_default().to_owned();
    for piece in pieces {
        let id = piece.split('"').next().unwrap_or_default();
        out.push_str(&format!("<g data-part=\"{id}\" id=\"{piece}"));
    }
    out
}

/// The drawing in words, for a reader without it: what it shows, then each arrow.
pub(crate) fn to_markdown(block: &Block) -> Option<String> {
    let spec = recipe::from_block(block).ok()?;
    let name = |id: &str| {
        spec.nodes
            .iter()
            .find(|node| node.id == id)
            .map_or_else(|| id.to_owned(), |node| node.label.clone())
    };
    let heading = [
        spec.title.as_ref().map(|title| format!("**{title}**")),
        spec.desc.clone(),
    ];
    let mut out = heading
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join("\n\n");
    out.push_str("\n\n");
    for edge in &spec.edges {
        let label = edge
            .label
            .as_ref()
            .map(|label| format!(" ({label})"))
            .unwrap_or_default();
        out.push_str(&format!(
            "- {} → {}{label}\n",
            name(&edge.from),
            name(&edge.to)
        ));
    }
    for group in &spec.groups {
        let inside: Vec<String> = group.around.iter().map(|id| name(id)).collect();
        out.push_str(&format!("- Inside {}: {}\n", group.name, inside.join(", ")));
    }
    if !spec.steps.is_empty() {
        out.push('\n');
    }
    for (at, step) in spec.steps.iter().enumerate() {
        let text = &step.text;
        out.push_str(&if spec.follow {
            format!("{text}\n\n")
        } else {
            format!("{}. {text}\n", at + 1)
        });
    }
    Some(out.trim().to_owned())
}

#[cfg(test)]
mod tests;
