//! Semantic ids for a diagram's parts. A node is a group (or a lone shape) with one label; an edge is a line or open path whose
//! two ends sit at nodes; everything else keeps a human id and loses one a drawing tool generated.

use std::collections::{HashMap, HashSet};

use super::xml::{Element, Node};

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Node,
    Edge,
    Part,
}

/// What the plan decided for the element at one traversal index.
#[derive(Debug, Clone)]
pub(super) struct Naming {
    pub id: String,
    pub kind: Option<Kind>,
}

#[derive(Debug, Clone, Copy)]
struct BBox {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl BBox {
    fn contains(&self, (x, y): (f64, f64)) -> bool {
        (self.left..=self.right).contains(&x) && (self.top..=self.bottom).contains(&y)
    }

    fn area(&self) -> f64 {
        (self.right - self.left) * (self.bottom - self.top)
    }

    fn gap_to(&self, (x, y): (f64, f64)) -> f64 {
        let dx = (self.left - x).max(0.0).max(x - self.right);
        let dy = (self.top - y).max(0.0).max(y - self.bottom);
        dx.hypot(dy)
    }
}

struct Flat {
    tag: String,
    id: Option<String>,
    parent: Option<usize>,
    in_defs: bool,
    bbox: Option<BBox>,
    anchor: Option<(f64, f64)>,
    text: String,
    ends: Option<((f64, f64), (f64, f64))>,
    open_stroke: bool,
}

/// How far (in drawing units) an edge's end may be from a node and still be attached to it.
const ATTACH_GAP: f64 = 30.0;
const SLUG_MAX: usize = 24;

const GENERIC: [&str; 24] = [
    "path",
    "g",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "text",
    "tspan",
    "use",
    "image",
    "defs",
    "svg",
    "layer",
    "group",
    "vector",
    "rectangle",
    "shape",
    "frame",
    "clip",
    "mask",
    "filter",
    "paint",
];

/// Names for the elements of `root` that should have one, keyed by traversal index (pre-order, root is 0).
pub(super) fn plan(root: &Element) -> (HashMap<usize, Naming>, Vec<String>) {
    let mut flat = Vec::new();
    flatten(root, None, false, Some((0.0, 0.0)), &mut flat);
    let mut plan = Plan {
        flat: &flat,
        names: HashMap::new(),
        used: HashSet::new(),
        labels: Vec::new(),
        edge_count: 0,
        part_count: 0,
        kinds: HashMap::new(),
    };
    plan.used.extend(
        flat.iter()
            .filter_map(|item| item.id.clone())
            .filter(|id| !looks_generated(id)),
    );
    plan.nodes();
    plan.edges();
    plan.parts();
    plan.labels.sort_by_key(|(index, _)| *index);
    (
        plan.names,
        plan.labels.into_iter().map(|(_, label)| label).collect(),
    )
}

fn flatten(
    element: &Element,
    parent: Option<usize>,
    in_defs: bool,
    offset: Option<(f64, f64)>,
    out: &mut Vec<Flat>,
) {
    let own = match element.attribute("transform") {
        None => offset,
        Some(transform) => {
            translation(transform).and_then(|(dx, dy)| offset.map(|(x, y)| (x + dx, y + dy)))
        }
    };
    let index = out.len();
    let number = |name: &str| element.attribute(name).and_then(length);
    let shift = |(x, y): (f64, f64)| own.map(|(dx, dy)| (x + dx, y + dy));
    let bbox = match element.name.as_str() {
        "rect" => (|| {
            Some((
                number("x").unwrap_or(0.0),
                number("y").unwrap_or(0.0),
                number("width")?,
                number("height")?,
            ))
        })()
        .and_then(|(x, y, w, h)| Some((shift((x, y))?, w, h)))
        .map(|((left, top), w, h)| BBox {
            left,
            top,
            right: left + w,
            bottom: top + h,
        }),
        "circle" => (|| {
            Some((
                number("cx").unwrap_or(0.0),
                number("cy").unwrap_or(0.0),
                number("r")?,
            ))
        })()
        .and_then(|(x, y, r)| Some((shift((x, y))?, r)))
        .map(|((x, y), r)| BBox {
            left: x - r,
            top: y - r,
            right: x + r,
            bottom: y + r,
        }),
        "ellipse" => (|| {
            Some((
                number("cx").unwrap_or(0.0),
                number("cy").unwrap_or(0.0),
                number("rx")?,
                number("ry")?,
            ))
        })()
        .and_then(|(x, y, rx, ry)| Some((shift((x, y))?, rx, ry)))
        .map(|((x, y), rx, ry)| BBox {
            left: x - rx,
            top: y - ry,
            right: x + rx,
            bottom: y + ry,
        }),
        _ => None,
    };
    let anchor = (element.name == "text").then(|| {
        let first = element.child_elements().find(|child| child.name == "tspan");
        let read = |name: &str| {
            first_number(element.attribute(name))
                .or_else(|| first.and_then(|tspan| first_number(tspan.attribute(name))))
        };
        (read("x").unwrap_or(0.0), read("y").unwrap_or(0.0))
    });
    let ends = match element.name.as_str() {
        "line" => Some((
            (number("x1").unwrap_or(0.0), number("y1").unwrap_or(0.0)),
            (number("x2").unwrap_or(0.0), number("y2").unwrap_or(0.0)),
        )),
        "polyline" => element.attribute("points").and_then(|points| {
            let values = numbers(points);
            (values.len() >= 4 && values.len().is_multiple_of(2)).then(|| {
                (
                    (values[0], values[1]),
                    (values[values.len() - 2], values[values.len() - 1]),
                )
            })
        }),
        "path" => element.attribute("d").and_then(path_ends),
        _ => None,
    };
    let stroked = element
        .attribute("stroke")
        .is_some_and(|stroke| stroke != "none");
    let open_fill = element.attribute("fill").is_none_or(|fill| fill == "none");
    let marked =
        element.attribute("marker-end").is_some() || element.attribute("marker-start").is_some();
    out.push(Flat {
        tag: element.name.clone(),
        id: element.attribute("id").map(str::to_owned),
        parent,
        in_defs,
        bbox,
        anchor: anchor.and_then(shift),
        text: if element.name == "text" {
            element.text()
        } else {
            String::new()
        },
        ends: ends.and_then(|(a, b)| Some((shift(a)?, shift(b)?))),
        open_stroke: matches!(element.name.as_str(), "line" | "polyline")
            || (stroked && (open_fill || marked)),
    });
    let inside_defs = in_defs || element.name == "defs";
    for child in element.child_elements() {
        flatten(child, Some(index), inside_defs, own, out);
    }
}

struct Plan<'a> {
    flat: &'a [Flat],
    names: HashMap<usize, Naming>,
    used: HashSet<String>,
    labels: Vec<(usize, String)>,
    edge_count: usize,
    part_count: usize,
    kinds: HashMap<&'static str, usize>,
}

