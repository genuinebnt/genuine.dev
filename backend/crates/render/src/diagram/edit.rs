//! Small changes to a drawing (ADR 2026-12-22-drawings-keep-their-recipe). An answer to "what if it crashes?" is a list of these, never a
//! new drawing, so the owner can take one and leave the next, and whatever was not named stays as it was.

use serde::{Deserialize, Serialize};

use super::{
    Direction, EdgeSpec, GroupSpec, NodeSpec, Spec, StepSpec, Tone, edge_ids, groups, steps,
};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Edit {
    /// A new box.
    Add {
        id: String,
        label: String,
        #[serde(default)]
        tone: Tone,
    },
    Rename {
        id: String,
        label: String,
    },
    Colour {
        id: String,
        tone: Tone,
    },
    /// Takes a box out, with the arrows that touch it.
    Remove {
        id: String,
    },
    /// A new arrow.
    Connect {
        from: String,
        to: String,
        #[serde(default)]
        label: Option<String>,
        #[serde(default)]
        dashed: bool,
    },
    Disconnect {
        from: String,
        to: String,
    },
    /// Other words on an arrow; an empty label takes them off.
    Relabel {
        from: String,
        to: String,
        label: String,
    },
    /// A box with a name round some of the others. One of that name is replaced, and what it goes round leaves the box it was in.
    Box {
        name: String,
        around: Vec<String>,
    },
    /// Takes the box round others away; they stay.
    Unbox {
        name: String,
    },
    /// What the drawing shows, for a reader who cannot see it.
    About {
        text: String,
    },
    Direction {
        direction: Direction,
    },
    /// The order the drawing is told in; an empty list takes the steps away.
    Steps {
        steps: Vec<StepSpec>,
    },
    /// Whether the drawing follows the text, or has a Play button.
    Follow {
        on: bool,
    },
}

/// What became of one edit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    /// Done; the ids of the parts it added or changed.
    Done(Vec<String>),
    /// Not possible in this drawing, with the reason.
    Refused(String),
}

/// `spec` after `edits`, and what became of each. An arrow may be listed before the box it goes to: an edit that cannot be made yet is
/// tried again after the others.
pub fn apply(spec: &Spec, edits: &[Edit]) -> (Spec, Vec<Outcome>) {
    let mut after = spec.clone();
    let mut results: Vec<Result<(), String>> = vec![Err(String::new()); edits.len()];
    loop {
        let mut moved = false;
        for (edit, result) in edits.iter().zip(&mut results) {
            if result.is_err() {
                *result = make(&mut after, edit);
                moved |= result.is_ok();
            }
        }
        if !moved {
            break;
        }
    }
    let outcomes = edits
        .iter()
        .zip(results)
        .map(|(edit, result)| match result {
            Ok(()) => Outcome::Done(parts(&after, edit)),
            Err(reason) => Outcome::Refused(reason),
        })
        .collect();
    (after, outcomes)
}

