//! Layered layout: edges that close a cycle are taken out and drawn as returns under the diagram, nodes get layers by longest path, long edges get a stand-in vertex in every layer they cross
//! (so other nodes make room for them), each layer is ordered to cut crossings, and nodes are placed to line up with their neighbours.

use std::collections::HashMap;

use super::groups::{self, NamePlace, PlacedGroup, Rect};
use super::{CHAR_WIDTH, Direction, Spec, Tone};

/// An edge label is 11px mono: this wide a character, this far apart its lines, wrapped past this many characters.
const LABEL_CHAR_WIDTH: f64 = 6.6;
pub(super) const LABEL_LINE: f64 = 14.0;
const LABEL_WRAP: usize = 16;
/// Clear space between a label and the nodes on either side of its gap.
const LABEL_CLEARANCE: f64 = 20.0;
/// How far a node's loop onto itself reaches from its side: the curve gets three quarters of the way to its control points.
const LOOP_REACH: f64 = 32.0;
const MAX_NODE_WIDTH: f64 = 260.0;
/// Top to bottom a layer is only a node high, so less room between layers keeps a long chain short.
const LAYER_GAP_DOWN: f64 = 40.0;
const BYPASS_GAP: f64 = 18.0;
const SWEEPS: usize = 8;
const PLACEMENT_ROUNDS: usize = 6;

/// How much room a drawing gives its parts.
pub(super) struct Metrics {
    node_height: f64,
    /// Left and right of a label together.
    node_padding: f64,
    min_node_width: f64,
    pub(super) layer_gap: f64,
    pub(super) node_gap: f64,
    margin: f64,
    /// Between the members of a group and its box, and on the side where its name is.
    pub(super) group_padding: f64,
    pub(super) group_name_room: f64,
    /// Whether boxes round boxes follow each other rather than stand side by side where they can.
    stacked: bool,
    /// Whether an arrow between layers has room for its words. One that goes round the outside always has.
    labels_between: bool,
    /// How many labels have room one above another between two layers.
    label_rows: u8,
    /// Whether the boxes of a layer stand so far apart, top to bottom, that the words of two arrows that answer each other fit side by
    /// side between them. Without it they go one above another.
    answers_beside: bool,
}

pub(super) const ROOMY: Metrics = Metrics {
    node_height: 40.0,
    node_padding: 32.0,
    min_node_width: 96.0,
    layer_gap: 64.0,
    node_gap: 28.0,
    margin: 16.0,
    group_padding: 20.0,
    group_name_room: 36.0,
    stacked: false,
    labels_between: true,
    label_rows: 1,
    answers_beside: true,
};

/// For a drawing that would be too wide with that much room.
pub(super) const CLOSE: Metrics = Metrics {
    labels_between: true,
    ..COMPACT
};

/// For a phone where the drawing stays on screen while its text is read: low, so it leaves the text room.
pub(super) const COMPACT: Metrics = Metrics {
    node_height: 38.0,
    node_padding: 22.0,
    min_node_width: 60.0,
    layer_gap: 34.0,
    node_gap: 18.0,
    margin: 3.0,
    group_padding: 10.0,
    group_name_room: 26.0,
    stacked: false,
    labels_between: false,
    label_rows: 1,
    answers_beside: false,
};

/// For a phone when boxes round boxes make a drawing too wide even close together.
pub(super) const STACKED: Metrics = Metrics {
    stacked: true,
    ..CLOSE
};