impl Plan<'_> {
    fn descendants(&self, of: usize) -> Vec<usize> {
        (of + 1..self.flat.len())
            .filter(|&candidate| self.is_under(candidate, of))
            .collect()
    }

    fn is_under(&self, mut candidate: usize, ancestor: usize) -> bool {
        while let Some(parent) = self.flat[candidate].parent {
            if parent == ancestor {
                return true;
            }
            candidate = parent;
        }
        false
    }

    /// A line inside a group the owner (or an earlier clean) already named as an edge is that edge's drawing, not a second edge.
    fn inside_edge_group(&self, index: usize) -> bool {
        let mut at = index;
        while let Some(parent) = self.flat[at].parent {
            if self
                .human_id(parent)
                .is_some_and(|id| id.starts_with("edge-"))
            {
                return true;
            }
            at = parent;
        }
        false
    }

    fn inside_node(&self, index: usize) -> bool {
        let mut at = index;
        while let Some(parent) = self.flat[at].parent {
            if self
                .names
                .get(&parent)
                .is_some_and(|naming| naming.kind == Some(Kind::Node))
            {
                return true;
            }
            at = parent;
        }
        false
    }

    /// The id for element `index`: `wanted`, or the first free `wanted-N`; the id it already has counts as free.
    fn claim(&mut self, index: usize, wanted: &str) -> String {
        let own = self.flat[index].id.as_deref();
        let mut candidate = wanted.to_owned();
        let mut suffix = 2;
        while own != Some(candidate.as_str()) && self.used.contains(&candidate) {
            candidate = format!("{wanted}-{suffix}");
            suffix += 1;
        }
        self.used.insert(candidate.clone());
        candidate
    }

    fn name_node(&mut self, index: usize, label: &str) {
        self.labels.push((index, label.to_owned()));
        if let Some(own) = self.human_id(index) {
            self.names.insert(
                index,
                Naming {
                    id: own,
                    kind: Some(Kind::Node),
                },
            );
            return;
        }
        let slug = slug(label);
        let wanted = if slug.is_empty() {
            "node".to_owned()
        } else {
            format!("node-{slug}")
        };
        let id = self.claim(index, &wanted);
        self.names.insert(
            index,
            Naming {
                id,
                kind: Some(Kind::Node),
            },
        );
    }

    /// An id the owner chose stays: a post's CSS or script may name it.
    fn human_id(&self, index: usize) -> Option<String> {
        self.flat[index]
            .id
            .clone()
            .filter(|id| !looks_generated(id))
    }

    /// Groups first: a `g` holding one label and at least one closed shape is a node, the innermost such group.
    fn nodes(&mut self) {
        for index in (0..self.flat.len()).rev() {
            if self.flat[index].tag != "g" || self.flat[index].in_defs {
                continue;
            }
            let below = self.descendants(index);
            let texts: Vec<usize> = below
                .iter()
                .copied()
                .filter(|&i| self.flat[i].tag == "text")
                .collect();
            let has_shape = below.iter().any(|&i| {
                matches!(
                    self.flat[i].tag.as_str(),
                    "rect" | "circle" | "ellipse" | "polygon"
                )
            });
            let has_line = below
                .iter()
                .any(|&i| matches!(self.flat[i].tag.as_str(), "line" | "polyline"));
            let inner_group = below
                .iter()
                .any(|&i| self.flat[i].tag == "g" && self.names.contains_key(&i));
            if texts.len() == 1 && has_shape && !has_line && !inner_group {
                let label = self.flat[texts[0]].text.clone();
                self.name_node(index, &label);
            }
        }
        let loose_texts: Vec<usize> = (0..self.flat.len())
            .filter(|&i| {
                self.flat[i].tag == "text" && !self.flat[i].in_defs && !self.inside_node(i)
            })
            .collect();
        for text in loose_texts {
            let Some(anchor) = self.flat[text].anchor else {
                continue;
            };
            let label = self.flat[text].text.clone();
            let holder = (0..self.flat.len())
                .filter(|&i| {
                    !self.flat[i].in_defs && !self.inside_node(i) && !self.names.contains_key(&i)
                })
                .filter_map(|i| {
                    self.flat[i]
                        .bbox
                        .filter(|bbox| bbox.contains(anchor))
                        .map(|bbox| (i, bbox.area()))
                })
                .min_by(|a, b| a.1.total_cmp(&b.1));
            if let Some((shape, _)) = holder {
                self.name_node(shape, &label);
            }
        }
    }

    fn edges(&mut self) {
        let nodes: Vec<(usize, BBox)> = self
            .names
            .iter()
            .filter(|(_, naming)| naming.kind == Some(Kind::Node))
            .filter_map(|(&index, _)| self.node_box(index).map(|bbox| (index, bbox)))
            .collect();
        for index in 0..self.flat.len() {
            let item = &self.flat[index];
            if item.in_defs
                || !item.open_stroke
                || self.inside_node(index)
                || self.inside_edge_group(index)
            {
                continue;
            }
            let Some((start, end)) = item.ends else {
                continue;
            };
            let near = |point: (f64, f64)| {
                nodes
                    .iter()
                    .map(|(node, bbox)| (*node, bbox.gap_to(point)))
                    .filter(|(_, gap)| *gap <= ATTACH_GAP)
                    .min_by(|a, b| a.1.total_cmp(&b.1))
                    .map(|(node, _)| node)
            };
            if let Some(own) = self.human_id(index) {
                self.names.insert(
                    index,
                    Naming {
                        id: own,
                        kind: Some(Kind::Edge),
                    },
                );
                continue;
            }
            let wanted = match (near(start), near(end)) {
                (Some(from), Some(to)) if from != to => {
                    format!("edge-{}-{}", self.short(from), self.short(to))
                }
                _ => {
                    self.edge_count += 1;
                    format!("edge-{}", self.edge_count)
                }
            };
            let id = self.claim(index, &wanted);
            self.names.insert(
                index,
                Naming {
                    id,
                    kind: Some(Kind::Edge),
                },
            );
        }
    }

    /// The box of a node: its own shape, or the union of the shapes in its group.
    fn node_box(&self, index: usize) -> Option<BBox> {
        let mut found = self.flat[index].bbox.into_iter().collect::<Vec<_>>();
        found.extend(
            self.descendants(index)
                .into_iter()
                .filter_map(|i| self.flat[i].bbox),
        );
        found.into_iter().reduce(|a, b| BBox {
            left: a.left.min(b.left),
            top: a.top.min(b.top),
            right: a.right.max(b.right),
            bottom: a.bottom.max(b.bottom),
        })
    }

    fn short(&self, node: usize) -> String {
        let id = &self.names[&node].id;
        id.strip_prefix("node-").unwrap_or(id).to_owned()
    }

    /// Ids a drawing tool generated become `part-N` (or the kind of definition), human ids stay.
    fn parts(&mut self) {
        for index in 0..self.flat.len() {
            if self.names.contains_key(&index) || index == 0 {
                continue;
            }
            if !self.flat[index].id.as_deref().is_some_and(looks_generated) {
                continue;
            }
            let wanted = match definition_prefix(&self.flat[index].tag) {
                Some(prefix) => {
                    let count = self.kinds.entry(prefix).or_insert(0);
                    *count += 1;
                    format!("{prefix}-{count}")
                }
                None => {
                    self.part_count += 1;
                    format!("part-{}", self.part_count)
                }
            };
            let id = self.claim(index, &wanted);
            self.names.insert(index, Naming { id, kind: None });
        }
    }
}

