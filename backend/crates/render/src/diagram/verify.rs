//! What a reader would see wrong with a compiled diagram, found by measuring it: edges through nodes, crossings, a label that does
//! not fit, a picture too wide for the column, and outlines or text too faint in any of the site's themes.

use std::collections::BTreeMap;

use serde::Serialize;

use super::groups::Rect;
use super::layout::{Layout, PlacedEdge, PlacedNode, label_size};
use super::steps::PLAYED_TEXT_CHARS;
use super::{COLUMN_WIDTH, FOLLOWING_HEIGHT, Spec};
use crate::access::contrast_ratio;
use crate::access::themes::THEMES;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Problem {
    pub severity: Severity,
    pub message: String,
}

impl Problem {
    /// Whether it is about the colours of a theme, which are the site's own: no other drawing would put it right.
    pub fn is_the_themes(&self) -> bool {
        self.message.contains(" in the \"") || self.message.contains(" in the themes ")
    }
}

const TALLEST: u32 = 900;
const MOST_CROSSINGS: usize = 4;
const TEXT_CONTRAST: f64 = 4.5;
const GRAPHIC_CONTRAST: f64 = 3.0;

pub(super) fn verify(spec: &Spec, placed: &Layout) -> Vec<Problem> {
    let mut problems = Vec::new();
    let mut warn = |message: String| {
        problems.push(Problem {
            severity: Severity::Warning,
            message,
        })
    };
    let curves: Vec<Vec<(f64, f64)>> = placed.edges.iter().map(|edge| edge.curve.clone()).collect();
    for (edge, curve) in placed.edges.iter().zip(&curves) {
        let (from, to) = (&placed.nodes[edge.from].id, &placed.nodes[edge.to].id);
        let words = edge.label.join(" ");
        for (index, node) in placed.nodes.iter().enumerate() {
            let own_end = index == edge.from || index == edge.to;
            if !own_end && curve.iter().any(|&point| inside(node, point, 4.0)) {
                warn(format!(
                    "the edge {from} to {to} passes through the node {}",
                    node.id
                ));
            }
            if !edge.label.is_empty() && label_box(edge).overlaps(&node.area()) {
                warn(format!(
                    "the label \"{words}\" on {from} to {to} overlaps the node {}",
                    node.id
                ));
            }
        }
    }
    let labelled: Vec<&PlacedEdge> = placed
        .edges
        .iter()
        .filter(|edge| !edge.label.is_empty())
        .collect();
    for (at, edge) in labelled.iter().enumerate() {
        for other in &labelled[at + 1..] {
            if label_box(edge).overlaps(&label_box(other)) {
                warn(format!(
                    "the labels \"{}\" and \"{}\" overlap",
                    edge.label.join(" "),
                    other.label.join(" ")
                ));
            }
        }
    }
    for (at, group) in placed.groups.iter().enumerate() {
        let name = &group.name;
        if group.name_is_crossed {
            warn(format!(
                "an arrow runs through the name of the box \"{name}\""
            ));
        }
        for (index, node) in placed.nodes.iter().enumerate() {
            if !group.members.contains(&index) && group.area.overlaps(&node.area()) {
                warn(format!("the box \"{name}\" also covers {}", node.id));
            }
        }
        for other in &placed.groups[at + 1..] {
            if group.area.overlaps(&other.area) {
                warn(format!(
                    "the boxes \"{name}\" and \"{}\" overlap",
                    other.name
                ));
            }
        }
        for edge in placed.edges.iter().filter(|edge| !edge.label.is_empty()) {
            if label_box(edge).overlaps(&group.name_area()) {
                let words = edge.label.join(" ");
                warn(format!(
                    "the label \"{words}\" covers the name of the box \"{name}\""
                ));
            }
        }
        for (edge, curve) in placed.edges.iter().zip(&curves) {
            let apart = !group.members.contains(&edge.from) && !group.members.contains(&edge.to);
            if apart && curve.iter().any(|&point| group.area.contains(point)) {
                warn(format!(
                    "the edge {} to {} passes through the box \"{name}\"",
                    placed.nodes[edge.from].id, placed.nodes[edge.to].id
                ));
            }
        }
    }
    let crossings = count_crossings(&placed.edges, &curves);
    if crossings > MOST_CROSSINGS {
        warn(format!(
            "{crossings} edges cross each other; fewer, or a different direction, would read better"
        ));
    }
    if placed.width > COLUMN_WIDTH {
        warn(format!(
            "the diagram is {} wide, more than the post's column; put fewer nodes side by side",
            placed.width
        ));
    }
    if spec.follow && placed.height > FOLLOWING_HEIGHT {
        warn(format!(
            "the diagram is {} tall, and one that follows the text stays on screen while it is read; put more boxes side by side, or let readers play it",
            placed.height
        ));
    }
    if !spec.follow {
        for (at, step) in spec.steps.iter().enumerate() {
            if step.text.chars().count() > PLAYED_TEXT_CHARS {
                warn(format!(
                    "step {} has more than {PLAYED_TEXT_CHARS} characters, which is long to read while it plays; shorten it, or let the drawing follow the text",
                    at + 1
                ));
            }
        }
    }
    if placed.height > TALLEST {
        warn(format!(
            "the diagram is {} tall; split it into two",
            placed.height
        ));
    }
    problems.extend(
        placed
            .nodes
            .iter()
            .filter(|node| {
                let longest = node.label.iter().map(|line| line.chars().count()).max();
                longest.unwrap_or(0) as f64 * 7.3 + 16.0 > node.width
            })
            .map(|node| Problem {
                severity: Severity::Error,
                message: format!("the label of {} does not fit its box", node.id),
            }),
    );
    problems.extend(theme_problems(spec));
    problems
}

