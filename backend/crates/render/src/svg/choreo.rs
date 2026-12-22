//! The choreography compiler (docs/AGENT-PLAN.md W15): a short list of steps that show, hide, dim or move parts of a drawing,
//! named by the ids the cleaner and the diagram compiler give them. A step can only change `opacity` or `transform`, always over
//! one of the site's motion durations, so the result cannot flash, jank layout or outstay a time cap. It compiles to
//! `:::diagram-sequence` frames (the stepped form a reader controls, which is also the reduced-motion form), to a timeline the editor
//! previews with a scrubber, and to CSS keyframes with their own `prefers-reduced-motion` block.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;

use serde::{Deserialize, Serialize};

use super::xml::{self, Element, Node};

const MAX_STEPS: usize = 12;
const MAX_TARGETS_PER_STEP: usize = 12;
/// Past this a reader waits for the picture instead of reading it.
const MAX_TOTAL_MS: u32 = 8_000;
/// The pause between one step and the next while previewing, so a reader can take in each.
const HOLD_MS: u32 = 600;
/// How far a part may be moved before it is probably meant to be somewhere else in the drawing.
const MAX_MOVE: f64 = 400.0;
const DIMMED_OPACITY: f64 = 0.35;
const MAX_FLIPS_PER_SECOND: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    /// Fades the parts in; they start hidden.
    Show,
    Hide,
    /// Leaves the parts visible but quiet, so another can stand out.
    Dim,
    Move,
}

/// The site's three durations (`--dur-fast`, `--dur`, `--dur-slow`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Speed {
    Fast,
    #[default]
    Base,
    Slow,
}

impl Speed {
    fn milliseconds(self) -> u32 {
        match self {
            Self::Fast => 120,
            Self::Base => 180,
            Self::Slow => 280,
        }
    }

    fn token(self) -> &'static str {
        match self {
            Self::Fast => "var(--dur-fast)",
            Self::Base => "var(--dur)",
            Self::Slow => "var(--dur-slow)",
        }
    }
}

/// The site's two curves (`--ease`, `--spring`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Easing {
    #[default]
    Standard,
    Spring,
}