#[derive(Clone)]
pub(super) struct PlacedNode {
    pub id: String,
    pub label: String,
    pub tone: Tone,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl PlacedNode {
    pub(super) fn area(&self) -> Rect {
        Rect {
            left: self.x,
            top: self.y,
            right: self.x + self.width,
            bottom: self.y + self.height,
        }
    }
}

#[derive(Clone)]
pub(super) struct PlacedEdge {
    pub id: String,
    pub from: usize,
    pub to: usize,
    /// The label's lines; empty when the edge has none.
    pub label: Vec<String>,
    pub dashed: bool,
    pub path: String,
    /// Points along the drawn line, for the checks.
    pub curve: Vec<(f64, f64)>,
    pub label_at: (f64, f64),
}

#[derive(Clone)]
pub(super) struct Layout {
    pub width: u32,
    pub height: u32,
    pub nodes: Vec<PlacedNode>,
    pub edges: Vec<PlacedEdge>,
    pub groups: Vec<PlacedGroup>,
}

impl Layout {
    /// Whether no words on an arrow are over a box or over those on another.
    fn words_are_apart(&self) -> bool {
        let at: Vec<(f64, f64)> = self.edges.iter().map(|edge| edge.label_at).collect();
        let sizes: Vec<(f64, f64)> = self
            .edges
            .iter()
            .map(|edge| label_size(&edge.label))
            .collect();
        !groups::labels_collide(&at, &sizes, &self.nodes)
    }
}

/// A real node or a stand-in for a long edge passing through a layer.
pub(super) struct Vertex {
    pub(super) layer: usize,
    /// Size along the layers' axis and across it.
    pub(super) along: f64,
    pub(super) across: f64,
    pub(super) real: Option<usize>,
}

/// A label broken between words so that no line is much wider than a node; a single longer word keeps its line.
pub(super) fn wrap(label: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for word in label.split_whitespace() {
        match lines.last_mut() {
            Some(line) if line.chars().count() + 1 + word.chars().count() <= LABEL_WRAP => {
                line.push(' ');
                line.push_str(word);
            }
            _ => lines.push(word.to_owned()),
        }
    }
    lines
}

/// The width and height an edge's label takes.
pub(super) fn label_size(lines: &[String]) -> (f64, f64) {
    let widest = lines
        .iter()
        .map(|line| line.chars().count())
        .max()
        .unwrap_or(0);
    (
        widest as f64 * LABEL_CHAR_WIDTH,
        lines.len() as f64 * LABEL_LINE,
    )
}

impl Metrics {
    pub(super) fn node_width(&self, label: &str) -> f64 {
        let wanted = label.trim().chars().count() as f64 * CHAR_WIDTH + self.node_padding;
        (wanted.clamp(self.min_node_width, MAX_NODE_WIDTH) / 2.0).ceil() * 2.0
    }
}

/// The most labels that get room one above another. A picture with words over words after that has too many arrows between two layers.
const MOST_LABEL_ROWS: u8 = 6;

/// Lays `spec` out, with more room for the words on its arrows as long as some are over others.
pub(super) fn layout(spec: &Spec, metrics: &Metrics) -> Layout {
    let first = arranged(spec, metrics);
    if first.words_are_apart() {
        return first;
    }
    (metrics.label_rows + 1..=MOST_LABEL_ROWS)
        .map(|label_rows| {
            arranged(
                spec,
                &Metrics {
                    label_rows,
                    ..*metrics
                },
            )
        })
        .find(Layout::words_are_apart)
        .unwrap_or(first)
}

fn arranged(spec: &Spec, metrics: &Metrics) -> Layout {
    // A return edge goes round the outside only if both its nodes are outermost in their layers; otherwise the nodes between would be in
    // its way, so it is laid out reversed instead, which makes the other nodes leave it room. Each pass only adds edges to that set.
    let mut places = vec![NamePlace::default(); spec.groups.len()];
    if !spec.groups.is_empty() {
        // Round the outside would be across the groups, so every edge stays in the layers.
        let within = vec![true; spec.edges.len()];
        let crossed = |layout: &Layout| -> usize {
            let crossed = layout.groups.iter().filter(|group| group.name_is_crossed);
            crossed.count()
        };
        let (mut best, _) = layout_with(spec, metrics, &within, &places);
        while crossed(&best) > 0 {
            let next: Vec<NamePlace> = places
                .iter()
                .zip(&best.groups)
                .map(|(place, group)| {
                    if group.name_is_crossed {
                        place.next()
                    } else {
                        *place
                    }
                })
                .collect();
            if next == places {
                break;
            }
            places = next;
            let (other, _) = layout_with(spec, metrics, &within, &places);
            best = other;
        }
        return best;
    }
    let mut reversed = vec![false; spec.edges.len()];
    loop {
        let (layout, blocked) = layout_with(spec, metrics, &reversed, &places);
        if blocked.is_empty() {
            return layout;
        }
        for edge in blocked {
            reversed[edge] = true;
        }
    }
}

/// The layout with the edges in `reversed` kept in the layers, and the cycle-closing edges not in it left for the outside; the second
/// value lists those outside edges that do not start and end at an outermost node. `name_places` is where each group has
/// its name.
fn layout_with(
    spec: &Spec,
    metrics: &Metrics,
    reversed: &[bool],
    name_places: &[NamePlace],
) -> (Layout, Vec<usize>) {
    let count = spec.nodes.len();
    let index: HashMap<&str, usize> = spec
        .nodes
        .iter()
        .enumerate()
        .map(|(i, node)| (node.id.as_str(), i))
        .collect();
    let edges: Vec<(usize, usize)> = spec
        .edges
        .iter()
        .map(|edge| (index[edge.from.as_str()], index[edge.to.as_str()]))
        .collect();
    let group_of_node = groups::of_nodes(spec);
    let grouped = (!spec.groups.is_empty())
        .then(|| groups::layers(spec.groups.len(), &group_of_node, &edges, metrics.stacked));
    let back = grouped
        .as_ref()
        .map_or_else(|| back_edges(count, &edges), |grouped| grouped.back.clone());
    let outside: Vec<bool> = back
        .iter()
        .zip(reversed)
        .map(|(&closes, &kept)| closes && !kept)
        .collect();
    let labels: Vec<Vec<String>> = spec
        .edges
        .iter()
        .enumerate()
        .map(|(e, edge)| {
            let has_room = metrics.labels_between || outside[e] || edges[e].0 == edges[e].1;
            let words = edge.label.as_deref().filter(|_| has_room);
            words.map_or_else(Vec::new, wrap)
        })
        .collect();
    let in_layers = |e: usize| {
        if back[e] {
            (edges[e].1, edges[e].0)
        } else {
            edges[e]
        }
    };
    let forward: Vec<(usize, usize)> = (0..edges.len())
        .filter(|&e| !outside[e] && edges[e].0 != edges[e].1)
        .map(in_layers)
        .collect();
    let layers = grouped.as_ref().map_or_else(
        || assign_layers(count, &forward),
        |grouped| grouped.of_node.clone(),
    );
    let spans = grouped.map(|grouped| grouped.spans).unwrap_or_default();

    let down = spec.direction == Direction::Down;
    let node_gap = if down {
        metrics.node_gap
    } else {
        metrics.node_gap + f64::from(metrics.label_rows - 1) * LABEL_LINE
    };
    let mut vertices: Vec<Vertex> = (0..count)
        .map(|i| {
            let width = metrics.node_width(&spec.nodes[i].label);
            // Room for a loop onto itself, on both sides so that the node stays in the middle of its own space.
            let around = (0..edges.len())
                .filter(|&e| edges[e] == (i, i))
                .map(|e| {
                    let (label_width, label_height) = label_size(&labels[e]);
                    let label = if down { label_width } else { label_height };
                    2.0 * (LOOP_REACH + label)
                })
                .fold(0.0, f64::max);
            let answered = if down && !metrics.answers_beside {
                0.0
            } else {
                answered_words(&edges, &outside, &labels, i, down)
            };
            let (along, across) = if down {
                (metrics.node_height, (width + around).max(answered))
            } else {
                (width, (metrics.node_height + around).max(answered))
            };
            Vertex {
                layer: layers[i],
                along,
                across,
                real: Some(i),
            }
        })
        .collect();
    // chains[e]: the vertices an edge passes through, in layer order; a returning edge is routed after everything else is placed.
    let mut chains: Vec<Option<Vec<usize>>> = Vec::new();
    let mut group_of = group_of_node.clone();
    for (e, &leaves_to_outside) in outside.iter().enumerate() {
        if leaves_to_outside || edges[e].0 == edges[e].1 {
            chains.push(None);
            continue;
        }
        let (a, b) = in_layers(e);
        let mut chain = vec![a];
        for layer in layers[a] + 1..layers[b] {
            vertices.push(Vertex {
                layer,
                along: 0.0,
                across: 0.0,
                real: None,
            });
            let ends = [group_of_node[a], group_of_node[b]];
            group_of.push(groups::of_passing(layer, ends, &spans));
            chain.push(vertices.len() - 1);
        }
        chain.push(b);
        chains.push(Some(chain));
    }
    let layer_count = vertices
        .iter()
        .map(|v| v.layer)
        .max()
        .map_or(1, |top| top + 1);
    let mut up: Vec<Vec<usize>> = vec![Vec::new(); vertices.len()];
    let mut dn: Vec<Vec<usize>> = vec![Vec::new(); vertices.len()];
    for chain in chains.iter().flatten() {
        for pair in chain.windows(2) {
            dn[pair[0]].push(pair[1]);
            up[pair[1]].push(pair[0]);
        }
    }
    let mut order: Vec<Vec<usize>> = vec![Vec::new(); layer_count];
    for (v, vertex) in vertices.iter().enumerate() {
        order[vertex.layer].push(v);
    }
    let (rooms, across) = if spec.groups.is_empty() {
        reduce_crossings(&mut order, &up, &dn);
        let across = place_across(&vertices, &order, &up, &dn, node_gap);
        (Vec::new(), across)
    } else {
        groups::reduce_crossings(&mut order, &up, &dn, &group_of, spec.groups.len());
        let rooms = groups::rooms(
            spec,
            &vertices,
            &order,
            &group_of,
            metrics,
            down,
            name_places,
        );
        let across = groups::place_across(&vertices, &order, &up, &dn, &group_of, &rooms, node_gap);
        (rooms, across)
    };
    let room_at =
        |layer: usize, side: fn(&groups::Room) -> f64, end: fn(&(usize, usize)) -> usize| {
            spans
                .iter()
                .zip(&rooms)
                .filter(|(span, _)| end(span) == layer)
                .map(|(_, room)| side(room))
                .fold(0.0, f64::max)
        };
    let group_room: Vec<(f64, f64)> = (0..layer_count)
        .map(|layer| {
            let before = room_at(layer, |room| room.along.0, |span| span.0);
            let after = room_at(layer, |room| room.along.1, |span| span.1);
            (before, after)
        })
        .collect();
    let (starts, thickness, gaps) = place_along(
        &vertices,
        &order,
        &chains,
        &labels,
        &group_room,
        metrics,
        down,
    );

    let centre_of = |v: usize| -> (f64, f64) {
        let along = starts[vertices[v].layer] + thickness[vertices[v].layer] / 2.0;
        if down {
            (across[v], along)
        } else {
            (along, across[v])
        }
    };
    let mut nodes: Vec<PlacedNode> = (0..count)
        .map(|i| {
            let (cx, cy) = centre_of(i);
            let width = metrics.node_width(&spec.nodes[i].label);
            PlacedNode {
                id: spec.nodes[i].id.clone(),
                label: spec.nodes[i].label.trim().to_owned(),
                tone: spec.nodes[i].tone,
                x: cx - width / 2.0,
                y: cy - metrics.node_height / 2.0,
                width,
                height: metrics.node_height,
            }
        })
        .collect();
    let blocked: Vec<usize> = (0..edges.len())
        .filter(|&e| {
            outside[e]
                && ![edges[e].0, edges[e].1]
                    .iter()
                    .all(|&node| order[layers[node]].last() == Some(&node))
        })
        .collect();

    // The part of a gap that a label's middle is away from the boxes at either end of it at the least.
    let from_a_box = |e: usize, layer: usize| -> f64 {
        let (width, height) = label_size(&labels[e]);
        let along = if down { height } else { width };
        ((along / 2.0 + LABEL_CLEARANCE / 2.0) / gaps[layer]).min(0.5)
    };
    let returns = returns_route(&nodes, &edges, &labels, &outside, down);
    let mut routes: Vec<Route> = returns
        .into_iter()
        .enumerate()
        .map(|(e, returned)| {
            let (from, to) = edges[e];
            if let Some(route) = returned {
                return route;
            }
            if from == to {
                return loop_route(&nodes[from], &labels[e], down);
            }
            let chain = chains[e].as_deref().unwrap_or_default();
            let mut through: Vec<(f64, f64)> = chain
                .get(1..chain.len().saturating_sub(1))
                .unwrap_or_default()
                .iter()
                // In and out of the layer it only passes, so it runs straight beside that layer's nodes.
                .flat_map(|&v| {
                    let layer = vertices[v].layer;
                    // A box round some of them is as thick as its padding makes it.
                    let (before, after) = match group_of[v] {
                        Some(_) => (0.0, 0.0),
                        None => group_room[layer],
                    };
                    let ends = [
                        starts[layer] - before,
                        starts[layer] + thickness[layer] + after,
                    ];
                    ends.map(|end| {
                        if down {
                            (across[v], end)
                        } else {
                            (end, across[v])
                        }
                    })
                })
                .collect();
            if back[e] {
                through.reverse();
            }
            let first_layer = chain.first().map_or(0, |&v| vertices[v].layer);
            let lane = lane_of(&edges, &outside, e);
            route(
                &nodes[from],
                &nodes[to],
                &through,
                down,
                Passage {
                    lane,
                    at_ends: if spec.groups.is_empty() {
                        (lane, lane)
                    } else {
                        groups::lanes(e, &edges, &chains, &vertices, &across)
                    },
                    label: label_size(&labels[e]),
                    label_along: starts[first_layer]
                        + thickness[first_layer]
                        + group_room[first_layer].1
                        + gaps[first_layer]
                            * along_the_gap(in_layers, &outside, &labels, e).clamp(
                                from_a_box(e, first_layer),
                                1.0 - from_a_box(e, first_layer),
                            ),
                },
            )
        })
        .collect();

    let lines: Vec<Vec<(f64, f64)>> = routes.iter().map(|route| route.points(48)).collect();
    let mut placed_groups: Vec<PlacedGroup> = groups::drawn_ids(spec)
        .into_iter()
        .enumerate()
        .map(|(g, id)| {
            let (room, (first, last)) = (&rooms[g], spans[g]);
            let sides = || {
                (0..vertices.len())
                    .filter(|&v| group_of[v] == Some(g))
                    .map(|v| {
                        (
                            across[v] - vertices[v].across / 2.0,
                            across[v] + vertices[v].across / 2.0,
                        )
                    })
            };
            let low = sides().map(|(low, _)| low).fold(f64::MAX, f64::min) - room.across.0;
            let high = sides().map(|(_, high)| high).fold(f64::MIN, f64::max) + room.across.1;
            let start = starts[first] - room.along.0;
            let end = starts[last] + thickness[last] + room.along.1;
            let area = if down {
                Rect {
                    left: low,
                    top: start,
                    right: high,
                    bottom: end,
                }
            } else {
                Rect {
                    left: start,
                    top: low,
                    right: end,
                    bottom: high,
                }
            };
            let name = spec.groups[g].name.trim().to_owned();
            let (name_at, clear) =
                groups::place_name(&name, &area, name_places[g], metrics, &lines);
            PlacedGroup {
                id,
                name,
                area,
                name_at,
                name_is_crossed: !clear,
                members: (0..count)
                    .filter(|&v| group_of_node[v] == Some(g))
                    .collect(),
            }
        })
        .collect();

    let sizes: Vec<(f64, f64)> = labels.iter().map(|label| label_size(label)).collect();
    let mut at: Vec<(f64, f64)> = routes.iter().map(|route| route.label_at).collect();
    if !placed_groups.is_empty() || groups::labels_collide(&at, &sizes, &nodes) {
        groups::settle_labels(&mut at, &sizes, &lines, &nodes, &placed_groups);
        for (route, at) in routes.iter_mut().zip(at) {
            route.label_at = at;
        }
    }

    let (min_x, min_y, max_x, max_y) = bounds(&nodes, &routes, &labels, &placed_groups);
    let (shift_x, shift_y) = (metrics.margin - min_x, metrics.margin - min_y);
    for node in &mut nodes {
        node.x += shift_x;
        node.y += shift_y;
    }
    for route in &mut routes {
        route.shift(shift_x, shift_y);
    }
    for group in &mut placed_groups {
        group.area.shift(shift_x, shift_y);
        group.name_at = (group.name_at.0 + shift_x, group.name_at.1 + shift_y);
    }

    let placed_edges = spec
        .edges
        .iter()
        .zip(super::edge_ids(spec))
        .zip(routes)
        .zip(labels)
        .enumerate()
        .map(|(e, (((edge, id), route), label))| {
            let (from, to) = edges[e];
            PlacedEdge {
                id,
                from,
                to,
                label,
                dashed: edge.dashed,
                path: route.path(),
                label_at: route.label_at,
                curve: route.curve(),
            }
        })
        .collect();
    (
        Layout {
            width: (max_x - min_x + 2.0 * metrics.margin).ceil() as u32,
            height: (max_y - min_y + 2.0 * metrics.margin).ceil() as u32,
            nodes,
            edges: placed_edges,
            groups: placed_groups,
        },
        blocked,
    )
}

/// Two lines in the layers that join the same nodes in opposite directions run side by side, one offset each way; the
/// sign also says which side of its line a label goes. A return drawn round the outside shares nothing with the line it answers.
fn lane_of(edges: &[(usize, usize)], outside: &[bool], e: usize) -> f64 {
    let (a, b) = edges[e];
    match (0..edges.len()).find(|&other| !outside[other] && edges[other] == (b, a)) {
        Some(other) if e < other => -1.0,
        Some(_) => 1.0,
        None => 0.0,
    }
}

/// The room for the words on the two arrows that join `node` to one other both ways, which stand on either side of them.
fn answered_words(
    edges: &[(usize, usize)],
    outside: &[bool],
    labels: &[Vec<String>],
    node: usize,
    down: bool,
) -> f64 {
    let half = |e: usize| {
        let (width, height) = label_size(&labels[e]);
        LANE_OFFSET + if down { LABEL_ASIDE + width } else { height }
    };
    (0..edges.len())
        .filter(|&e| edges[e].0 == node && !outside[e] && lane_of(edges, outside, e) != 0.0)
        .filter_map(|e| {
            let back = (edges[e].1, node);
            let other = (0..edges.len()).find(|&other| !outside[other] && edges[other] == back)?;
            Some(2.0 * half(e).max(half(other)))
        })
        .fold(0.0, f64::max)
}

/// How far down its gap an edge's label sits. Lines that share their upper node are still close half way, so their labels go
/// nearer the lower ends, where they have spread out; lines that share their lower node, nearer the upper ones. `in_layers` is an
/// edge's upper node and its lower one, whichever way its arrow points.
fn along_the_gap(
    in_layers: impl Fn(usize) -> (usize, usize),
    outside: &[bool],
    labels: &[Vec<String>],
    e: usize,
) -> f64 {
    let (upper, lower) = in_layers(e);
    let beside: Vec<(usize, usize)> = (0..labels.len())
        .filter(|&other| !outside[other] && !labels[other].is_empty())
        .map(in_layers)
        // The one that answers it has the same ends, and tells nothing about which are apart.
        .filter(|&ends| ends != (upper, lower))
        .collect();
    let fans_out = beside.iter().any(|ends| ends.0 == upper);
    let fans_in = beside.iter().any(|ends| ends.1 == lower);
    match (fans_out, fans_in) {
        (true, false) => 0.68,
        (false, true) => 0.32,
        _ => 0.5,
    }
}

/// Edges that close a cycle in a depth-first walk from the nodes in the order given; they are laid out reversed.
pub(super) fn back_edges(count: usize, edges: &[(usize, usize)]) -> Vec<bool> {
    #[derive(Clone, Copy, PartialEq)]
    enum Mark {
        Unseen,
        Open,
        Done,
    }
    fn visit(v: usize, edges: &[(usize, usize)], marks: &mut [Mark], back: &mut [bool]) {
        marks[v] = Mark::Open;
        for (e, &(a, b)) in edges.iter().enumerate() {
            if a != v || a == b {
                continue;
            }
            match marks[b] {
                Mark::Open => back[e] = true,
                Mark::Unseen => visit(b, edges, marks, back),
                Mark::Done => {}
            }
        }
        marks[v] = Mark::Done;
    }
    let mut marks = vec![Mark::Unseen; count];
    let mut back = vec![false; edges.len()];
    for v in 0..count {
        if marks[v] == Mark::Unseen {
            visit(v, edges, &mut marks, &mut back);
        }
    }
    back
}

/// Longest path from a source: a node sits one layer after the deepest node that points at it.
pub(super) fn assign_layers(count: usize, edges: &[(usize, usize)]) -> Vec<usize> {
    let mut layer = vec![0usize; count];
    let mut indegree = vec![0usize; count];
    for &(_, b) in edges {
        indegree[b] += 1;
    }
    let mut ready: Vec<usize> = (0..count).filter(|&v| indegree[v] == 0).collect();
    while let Some(v) = ready.pop() {
        for &(a, b) in edges {
            if a == v {
                layer[b] = layer[b].max(layer[v] + 1);
                indegree[b] -= 1;
                if indegree[b] == 0 {
                    ready.push(b);
                }
            }
        }
    }
    layer
}

fn reduce_crossings(order: &mut [Vec<usize>], up: &[Vec<usize>], dn: &[Vec<usize>]) {
    for sweep in 0..SWEEPS {
        let downward = sweep % 2 == 0;
        let layers: Vec<usize> = if downward {
            (1..order.len()).collect()
        } else {
            (0..order.len().saturating_sub(1)).rev().collect()
        };
        for layer in layers {
            let neighbour_layer = if downward { layer - 1 } else { layer + 1 };
            let position: HashMap<usize, usize> = order[neighbour_layer]
                .iter()
                .enumerate()
                .map(|(i, &v)| (v, i))
                .collect();
            let keyed: Vec<(f64, usize)> = order[layer]
                .iter()
                .enumerate()
                .map(|(i, &v)| {
                    let neighbours = if downward { &up[v] } else { &dn[v] };
                    let found: Vec<f64> = neighbours
                        .iter()
                        .filter_map(|n| position.get(n).map(|&p| p as f64))
                        .collect();
                    let key = if found.is_empty() {
                        i as f64
                    } else {
                        found.iter().sum::<f64>() / found.len() as f64
                    };
                    (key, v)
                })
                .collect();
            let mut sorted = keyed;
            sorted.sort_by(|a, b| a.0.total_cmp(&b.0));
            order[layer] = sorted.into_iter().map(|(_, v)| v).collect();
        }
    }
}

/// The clear space between two vertices next to each other in a layer.
pub(super) fn clear_between(a: &Vertex, b: &Vertex, node_gap: f64) -> f64 {
    if a.real.is_none() || b.real.is_none() {
        BYPASS_GAP
    } else {
        node_gap
    }
}

/// One pass over the layers that pulls every vertex towards what it is joined to.
pub(super) struct Round {
    pub layers: Vec<usize>,
    downward: bool,
    balancing: bool,
}

/// The sweeps each way settle the lines. Two more centre a node where lines meet or part among them, and bring the straight run of
/// nodes above or below it along.
pub(super) fn rounds(layers: usize) -> impl Iterator<Item = Round> {
    (0..PLACEMENT_ROUNDS + 2).map(move |round| {
        let balancing = round >= PLACEMENT_ROUNDS;
        let downward = round % 2 == 0;
        Round {
            layers: match (balancing, downward) {
                (true, true) => (0..layers).collect(),
                (true, false) => (0..layers).rev().collect(),
                (false, true) => (1..layers).collect(),
                (false, false) => (0..layers.saturating_sub(1)).rev().collect(),
            },
            downward,
            balancing,
        }
    })
}

impl Round {
    /// Where `v` would sit if nothing were in its way.
    pub(super) fn wanted(
        &self,
        v: usize,
        across: &[f64],
        up: &[Vec<usize>],
        dn: &[Vec<usize>],
    ) -> f64 {
        let (behind, ahead) = if self.downward { (up, dn) } else { (dn, up) };
        let neighbours: &[usize] = if !self.balancing {
            &behind[v]
        } else if up[v].len() > 1 {
            &up[v]
        } else if dn[v].len() > 1 {
            &dn[v]
        } else if behind[v].len() == 1 && ahead[behind[v][0]].len() == 1 {
            &behind[v]
        } else {
            &[]
        };
        if neighbours.is_empty() {
            across[v]
        } else {
            neighbours.iter().map(|&n| across[n]).sum::<f64>() / neighbours.len() as f64
        }
    }
}

/// Positions across the layers' axis: packed, then pulled towards the average of the neighbours without breaking the order.
fn place_across(
    vertices: &[Vertex],
    order: &[Vec<usize>],
    up: &[Vec<usize>],
    dn: &[Vec<usize>],
    node_gap: f64,
) -> Vec<f64> {
    let mut across = vec![0.0; vertices.len()];
    for layer in order {
        let mut cursor = 0.0;
        for (i, &v) in layer.iter().enumerate() {
            if i > 0 {
                cursor += clear_between(&vertices[layer[i - 1]], &vertices[v], node_gap)
                    + (vertices[layer[i - 1]].across + vertices[v].across) / 2.0;
            }
            across[v] = cursor;
        }
        let middle = layer.last().map_or(0.0, |&last| across[last]) / 2.0;
        for &v in layer {
            across[v] -= middle;
        }
    }
    for round in rounds(order.len()) {
        for &layer in &round.layers {
            let members = &order[layer];
            let wanted: Vec<f64> = members
                .iter()
                .map(|&v| round.wanted(v, &across, up, dn))
                .collect();
            let mut previous: Option<usize> = None;
            for (i, &v) in members.iter().enumerate() {
                let floor = previous.map_or(f64::NEG_INFINITY, |p| {
                    across[p]
                        + clear_between(&vertices[p], &vertices[v], node_gap)
                        + (vertices[p].across + vertices[v].across) / 2.0
                });
                across[v] = wanted[i].max(floor);
                previous = Some(v);
            }
        }
    }
    across
}

/// Where each layer starts along the layers' axis, how thick it is and the gap after it, which is as wide as the labels
/// that sit in it need. `group_room` is what the groups that start and end at a layer take before and after it, besides the gap.
fn place_along(
    vertices: &[Vertex],
    order: &[Vec<usize>],
    chains: &[Option<Vec<usize>>],
    labels: &[Vec<String>],
    group_room: &[(f64, f64)],
    metrics: &Metrics,
    down: bool,
) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    let layers = order.len();
    let thickness: Vec<f64> = (0..layers)
        .map(|layer| {
            order[layer]
                .iter()
                .map(|&v| vertices[v].along)
                .fold(0.0, f64::max)
        })
        .collect();
    let least = if down {
        LAYER_GAP_DOWN
    } else {
        metrics.layer_gap
    };
    let mut gaps = vec![least; layers];
    for (chain, label) in chains.iter().zip(labels) {
        let Some(&first) = chain.as_ref().and_then(|chain| chain.first()) else {
            continue;
        };
        if label.is_empty() {
            continue;
        }
        let (width, height) = label_size(label);
        let along = if down { height } else { width };
        let gap = &mut gaps[vertices[first].layer];
        // Read left to right, labels are one above another beside their boxes, and `node_gap` is their room.
        let rows = if down {
            f64::from(metrics.label_rows)
        } else {
            1.0
        };
        *gap = gap.max(rows * along + 2.0 * LABEL_CLEARANCE);
    }
    let mut starts = Vec::with_capacity(layers);
    let mut cursor = 0.0;
    for layer in 0..layers {
        let (before, after) = group_room[layer];
        cursor += before;
        starts.push(cursor);
        cursor += thickness[layer] + after + gaps[layer];
    }
    (starts, thickness, gaps)
}