fn inside(node: &PlacedNode, (x, y): (f64, f64), margin: f64) -> bool {
    x > node.x - margin
        && x < node.x + node.width + margin
        && y > node.y - margin
        && y < node.y + node.height + margin
}

pub(super) fn label_box(edge: &PlacedEdge) -> Rect {
    let (width, height) = label_size(&edge.label);
    let (x, y) = edge.label_at;
    Rect {
        left: x - width / 2.0,
        top: y - height / 2.0,
        right: x + width / 2.0,
        bottom: y + height / 2.0,
    }
}

fn count_crossings(edges: &[PlacedEdge], curves: &[Vec<(f64, f64)>]) -> usize {
    let mut total = 0;
    for a in 0..edges.len() {
        for b in a + 1..edges.len() {
            let shared = edges[a].from == edges[b].from
                || edges[a].to == edges[b].to
                || edges[a].from == edges[b].to
                || edges[a].to == edges[b].from;
            if !shared && crosses(&curves[a], &curves[b]) {
                total += 1;
            }
        }
    }
    total
}

fn crosses(a: &[(f64, f64)], b: &[(f64, f64)]) -> bool {
    let orient = |p: (f64, f64), q: (f64, f64), r: (f64, f64)| {
        (q.0 - p.0) * (r.1 - p.1) - (q.1 - p.1) * (r.0 - p.0)
    };
    a.windows(2).any(|s| {
        b.windows(2).any(|t| {
            let (d1, d2) = (orient(s[0], s[1], t[0]), orient(s[0], s[1], t[1]));
            let (d3, d4) = (orient(t[0], t[1], s[0]), orient(t[0], t[1], s[1]));
            d1 * d2 < 0.0 && d3 * d4 < 0.0
        })
    })
}

/// Outlines and text against each theme's page: the tokens the diagram uses, in every theme the site ships.
fn theme_problems(spec: &Spec) -> Vec<Problem> {
    let mut graphics: Vec<&str> = spec.nodes.iter().map(|node| node.tone.token()).collect();
    graphics.sort_unstable();
    graphics.dedup();
    let mut faint: BTreeMap<String, Vec<&str>> = BTreeMap::new();
    let mut text_themes: Vec<&str> = Vec::new();
    let value = |theme: &crate::access::themes::Theme, name: &str| {
        theme
            .tokens
            .iter()
            .find(|(token, _)| *token == name)
            .map(|(_, rgb)| *rgb)
    };
    for theme in &THEMES {
        for token in &graphics {
            if value(theme, token)
                .is_some_and(|rgb| contrast_ratio(rgb, theme.bg) < GRAPHIC_CONTRAST)
            {
                faint
                    .entry((*token).to_owned())
                    .or_default()
                    .push(theme.name);
            }
        }
        let reads = ["fg"].iter().all(|name| {
            value(theme, name).is_some_and(|rgb| contrast_ratio(rgb, theme.panel) >= TEXT_CONTRAST)
        });
        let labels_read =
            value(theme, "mut").is_none_or(|rgb| contrast_ratio(rgb, theme.bg) >= TEXT_CONTRAST);
        if !reads || !labels_read {
            text_themes.push(theme.name);
        }
    }
    let mut problems = Vec::new();
    for (token, themes) in faint {
        problems.push(Problem {
            severity: Severity::Warning,
            message: format!(
                "the {token} outline is under {GRAPHIC_CONTRAST}:1 on the page in {}",
                list(&themes)
            ),
        });
    }
    if !text_themes.is_empty() {
        problems.push(Problem {
            severity: Severity::Warning,
            message: format!(
                "the label text is under {TEXT_CONTRAST}:1 in {}",
                list(&text_themes)
            ),
        });
    }
    problems
}

fn list(names: &[&str]) -> String {
    match names {
        [] => String::new(),
        [one] => format!("the \"{one}\" theme"),
        names if names.len() <= 3 => format!("the themes \"{}\"", names.join("\", \"")),
        names => format!(
            "the themes \"{}\", \"{}\" and {} more",
            names[0],
            names[1],
            names.len() - 2
        ),
    }
}