pub(super) fn definition_prefix(tag: &str) -> Option<&'static str> {
    Some(match tag {
        "linearGradient" | "radialGradient" => "gradient",
        "clipPath" => "clip",
        "mask" => "mask",
        "filter" => "filter",
        "marker" => "marker",
        "pattern" => "pattern",
        "symbol" => "symbol",
        _ => return None,
    })
}

/// An id a drawing tool made: a generic word and a number (`Rectangle_12`, `path4821`, `clip0_1_2`, `paint0_linear_1_2`).
pub(super) fn looks_generated(id: &str) -> bool {
    let lower = id.to_ascii_lowercase();
    let word: String = lower
        .chars()
        .take_while(char::is_ascii_alphabetic)
        .collect();
    let rest = &lower[word.len()..];
    if matches!(word.as_str(), "clip" | "paint" | "mask" | "filter")
        && rest.starts_with(|c: char| c.is_ascii_digit())
    {
        return true;
    }
    (word.is_empty() || GENERIC.contains(&word.as_str()))
        && rest
            .chars()
            .all(|c| c.is_ascii_digit() || c == '_' || c == '-')
}

pub(super) fn slug(text: &str) -> String {
    let mut out = String::new();
    for ch in text.to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
        } else if !out.ends_with('-') {
            out.push('-');
        }
    }
    let trimmed: String = out.trim_matches('-').chars().take(SLUG_MAX).collect();
    trimmed.trim_end_matches('-').to_owned()
}