fn bounds(
    nodes: &[PlacedNode],
    routes: &[Route],
    labels: &[Vec<String>],
    groups: &[PlacedGroup],
) -> (f64, f64, f64, f64) {
    let mut found = (f64::MAX, f64::MAX, f64::MIN, f64::MIN);
    let mut include = |x0: f64, y0: f64, x1: f64, y1: f64| {
        found = (
            found.0.min(x0),
            found.1.min(y0),
            found.2.max(x1),
            found.3.max(y1),
        );
    };
    for node in nodes {
        include(node.x, node.y, node.x + node.width, node.y + node.height);
    }
    for Rect {
        left,
        top,
        right,
        bottom,
    } in groups.iter().map(|group| group.area)
    {
        include(left, top, right, bottom);
    }
    for (route, label) in routes.iter().zip(labels) {
        for point in route.curve() {
            include(point.0, point.1, point.0, point.1);
        }
        if !label.is_empty() {
            let (width, height) = label_size(label);
            let (x, y) = route.label_at;
            include(
                x - width / 2.0,
                y - height / 2.0,
                x + width / 2.0,
                y + height / 2.0,
            );
        }
    }
    found
}

#[derive(Clone, Copy)]
struct Cubic {
    from: (f64, f64),
    first: (f64, f64),
    second: (f64, f64),
    to: (f64, f64),
}

