//! The steps of a drawing: the order its boxes and arrows are told in, one sentence each (`@step api, api -> queue: …`).

use serde::{Deserialize, Serialize};

use super::{Spec, edge_ids, groups};

const MAX_STEPS: usize = 12;
const MAX_TEXT_CHARS: usize = 400;
/// A step that is played shows its words for a moment. Longer than this it is still drawn, and [`super::verify`] says so.
pub(super) const PLAYED_TEXT_CHARS: usize = 160;

/// One step: what is lit, and what is said.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct StepSpec {
    /// Boxes by id (`queue`) and arrows by their ends (`api -> queue`).
    pub parts: Vec<String>,
    pub text: String,
}

/// The two ends of an arrow written as `api -> queue`.
fn ends(part: &str) -> Option<(&str, &str)> {
    let (from, to) = part.split_once("->")?;
    Some((from.trim_end_matches('-').trim(), to.trim()))
}

/// The ids `part` is drawn with: one box, or every arrow between its two ends. Empty when `spec` has no such part.
fn drawn_ids(spec: &Spec, part: &str) -> Vec<String> {
    match ends(part) {
        Some((from, to)) => spec
            .edges
            .iter()
            .zip(edge_ids(spec))
            .filter(|(edge, _)| edge.from == from && edge.to == to)
            .map(|(_, id)| id)
            .collect(),
        None => spec
            .nodes
            .iter()
            .filter(|node| node.id == part.trim())
            .map(|node| format!("node-{}", node.id))
            .collect(),
    }
}

/// How a step names the part drawn with `id` (`node-queue`, `edge-api-queue`), or a part already named that way.
pub fn part_drawn_as(spec: &Spec, id: &str) -> Option<String> {
    let id = id.trim();
    if !drawn_ids(spec, id).is_empty() {
        return Some(id.to_owned());
    }
    let node = spec
        .nodes
        .iter()
        .find(|node| id.strip_prefix("node-") == Some(node.id.as_str()))
        .map(|node| node.id.clone());
    node.or_else(|| {
        spec.edges
            .iter()
            .zip(edge_ids(spec))
            .find(|(_, drawn)| drawn == id)
            .map(|(edge, _)| format!("{} -> {}", edge.from, edge.to))
    })
}

/// Everything step `step` lights, by the ids the parts are drawn with. A box round others is lit with any of them.
pub(super) fn lit(spec: &Spec, step: &StepSpec) -> Vec<String> {
    let boxes = spec
        .groups
        .iter()
        .zip(groups::drawn_ids(spec))
        .filter(|(group, _)| {
            group
                .around
                .iter()
                .any(|id| step.parts.iter().any(|part| part.trim() == id))
        })
        .map(|(_, id)| id);
    step.parts
        .iter()
        .flat_map(|part| drawn_ids(spec, part))
        .chain(boxes)
        .collect()
}

pub(super) fn problems(spec: &Spec) -> Vec<String> {
    let mut found = Vec::new();
    if spec.steps.len() > MAX_STEPS {
        found.push(format!(
            "a drawing has at most {MAX_STEPS} steps; this has {}",
            spec.steps.len()
        ));
    }
    for (at, step) in spec.steps.iter().enumerate() {
        let n = at + 1;
        let length = step.text.trim().chars().count();
        if length == 0 || length > MAX_TEXT_CHARS {
            found.push(format!(
                "step {n} must say something in 1 to {MAX_TEXT_CHARS} characters"
            ));
        }
        if step.parts.is_empty() {
            found.push(format!("step {n} names no box or arrow"));
        }
        for part in &step.parts {
            if drawn_ids(spec, part).is_empty() {
                found.push(format!(
                    "step {n} names `{part}`, which is not in the drawing"
                ));
            }
        }
    }
    found
}

/// Takes what is no longer drawn out of the steps, and the steps that are left with nothing.
pub(super) fn forget_missing(spec: &mut Spec) {
    let mut steps = std::mem::take(&mut spec.steps);
    for step in &mut steps {
        step.parts.retain(|part| !drawn_ids(spec, part).is_empty());
    }
    steps.retain(|step| !step.parts.is_empty());
    spec.steps = steps;
}