/// A length in drawing units: a plain number or one in `px`. Percentages and other units are not geometry this can place.
fn length(value: &str) -> Option<f64> {
    value.trim().trim_end_matches("px").trim().parse().ok()
}

fn first_number(value: Option<&str>) -> Option<f64> {
    numbers(value?).first().copied()
}

/// Every number in `text`, in order, however they are separated (`1,2 3-4` is 1, 2, 3, -4).
pub(super) fn numbers(text: &str) -> Vec<f64> {
    let bytes = text.as_bytes();
    let mut out = Vec::new();
    let mut at = 0;
    while at < bytes.len() {
        let start = at;
        if matches!(bytes[at], b'+' | b'-') {
            at += 1;
        }
        let digits_from = at;
        let mut seen_dot = false;
        while at < bytes.len() && (bytes[at].is_ascii_digit() || (bytes[at] == b'.' && !seen_dot)) {
            seen_dot |= bytes[at] == b'.';
            at += 1;
        }
        if at == digits_from || (at == digits_from + 1 && seen_dot) {
            at = start + 1;
            continue;
        }
        if at < bytes.len() && matches!(bytes[at], b'e' | b'E') {
            let mut exponent = at + 1;
            if exponent < bytes.len() && matches!(bytes[exponent], b'+' | b'-') {
                exponent += 1;
            }
            let digits = exponent;
            while exponent < bytes.len() && bytes[exponent].is_ascii_digit() {
                exponent += 1;
            }
            if exponent > digits {
                at = exponent;
            }
        }
        if let Ok(value) = text[start..at].parse() {
            out.push(value);
        }
    }
    out
}

