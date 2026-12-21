//! What a reader would see wrong with a compiled diagram, found by measuring it: edges through nodes, crossings, a label that does
//! not fit, a picture too wide for the column, and outlines or text too faint in any of the site's themes.

use std::collections::BTreeMap;

use serde::Serialize;

use super::layout::{Layout, PlacedEdge, PlacedNode};
use super::{Direction, Spec};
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

/// Wider than this and the figure scrolls or shrinks in the post's column.
const COLUMN_WIDTH: u32 = 920;
const TALLEST: u32 = 900;
const MOST_CROSSINGS: usize = 4;
const TEXT_CONTRAST: f64 = 4.5;
const GRAPHIC_CONTRAST: f64 = 3.0;
const LABEL_CHAR_WIDTH: f64 = 6.6;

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
        for (index, node) in placed.nodes.iter().enumerate() {
            if index == edge.from || index == edge.to {
                continue;
            }
            let through = curve.iter().any(|&point| inside(node, point, 4.0));
            if through {
                warn(format!(
                    "the edge {} to {} passes through the node {}",
                    placed.nodes[edge.from].id, placed.nodes[edge.to].id, node.id
                ));
            }
            if let Some(label) = &edge.label
                && label_overlaps(edge, label, node)
            {
                warn(format!(
                    "the label \"{}\" on {} to {} overlaps the node {}",
                    label.trim(),
                    placed.nodes[edge.from].id,
                    placed.nodes[edge.to].id,
                    node.id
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
    if placed.direction == Direction::Right && placed.width > COLUMN_WIDTH {
        warn(format!(
            "the diagram is {} wide, more than the post's column; try direction \"down\"",
            placed.width
        ));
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
            .filter(|node| node.label.chars().count() as f64 * 7.3 + 16.0 > node.width)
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

fn label_overlaps(edge: &PlacedEdge, label: &str, node: &PlacedNode) -> bool {
    let half = label.trim().chars().count() as f64 * LABEL_CHAR_WIDTH / 2.0 + 2.0;
    let (x, y) = edge.label_at;
    x + half > node.x
        && x - half < node.x + node.width
        && y + 8.0 > node.y
        && y - 8.0 < node.y + node.height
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