fn make(spec: &mut Spec, edit: &Edit) -> Result<(), String> {
    match edit {
        Edit::Add { id, label, tone } => {
            if spec.nodes.iter().any(|node| node.id == *id) {
                return Err(format!("there is already a box `{id}`"));
            }
            spec.nodes.push(NodeSpec {
                id: id.clone(),
                label: label.clone(),
                tone: *tone,
            });
        }
        Edit::Rename { id, label } => node(spec, id)?.label.clone_from(label),
        Edit::Colour { id, tone } => node(spec, id)?.tone = *tone,
        Edit::Remove { id } => {
            node(spec, id)?;
            spec.nodes.retain(|node| node.id != *id);
            spec.edges.retain(|edge| edge.from != *id && edge.to != *id);
            steps::forget_missing(spec);
            groups::forget_missing(spec);
        }
        Edit::Box { name, around } => {
            let mut told = spec.clone();
            told.groups.retain(|group| !same_name(&group.name, name));
            for group in &mut told.groups {
                group.around.retain(|id| !around.contains(id));
            }
            told.groups.retain(|group| !group.around.is_empty());
            told.groups.push(GroupSpec {
                name: name.trim().to_owned(),
                around: around.clone(),
            });
            if let Some(problem) = groups::problems(&told).into_iter().next() {
                return Err(problem);
            }
            *spec = told;
        }
        Edit::Unbox { name } => {
            let before = spec.groups.len();
            spec.groups.retain(|group| !same_name(&group.name, name));
            if spec.groups.len() == before {
                return Err(format!("there is no box round others named `{name}`"));
            }
        }
        Edit::Connect {
            from,
            to,
            label,
            dashed,
        } => {
            node(spec, from)?;
            node(spec, to)?;
            let label = label.clone().filter(|label| !label.trim().is_empty());
            if spec
                .edges
                .iter()
                .any(|edge| edge.from == *from && edge.to == *to && edge.label == label)
            {
                return Err(format!("there is already an arrow from `{from}` to `{to}`"));
            }
            spec.edges.push(EdgeSpec {
                from: from.clone(),
                to: to.clone(),
                label,
                dashed: *dashed,
            });
        }
        Edit::Disconnect { from, to } => {
            edge(spec, from, to)?;
            spec.edges
                .retain(|edge| edge.from != *from || edge.to != *to);
            steps::forget_missing(spec);
        }
        Edit::Relabel { from, to, label } => {
            edge(spec, from, to)?.label =
                Some(label.clone()).filter(|label| !label.trim().is_empty());
        }
        Edit::About { text } => spec.desc = Some(text.clone()),
        Edit::Direction { direction } => spec.direction = *direction,
        Edit::Follow { on } => spec.follow = *on,
        Edit::Steps { steps } => {
            let told = Spec {
                steps: steps.clone(),
                ..spec.clone()
            };
            if let Some(problem) = steps::problems(&told).into_iter().next() {
                return Err(problem);
            }
            *spec = told;
        }
    }
    Ok(())
}

fn same_name(a: &str, b: &str) -> bool {
    a.trim().to_lowercase() == b.trim().to_lowercase()
}

fn node<'a>(spec: &'a mut Spec, id: &str) -> Result<&'a mut NodeSpec, String> {
    spec.nodes
        .iter_mut()
        .find(|node| node.id == id)
        .ok_or_else(|| format!("there is no box `{id}`"))
}

fn edge<'a>(spec: &'a mut Spec, from: &str, to: &str) -> Result<&'a mut EdgeSpec, String> {
    spec.edges
        .iter_mut()
        .find(|edge| edge.from == from && edge.to == to)
        .ok_or_else(|| format!("there is no arrow from `{from}` to `{to}`"))
}

/// The parts of `spec` that `edit` added or changed, by the ids they are drawn with.
fn parts(spec: &Spec, edit: &Edit) -> Vec<String> {
    match edit {
        Edit::Add { id, .. } | Edit::Rename { id, .. } | Edit::Colour { id, .. } => {
            vec![format!("node-{id}")]
        }
        Edit::Connect { from, to, .. } | Edit::Relabel { from, to, .. } => {
            let same_ends = |edge: &&EdgeSpec| edge.from == *from && edge.to == *to;
            let last = matches!(edit, Edit::Connect { .. });
            let mut found = spec
                .edges
                .iter()
                .zip(edge_ids(spec))
                .filter(|(edge, _)| same_ends(edge))
                .map(|(_, id)| id);
            let id = if last {
                found.next_back()
            } else {
                found.next()
            };
            id.into_iter().collect()
        }
        Edit::Box { name, .. } => spec
            .groups
            .iter()
            .zip(groups::drawn_ids(spec))
            .filter(|(group, _)| same_name(&group.name, name))
            .map(|(_, id)| id)
            .collect(),
        Edit::Remove { .. }
        | Edit::Unbox { .. }
        | Edit::Disconnect { .. }
        | Edit::About { .. }
        | Edit::Direction { .. }
        | Edit::Follow { .. }
        | Edit::Steps { .. } => Vec::new(),
    }
}