/// A translation, from `translate(x y)` or `matrix(1 0 0 1 x y)`; any other transform is `None`.
fn translation(transform: &str) -> Option<(f64, f64)> {
    let transform = transform.trim();
    let inside = |name: &str| {
        transform
            .strip_prefix(name)?
            .trim_start()
            .strip_prefix('(')?
            .strip_suffix(')')
    };
    if let Some(args) = inside("translate") {
        let values = numbers(args);
        return match values.as_slice() {
            [x] => Some((*x, 0.0)),
            [x, y] => Some((*x, *y)),
            _ => None,
        };
    }
    let values = numbers(inside("matrix")?);
    match values.as_slice() {
        [a, b, c, d, e, f]
            if (*a - 1.0).abs() < 1e-9
                && (*d - 1.0).abs() < 1e-9
                && b.abs() < 1e-9
                && c.abs() < 1e-9 =>
        {
            Some((*e, *f))
        }
        _ => None,
    }
}

/// Where an SVG path starts and where it ends. Arcs, curves and relative commands are followed to their end points.
fn path_ends(d: &str) -> Option<((f64, f64), (f64, f64))> {
    let mut current = (0.0, 0.0);
    let mut start_of_subpath = (0.0, 0.0);
    let mut first = None;
    let mut chars = d.char_indices().peekable();
    while let Some((at, ch)) = chars.next() {
        if !ch.is_ascii_alphabetic() || ch == 'e' || ch == 'E' {
            continue;
        }
        let mut end = d.len();
        while let Some(&(next_at, next)) = chars.peek() {
            if next.is_ascii_alphabetic() && next != 'e' && next != 'E' {
                end = next_at;
                break;
            }
            chars.next();
        }
        let values = numbers(&d[at + 1..end]);
        let relative = ch.is_ascii_lowercase();
        let (step, tail) = match ch.to_ascii_uppercase() {
            'M' | 'L' | 'T' => (2, 2),
            'H' | 'V' => (1, 1),
            'C' => (6, 2),
            'S' | 'Q' => (4, 2),
            'A' => (7, 2),
            'Z' => {
                current = start_of_subpath;
                continue;
            }
            _ => return None,
        };
        for group in values.chunks_exact(step) {
            let target = &group[group.len() - tail..];
            let base = if relative { current } else { (0.0, 0.0) };
            current = match ch.to_ascii_uppercase() {
                'H' => (
                    if relative {
                        current.0 + target[0]
                    } else {
                        target[0]
                    },
                    current.1,
                ),
                'V' => (
                    current.0,
                    if relative {
                        current.1 + target[0]
                    } else {
                        target[0]
                    },
                ),
                _ => (base.0 + target[0], base.1 + target[1]),
            };
            if ch.eq_ignore_ascii_case(&'M') {
                start_of_subpath = current;
            }
            first.get_or_insert(current);
        }
    }
    first.map(|start| (start, current))
}