impl Easing {
    fn value(self) -> &'static str {
        match self {
            Self::Standard => "cubic-bezier(0.22, 1, 0.36, 1)",
            Self::Spring => "cubic-bezier(0.34, 1.56, 0.64, 1)",
        }
    }

    fn token(self) -> &'static str {
        match self {
            Self::Standard => "var(--ease)",
            Self::Spring => "var(--spring)",
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct Step {
    #[serde(rename = "do")]
    pub action: Action,
    pub targets: Vec<String>,
    #[serde(default)]
    pub caption: Option<String>,
    /// For `move`: how far, in the drawing's own units.
    #[serde(default)]
    pub dx: f64,
    #[serde(default)]
    pub dy: f64,
    /// Starts together with the step before instead of after it.
    #[serde(default)]
    pub with_previous: bool,
    #[serde(default)]
    pub speed: Speed,
    #[serde(default)]
    pub easing: Easing,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Spec {
    pub steps: Vec<Step>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Frame {
    pub caption: String,
    pub svg: String,
}

/// One part changing one property, for the preview's scrubber.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Tween {
    pub target: String,
    pub property: &'static str,
    pub from: String,
    pub to: String,
    pub start_ms: u32,
    pub duration_ms: u32,
    pub easing: &'static str,
    /// The same duration and curve as CSS custom properties, for the stylesheet.
    #[serde(skip)]
    duration_token: &'static str,
    #[serde(skip)]
    easing_token: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct Compiled {
    /// The `:::diagram-sequence` block: the drawing as it starts, then after each step.
    pub block: String,
    pub frames: Vec<Frame>,
    pub timeline: Vec<Tween>,
    pub total_ms: u32,
    /// Keyframes on the motion tokens with a reduced-motion block; one diagram to a page, since it selects by id.
    pub css: String,
    pub warnings: Vec<String>,
}

/// Why the steps were refused: every problem found, so a model can fix them in one round.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ChoreoError {
    pub problems: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct State {
    opacity: f64,
    dx: f64,
    dy: f64,
}

const REST: State = State {
    opacity: 1.0,
    dx: 0.0,
    dy: 0.0,
};

/// Compiles `spec` against `svg`, which must hold every id the steps name.
pub fn compile(svg: &str, spec: &Spec) -> Result<Compiled, ChoreoError> {
    let mut root = xml::parse(svg)
        .map_err(|error| problem(format!("the drawing could not be read: {error}")))?;
    super::make_publishable(&mut root);
    let mut known = BTreeSet::new();
    collect_ids(&root, &mut known);
    check(spec, &known)?;
    let spec = &with_joining_edges(spec, &known);

    let initial = initial_states(spec);
    let mut state = initial.clone();
    let mut frames = vec![Frame {
        caption: "Start".to_owned(),
        svg: apply(&root, &state),
    }];
    // One frame per group: a step and the ones that start with it are a single press for the reader.
    for group in spec.steps.chunk_by(|_, next| next.with_previous) {
        for step in group {
            for target in &step.targets {
                let current = state.entry(target.clone()).or_insert(REST);
                *current = after(step, *current);
            }
        }
        frames.push(Frame {
            caption: caption_of(group, frames.len()),
            svg: apply(&root, &state),
        });
    }

    let (timeline, total_ms) = schedule(spec, &initial);
    let mut warnings = warnings(spec, &timeline, &root);
    warnings.sort();
    warnings.dedup();
    if total_ms > MAX_TOTAL_MS {
        return Err(problem(format!(
            "the steps take {total_ms} ms; at most {MAX_TOTAL_MS} ms, so split them into two diagrams"
        )));
    }
    // A reader's first step shows something: a start with every part still hidden is left out of the block.
    let shown_from = usize::from(frames.len() > 1 && is_blank(&root, &initial));
    Ok(Compiled {
        block: block(&frames[shown_from..]),
        css: css(spec, &initial, &timeline),
        frames,
        timeline,
        total_ms,
        warnings,
    })
}

fn problem(message: String) -> ChoreoError {
    ChoreoError {
        problems: vec![message],
    }
}

fn collect_ids(element: &Element, into: &mut BTreeSet<String>) {
    if let Some(id) = element.attribute("id") {
        into.insert(id.to_owned());
    }
    for child in element.child_elements() {
        collect_ids(child, into);
    }
}

fn check(spec: &Spec, known: &BTreeSet<String>) -> Result<(), ChoreoError> {
    let mut problems = Vec::new();
    if spec.steps.is_empty() {
        problems.push("there are no steps".to_owned());
    }
    if spec.steps.len() > MAX_STEPS {
        problems.push(format!(
            "at most {MAX_STEPS} steps; this has {}",
            spec.steps.len()
        ));
    }
    for (index, step) in spec.steps.iter().enumerate() {
        let number = index + 1;
        if step.targets.is_empty() || step.targets.len() > MAX_TARGETS_PER_STEP {
            problems.push(format!(
                "step {number} must name between 1 and {MAX_TARGETS_PER_STEP} targets"
            ));
        }
        for target in step
            .targets
            .iter()
            .filter(|target| !known.contains(*target))
        {
            let near: Vec<&str> = known
                .iter()
                .filter(|id| id.starts_with("node-") || id.starts_with("edge-"))
                .map(String::as_str)
                .take(8)
                .collect();
            problems.push(format!(
                "step {number} names `{target}`, which is not in the drawing (it has: {})",
                near.join(", ")
            ));
        }
        if step.action == Action::Move {
            if step.dx == 0.0 && step.dy == 0.0 {
                problems.push(format!("step {number} moves nothing: give dx or dy"));
            }
            if !step.dx.is_finite() || !step.dy.is_finite() {
                problems.push(format!("step {number} has a distance that is not a number"));
            }
        }
        if index == 0 && step.with_previous {
            problems.push("the first step cannot start with the one before it".to_owned());
        }
    }
    if problems.is_empty() {
        Ok(())
    } else {
        Err(ChoreoError { problems })
    }
}

/// A diagram's edge that no step names follows the nodes it joins (`edge-a-b` joins `node-a` and `node-b`): it appears with
/// the later of them to be shown and goes with the first to be hidden, so a line never hangs in the air with no box.
fn with_joining_edges(spec: &Spec, known: &BTreeSet<String>) -> Spec {
    let nodes: Vec<&str> = known
        .iter()
        .filter_map(|id| id.strip_prefix("node-"))
        .collect();
    let named: BTreeSet<&str> = spec
        .steps
        .iter()
        .flat_map(|step| step.targets.iter().map(String::as_str))
        .collect();
    let mut out = spec.clone();
    let joins = |edge: &str| -> Option<[String; 2]> {
        let ends = edge.strip_prefix("edge-")?;
        // A second edge between the same two nodes ends in a number.
        let unnumbered = ends
            .rsplit_once('-')
            .filter(|(_, last)| last.parse::<u32>().is_ok())
            .map(|(front, _)| front);
        [Some(ends), unnumbered]
            .into_iter()
            .flatten()
            .find_map(|ends| {
                nodes.iter().find_map(|from| {
                    let to = ends.strip_prefix(from)?.strip_prefix('-')?;
                    nodes
                        .contains(&to)
                        .then(|| [format!("node-{from}"), format!("node-{to}")])
                })
            })
    };
    for edge in known.iter().filter(|id| !named.contains(id.as_str())) {
        let Some(ends) = joins(edge) else { continue };
        // Where each end is first mentioned, if that is to show it: it is hidden until then.
        let appears = ends.iter().filter_map(|end| {
            let first = spec
                .steps
                .iter()
                .position(|step| step.targets.contains(end))?;
            (spec.steps[first].action == Action::Show).then_some(first)
        });
        if let Some(step) = appears.max() {
            out.steps[step].targets.push(edge.clone());
        }
        let goes = spec.steps.iter().position(|step| {
            step.action == Action::Hide && ends.iter().any(|end| step.targets.contains(end))
        });
        if let Some(step) = goes {
            out.steps[step].targets.push(edge.clone());
        }
    }
    out
}

/// Whether every part of the drawing that would be painted is hidden.
fn is_blank(root: &Element, states: &BTreeMap<String, State>) -> bool {
    root.child_elements()
        .filter(|child| {
            !matches!(
                child.name.as_str(),
                "title" | "desc" | "defs" | "style" | "metadata"
            )
        })
        .all(|child| {
            child
                .attribute("id")
                .and_then(|id| states.get(id))
                .is_some_and(|state| state.opacity == 0.0)
        })
}

/// A part whose first step shows it starts hidden; every other part starts as drawn.
fn initial_states(spec: &Spec) -> BTreeMap<String, State> {
    let mut seen = BTreeSet::new();
    let mut initial = BTreeMap::new();
    for step in &spec.steps {
        for target in &step.targets {
            if seen.insert(target.clone()) {
                initial.insert(
                    target.clone(),
                    if step.action == Action::Show {
                        State {
                            opacity: 0.0,
                            ..REST
                        }
                    } else {
                        REST
                    },
                );
            }
        }
    }
    initial
}

fn after(step: &Step, state: State) -> State {
    match step.action {
        Action::Show => State {
            opacity: 1.0,
            ..state
        },
        Action::Hide => State {
            opacity: 0.0,
            ..state
        },
        Action::Dim => State {
            opacity: DIMMED_OPACITY,
            ..state
        },
        Action::Move => State {
            dx: state.dx + step.dx,
            dy: state.dy + step.dy,
            ..state
        },
    }
}

/// The first caption a group of steps gives, or its place in the sequence.
fn caption_of(group: &[Step], number: usize) -> String {
    group
        .iter()
        .filter_map(|step| step.caption.as_deref().map(str::trim))
        .find(|caption| !caption.is_empty())
        .map_or_else(
            || format!("Step {number}"),
            |caption| caption.replace('"', "'"),
        )
}

fn number(value: f64) -> String {
    let text = format!("{:.2}", (value * 100.0).round() / 100.0);
    text.trim_end_matches('0').trim_end_matches('.').to_owned()
}

/// The drawing with each named part's opacity and offset written as presentation attributes, which survive the sanitizer.
fn apply(root: &Element, states: &BTreeMap<String, State>) -> String {
    let mut copy = root.clone();
    set_states(&mut copy, states);
    xml::write_as_drawn(&copy)
}

fn set_states(element: &mut Element, states: &BTreeMap<String, State>) {
    if let Some(state) = element
        .attribute("id")
        .and_then(|id| states.get(id))
        .copied()
    {
        if (state.opacity - 1.0).abs() > f64::EPSILON {
            element.set_attribute("opacity", number(state.opacity));
        }
        if state.dx != 0.0 || state.dy != 0.0 {
            let own = element
                .attribute("transform")
                .map(|existing| format!(" {existing}"))
                .unwrap_or_default();
            element.set_attribute(
                "transform",
                format!("translate({} {}){own}", number(state.dx), number(state.dy)),
            );
        }
    }
    for node in &mut element.children {
        if let Node::Element(child) = node {
            set_states(child, states);
        }
    }
}

fn block(frames: &[Frame]) -> String {
    let mut out = String::from(":::diagram-sequence\n");
    for frame in frames {
        let _ = write!(out, ":::step \"{}\"\n{}\n:::\n", frame.caption, frame.svg);
    }
    out.push_str(":::");
    out
}

/// Each step's changes laid on a clock: a step starts when the one before it ends and the pause has passed, or with it.
fn schedule(spec: &Spec, initial: &BTreeMap<String, State>) -> (Vec<Tween>, u32) {
    let mut state = initial.clone();
    let mut tweens = Vec::new();
    let (mut group_start, mut group_end) = (0, 0);
    for (index, step) in spec.steps.iter().enumerate() {
        let duration = step.speed.milliseconds();
        let start = if index == 0 {
            0
        } else if step.with_previous {
            group_start
        } else {
            group_end + HOLD_MS
        };
        if !step.with_previous {
            group_start = start;
        }
        group_end = if step.with_previous {
            group_end.max(start + duration)
        } else {
            start + duration
        };
        for target in &step.targets {
            let before = state.get(target).copied().unwrap_or(REST);
            let now = after(step, before);
            state.insert(target.clone(), now);
            let (property, from, to) = match step.action {
                Action::Move => (
                    "transform",
                    format!(
                        "translate({}px, {}px)",
                        number(before.dx),
                        number(before.dy)
                    ),
                    format!("translate({}px, {}px)", number(now.dx), number(now.dy)),
                ),
                _ => ("opacity", number(before.opacity), number(now.opacity)),
            };
            tweens.push(Tween {
                target: target.clone(),
                property,
                from,
                to,
                start_ms: start,
                duration_ms: duration,
                easing: step.easing.value(),
                duration_token: step.speed.token(),
                easing_token: step.easing.token(),
            });
        }
    }
    (tweens, group_end)
}

fn warnings(spec: &Spec, timeline: &[Tween], root: &Element) -> Vec<String> {
    let mut warnings = Vec::new();
    let (width, height) = root.view_box_size();
    let mut moved: BTreeMap<&str, (f64, f64)> = BTreeMap::new();
    for step in spec.steps.iter().filter(|step| step.action == Action::Move) {
        if step.dx.abs() > MAX_MOVE || step.dy.abs() > MAX_MOVE {
            warnings.push(format!(
                "a move of {} by {} is long; the part may leave the drawing",
                number(step.dx),
                number(step.dy)
            ));
        }
        for target in &step.targets {
            let total = moved.entry(target).or_default();
            total.0 += step.dx;
            total.1 += step.dy;
        }
    }
    for (target, (dx, dy)) in moved {
        if width.is_some_and(|width| dx.abs() > width)
            || height.is_some_and(|height| dy.abs() > height)
        {
            warnings.push(format!(
                "`{target}` ends up moved further than the drawing is wide or tall"
            ));
        }
    }
    for target in timeline
        .iter()
        .map(|tween| tween.target.as_str())
        .collect::<BTreeSet<_>>()
    {
        let flips: Vec<u32> = timeline
            .iter()
            .filter(|tween| {
                tween.target == target && tween.property == "opacity" && tween.from != tween.to
            })
            .map(|tween| tween.start_ms)
            .collect();
        let busiest = flips
            .iter()
            .map(|&start| {
                flips
                    .iter()
                    .filter(|&&other| other >= start && other < start + 1000)
                    .count()
            })
            .max()
            .unwrap_or(0);
        if busiest > MAX_FLIPS_PER_SECOND {
            warnings.push(format!(
                "`{target}` fades {busiest} times in one second, which can read as flashing"
            ));
        }
    }
    warnings
}

/// Keyframes per tween over the site's duration and curve tokens, parts that first appear held hidden until their turn, and a reduced-motion
/// block that skips straight to where each part ends up.
fn css(spec: &Spec, initial: &BTreeMap<String, State>, timeline: &[Tween]) -> String {
    let mut out = String::new();
    let mut animations: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    for (number, tween) in timeline.iter().enumerate() {
        let name = format!("choreo-{}", number + 1);
        let _ = writeln!(
            out,
            "@keyframes {name} {{ from {{ {} }} to {{ {} }} }}",
            declaration(tween.property, &tween.from),
            declaration(tween.property, &tween.to)
        );
        animations.entry(&tween.target).or_default().push(format!(
            "{name} {} {} {}ms forwards",
            tween.duration_token, tween.easing_token, tween.start_ms
        ));
    }
    for (target, list) in &animations {
        let start = initial.get(*target).copied().unwrap_or(REST);
        let resting = if start.opacity < 1.0 {
            " opacity: 0;"
        } else {
            ""
        };
        let _ = writeln!(
            out,
            "#{target} {{{resting} animation: {}; }}",
            list.join(", ")
        );
    }
    out.push_str("@media (prefers-reduced-motion: reduce) {\n");
    let mut end = initial.clone();
    for step in &spec.steps {
        for target in &step.targets {
            let current = end.entry(target.clone()).or_insert(REST);
            *current = after(step, *current);
        }
    }
    for (target, state) in &end {
        let _ = writeln!(
            out,
            "  #{target} {{ animation: none; opacity: {}; transform: translate({}px, {}px); }}",
            number(state.opacity),
            number(state.dx),
            number(state.dy)
        );
    }
    out.push_str("}\n");
    out
}

fn declaration(property: &str, value: &str) -> String {
    format!("{property}: {value};")
}

#[cfg(test)]
mod tests;