#[derive(Clone)]
struct Route {
    /// Joined end to start.
    segments: Vec<Cubic>,
    label_at: (f64, f64),
}

fn rounded(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

impl Route {
    fn shift(&mut self, dx: f64, dy: f64) {
        let moved = |point: &mut (f64, f64)| *point = (point.0 + dx, point.1 + dy);
        for segment in &mut self.segments {
            moved(&mut segment.from);
            moved(&mut segment.first);
            moved(&mut segment.second);
            moved(&mut segment.to);
        }
        moved(&mut self.label_at);
    }

    fn path(&self) -> String {
        let mut path = String::new();
        if let Some(start) = self.segments.first() {
            path = format!("M{} {}", rounded(start.from.0), rounded(start.from.1));
        }
        for segment in &self.segments {
            path.push_str(&format!(
                " C{} {} {} {} {} {}",
                rounded(segment.first.0),
                rounded(segment.first.1),
                rounded(segment.second.0),
                rounded(segment.second.1),
                rounded(segment.to.0),
                rounded(segment.to.1)
            ));
        }
        path
    }

    /// Points along the line, leaving out each segment's ends (a pixel or two inside the node it leaves or reaches, which is not a hit).
    fn curve(&self) -> Vec<(f64, f64)> {
        self.points(12)
    }

    /// The same with each segment in `parts` parts.
    fn points(&self, parts: u32) -> Vec<(f64, f64)> {
        self.segments
            .iter()
            .flat_map(|segment| {
                (1..parts).map(move |step| {
                    let t = f64::from(step) / f64::from(parts);
                    let u = 1.0 - t;
                    let at = |a: f64, b: f64, c: f64, d: f64| {
                        u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d
                    };
                    (
                        at(
                            segment.from.0,
                            segment.first.0,
                            segment.second.0,
                            segment.to.0,
                        ),
                        at(
                            segment.from.1,
                            segment.first.1,
                            segment.second.1,
                            segment.to.1,
                        ),
                    )
                })
            })
            .collect()
    }
}

const RETURN_DROP: f64 = 30.0;
const RETURN_STEP: f64 = 24.0;

/// Edges that run against the layers go round the outside: out of one node's underside (its right side when the layers run down),
/// along beneath all the nodes and up into the other's. Wider spans swing further out so that nested returns do not cross.
/// Indexed like the spec's edges; `None` for an edge that stays in the layers.
fn returns_route(
    nodes: &[PlacedNode],
    edges: &[(usize, usize)],
    labels: &[Vec<String>],
    back: &[bool],
    down: bool,
) -> Vec<Option<Route>> {
    let reach = nodes
        .iter()
        .map(|node| {
            if down {
                node.x + node.width
            } else {
                node.y + node.height
            }
        })
        .fold(f64::MIN, f64::max);
    let anchor = |node: &PlacedNode| {
        if down {
            (node.x + node.width, node.y + node.height / 2.0)
        } else {
            (node.x + node.width / 2.0, node.y + node.height)
        }
    };
    let span = |e: usize| {
        let (a, b) = (anchor(&nodes[edges[e].0]), anchor(&nodes[edges[e].1]));
        if down {
            (a.1 - b.1).abs()
        } else {
            (a.0 - b.0).abs()
        }
    };
    let mut ranked: Vec<usize> = (0..edges.len()).filter(|&e| back[e]).collect();
    ranked.sort_by(|&x, &y| span(x).total_cmp(&span(y)));
    let mut out: Vec<Option<Route>> = (0..edges.len()).map(|_| None).collect();
    let mut swing = RETURN_DROP;
    let mut inner_half = 0.0;
    for &e in &ranked {
        let (width, height) = label_size(&labels[e]);
        // Past the return inside it by at least the two labels' halves, so that their words stay apart.
        let half = if down { width } else { height } / 2.0;
        if inner_half > 0.0 {
            swing += RETURN_STEP.max(inner_half + half + 4.0);
        }
        inner_half = half.max(1.0);
        let (from, to) = (anchor(&nodes[edges[e].0]), anchor(&nodes[edges[e].1]));
        // A cubic with both controls `k` out reaches three quarters of `k`, so ask for four thirds of the swing past the node's side.
        let out_to = reach + swing.max(half + 10.0);
        let (first, second, label_at) = if down {
            let side = from.0.max(to.0);
            let control = side + (out_to - side) * 4.0 / 3.0;
            (
                (control, from.1),
                (control, to.1),
                (out_to, (from.1 + to.1) / 2.0),
            )
        } else {
            let side = from.1.max(to.1);
            let control = side + (out_to - side) * 4.0 / 3.0;
            (
                (from.0, control),
                (to.0, control),
                ((from.0 + to.0) / 2.0, out_to),
            )
        };
        out[e] = Some(Route {
            segments: vec![Cubic {
                from,
                first,
                second,
                to,
            }],
            label_at,
        });
    }
    out
}

/// A node's edge to itself: a loop out of its top (its left side when the layers run down), away from the returns.
fn loop_route(node: &PlacedNode, label: &[String], down: bool) -> Route {
    let (width, height) = label_size(label);
    let apex = LOOP_REACH * 0.75;
    let (cubic, label_at) = if down {
        let middle = node.y + node.height / 2.0;
        (
            Cubic {
                from: (node.x, middle - 9.0),
                first: (node.x - LOOP_REACH, middle - 22.0),
                second: (node.x - LOOP_REACH, middle + 22.0),
                to: (node.x, middle + 9.0),
            },
            (node.x - apex - width / 2.0 - 6.0, middle),
        )
    } else {
        let centre = node.x + node.width / 2.0;
        (
            Cubic {
                from: (centre - 14.0, node.y),
                first: (centre - 28.0, node.y - LOOP_REACH),
                second: (centre + 28.0, node.y - LOOP_REACH),
                to: (centre + 14.0, node.y),
            },
            (centre, node.y - apex - height / 2.0 - 4.0),
        )
    };
    Route {
        segments: vec![cubic],
        label_at,
    }
}

/// Where a line sits among others: beside one that joins the same nodes the other way, with its label in the gap it crosses.
struct Passage {
    lane: f64,
    /// The same where it leaves and where it arrives.
    at_ends: (f64, f64),
    label: (f64, f64),
    /// The middle of that gap, on the layers' axis, before the drawing is shifted into its margin.
    label_along: f64,
}

const LANE_OFFSET: f64 = 9.0;
/// From a line that has another beside it to its words, on its outer side.
const LABEL_ASIDE: f64 = 4.0;

/// A smooth line from one node's edge to the other's, through the stand-in points of a long edge.
fn route(
    from: &PlacedNode,
    to: &PlacedNode,
    through: &[(f64, f64)],
    down: bool,
    passage: Passage,
) -> Route {
    let centre = |node: &PlacedNode| (node.x + node.width / 2.0, node.y + node.height / 2.0);
    let (fc, tc) = (centre(from), centre(to));
    let first_target = through.first().copied().unwrap_or(tc);
    let last_source = through.last().copied().unwrap_or(fc);
    let anchor = |node: &PlacedNode, toward: (f64, f64)| -> (f64, f64) {
        let (cx, cy) = centre(node);
        if down {
            (
                cx,
                if toward.1 >= cy {
                    node.y + node.height
                } else {
                    node.y
                },
            )
        } else {
            (
                if toward.0 >= cx {
                    node.x + node.width
                } else {
                    node.x
                },
                cy,
            )
        }
    };
    let mut points = vec![anchor(from, first_target)];
    points.extend_from_slice(through);
    points.push(anchor(to, last_source));
    let last = points.len() - 1;
    for (i, point) in points.iter_mut().enumerate() {
        let lane = match i {
            0 => passage.at_ends.0,
            i if i == last => passage.at_ends.1,
            _ => passage.lane,
        };
        if down {
            point.0 += lane * LANE_OFFSET;
        } else {
            point.1 += lane * LANE_OFFSET;
        }
    }
    let segments: Vec<Cubic> = points
        .windows(2)
        .map(|pair| {
            let ((x0, y0), (x1, y1)) = (pair[0], pair[1]);
            let (first, second) = if down {
                let dy = (y1 - y0) / 2.0;
                ((x0, y0 + dy), (x1, y1 - dy))
            } else {
                let dx = (x1 - x0) / 2.0;
                ((x0 + dx, y0), (x1 - dx, y1))
            };
            Cubic {
                from: pair[0],
                first,
                second,
                to: pair[1],
            }
        })
        .collect();
    let mut drawn = Route {
        segments,
        label_at: (0.0, 0.0),
    };
    let along = |point: (f64, f64)| if down { point.1 } else { point.0 };
    let on_line = drawn
        .curve()
        .into_iter()
        .min_by(|a, b| {
            (along(*a) - passage.label_along)
                .abs()
                .total_cmp(&(along(*b) - passage.label_along).abs())
        })
        .unwrap_or(fc);
    let (width, height) = passage.label;
    drawn.label_at = if down {
        (
            on_line.0 + passage.lane * (width / 2.0 + LABEL_ASIDE),
            passage.label_along,
        )
    } else {
        (
            passage.label_along,
            on_line.1 + passage.lane * (height / 2.0),
        )
    };
    drawn
}