/// Every element of `root` in pre-order, for applying a plan keyed by traversal index.
pub(super) fn walk_mut(
    element: &mut Element,
    index: &mut usize,
    visit: &mut impl FnMut(usize, &mut Element),
) {
    visit(*index, element);
    *index += 1;
    for node in &mut element.children {
        if let Node::Element(child) = node {
            walk_mut(child, index, visit);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::svg::xml::parse;

    fn named(svg: &str) -> Vec<(String, Option<Kind>)> {
        let root = parse(svg).expect("parsed");
        let (plan, _) = plan(&root);
        let mut keys: Vec<_> = plan.into_iter().collect();
        keys.sort_by_key(|(index, _)| *index);
        keys.into_iter()
            .map(|(_, naming)| (naming.id, naming.kind))
            .collect()
    }

    #[test]
    fn reads_numbers_however_they_are_separated() {
        assert_eq!(
            numbers("1,2 3-4 .5-.5 1e-2"),
            vec![1.0, 2.0, 3.0, -4.0, 0.5, -0.5, 0.01]
        );
    }

    #[test]
    fn finds_the_ends_of_absolute_and_relative_paths() {
        assert_eq!(
            path_ends("M10 10 L 50 10"),
            Some(((10.0, 10.0), (50.0, 10.0)))
        );
        assert_eq!(
            path_ends("m10 10 h40 v20 z"),
            Some(((10.0, 10.0), (10.0, 10.0)))
        );
        assert_eq!(
            path_ends("M0 0 C 10 0 20 10 30 40"),
            Some(((0.0, 0.0), (30.0, 40.0)))
        );
    }

    #[test]
    fn a_labelled_group_is_a_node_and_a_line_between_two_nodes_is_an_edge_named_for_both() {
        let ids = named(
            r##"<svg viewBox="0 0 300 100"><g id="Group_1"><rect x="10" y="10" width="80" height="40"/><text x="50" y="35">API</text></g><g><rect x="200" y="10" width="80" height="40"/><text x="240" y="35">Database</text></g><line x1="90" y1="30" x2="200" y2="30" stroke="#000"/></svg>"##,
        );
        let ids: Vec<&str> = ids.iter().map(|(id, _)| id.as_str()).collect();
        assert_eq!(ids, ["node-api", "node-database", "edge-api-database"]);
    }

    #[test]
    fn a_rectangle_around_a_loose_label_is_the_node_even_under_a_translated_group() {
        let ids = named(
            r##"<svg><g transform="translate(100 50)"><rect x="0" y="0" width="60" height="30"/><text x="30" y="20">Queue</text></g></svg>"##,
        );
        assert_eq!(
            ids.iter().map(|(id, _)| id.as_str()).collect::<Vec<_>>(),
            ["node-queue"]
        );
    }

    #[test]
    fn generated_ids_are_recognised_and_human_ones_are_not() {
        for generated in [
            "Rectangle_12",
            "path4821",
            "clip0_1_2",
            "paint0_linear_1_2",
            "g12",
            "12",
        ] {
            assert!(looks_generated(generated), "{generated}");
        }
        for human in ["node-api", "legend", "producer", "rectangle-big"] {
            assert!(!looks_generated(human), "{human}");
        }
    }
}
