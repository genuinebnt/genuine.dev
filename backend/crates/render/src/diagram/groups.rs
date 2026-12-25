//! A box round boxes (`@box Postgres: jobs, history`): the parts that live together. It has to come out as one rectangle with nothing
//! else inside, so each group takes a run of layers with no gap in it, its members stay next to each other in every layer, and all groups
//! keep one order from the first layer to the last.

use serde::{Deserialize, Serialize};

use super::layout::{
    Metrics, PlacedNode, Vertex, assign_layers, back_edges, clear_between, rounds,
};
use super::{CHAR_WIDTH, NodeSpec, Spec};

const MAX_GROUPS: usize = 6;
const MAX_NAME_CHARS: usize = 32;
/// The height of a name, and how far it stays from the sides of its box and from a line that comes past.
const NAME_HEIGHT: f64 = 16.0;
const NAME_INSET: f64 = 14.0;
const NAME_CLEARANCE: f64 = 5.0;
/// Between a group and whatever is beside it.
const GROUP_GAP: f64 = 18.0;
const SWEEPS: usize = 8;

/// Where a group has its name.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(super) enum NamePlace {
    /// Over its members.
    #[default]
    Above,
    Below,
    /// Over them, in a box that is wide enough for it beside the arrow that comes in there.
    Beside,
}

impl NamePlace {
    pub(super) fn next(self) -> Self {
        match self {
            Self::Above => Self::Below,
            Self::Below | Self::Beside => Self::Beside,
        }
    }
}

/// A box drawn round some of the nodes, with a name.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct GroupSpec {
    pub name: String,
    /// The nodes in it, by id.
    pub around: Vec<String>,
}

pub(super) fn problems(spec: &Spec) -> Vec<String> {
    let mut found = Vec::new();
    if spec.groups.len() > MAX_GROUPS {
        found.push(format!(
            "a drawing has at most {MAX_GROUPS} `@box` lines; this has {}",
            spec.groups.len()
        ));
    }
    let mut names: Vec<String> = Vec::new();
    let mut taken: Vec<&str> = Vec::new();
    for group in &spec.groups {
        let name = group.name.trim();
        let length = name.chars().count();
        if length == 0 || length > MAX_NAME_CHARS || name.contains([':', '\n']) {
            found.push(format!(
                "the name of a `@box` must be 1 to {MAX_NAME_CHARS} characters without a colon"
            ));
        }
        let folded = name.to_lowercase();
        if names.contains(&folded) {
            found.push(format!("there are two `@box` lines named `{name}`"));
        }
        names.push(folded);
        if group.around.is_empty() {
            found.push(format!("`@box {name}` has nothing in it"));
        }
        for id in &group.around {
            if !spec.nodes.iter().any(|node| node.id == *id) {
                found.push(format!(
                    "`@box {name}` names `{id}`, which is not in the drawing"
                ));
            } else if taken.contains(&id.as_str()) {
                found.push(format!(
                    "`{id}` is named twice in `@box` lines; a box can be inside one other box only"
                ));
            }
            taken.push(id);
        }
    }
    found
}

/// The id each group is drawn with: `box-worker-machine`, or its number where the name has no letters for one.
pub(super) fn drawn_ids(spec: &Spec) -> Vec<String> {
    let mut used: Vec<String> = Vec::new();
    for (at, group) in spec.groups.iter().enumerate() {
        let words: Vec<String> = group
            .name
            .to_lowercase()
            .split(|c: char| !c.is_ascii_alphanumeric())
            .filter(|word| !word.is_empty())
            .map(str::to_owned)
            .collect();
        let id = format!("box-{}", words.join("-"));
        used.push(if words.is_empty() || used.contains(&id) {
            format!("box-{}", at + 1)
        } else {
            id
        });
    }
    used
}

/// Takes out of the groups what is no longer drawn, and the groups that are left with nothing.
pub(super) fn forget_missing(spec: &mut Spec) {
    let nodes: &[NodeSpec] = &spec.nodes;
    for group in &mut spec.groups {
        group
            .around
            .retain(|id| nodes.iter().any(|node| node.id == *id));
    }
    spec.groups.retain(|group| !group.around.is_empty());
}

/// A rectangle by its left, top, right and bottom.
#[derive(Debug, Clone, Copy)]
pub(super) struct Rect {
    pub left: f64,
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
}

#[derive(Clone)]
pub(super) struct PlacedGroup {
    pub id: String,
    pub name: String,
    pub area: Rect,
    /// The middle of the name.
    pub name_at: (f64, f64),
    /// Whether a line comes past closer than the name can be read.
    pub name_is_crossed: bool,
    /// The nodes in it.
    pub members: Vec<usize>,
}

pub(super) fn name_width(name: &str) -> f64 {
    name.trim().chars().count() as f64 * CHAR_WIDTH
}

impl PlacedGroup {
    pub(super) fn name_area(&self) -> Rect {
        name_rect(self.name_at, name_width(&self.name), 0.0)
    }
}

fn name_rect((x, y): (f64, f64), width: f64, margin: f64) -> Rect {
    Rect {
        left: x - width / 2.0 - margin,
        top: y - NAME_HEIGHT / 2.0 - margin,
        right: x + width / 2.0 + margin,
        bottom: y + NAME_HEIGHT / 2.0 + margin,
    }
}

impl Rect {
    pub(super) fn contains(&self, (x, y): (f64, f64)) -> bool {
        x > self.left && x < self.right && y > self.top && y < self.bottom
    }

    pub(super) fn overlaps(&self, other: &Rect) -> bool {
        self.left < other.right
            && self.right > other.left
            && self.top < other.bottom
            && self.bottom > other.top
    }

    /// Whether it lies over one of the sides of `other` rather than inside or outside.
    fn crosses_side_of(&self, other: &Rect) -> bool {
        let inside = self.left >= other.left
            && self.right <= other.right
            && self.top >= other.top
            && self.bottom <= other.bottom;
        self.overlaps(other) && !inside
    }

    pub(super) fn shift(&mut self, dx: f64, dy: f64) {
        self.left += dx;
        self.right += dx;
        self.top += dy;
        self.bottom += dy;
    }
}

/// Clear space round the members of one group: along the layers' axis and across it, before them and after them.
#[derive(Debug, Clone, Copy)]
pub(super) struct Room {
    pub along: (f64, f64),
    pub across: (f64, f64),
}

/// The layers of a spec with groups.
pub(super) struct Layers {
    /// The edges that close a cycle, between groups or inside one. They run against the layers.
    pub back: Vec<bool>,
    pub of_node: Vec<usize>,
    /// The first and last layer of each group.
    pub spans: Vec<(usize, usize)>,
}

/// The group each node is in.
pub(super) fn of_nodes(spec: &Spec) -> Vec<Option<usize>> {
    spec.nodes
        .iter()
        .map(|node| {
            spec.groups
                .iter()
                .position(|group| group.around.contains(&node.id))
        })
        .collect()
}

/// Gives every node a layer. A group counts as one thing here, with its own layers inside, so no line has to go through it to come back.
/// `stacked` starts a group only after the last layer of one that leads to it, which is longer and narrower.
pub(super) fn layers(
    groups: usize,
    of_node: &[Option<usize>],
    edges: &[(usize, usize)],
    stacked: bool,
) -> Layers {
    let count = of_node.len();
    // Numbered as they first come up, because the walk that looks for cycles starts at the first.
    let mut unit_of_group: Vec<Option<usize>> = vec![None; groups];
    let mut units = 0;
    let unit: Vec<usize> = of_node
        .iter()
        .map(|group| {
            let known = group.and_then(|g| unit_of_group[g]);
            known.unwrap_or_else(|| {
                units += 1;
                if let Some(g) = group {
                    unit_of_group[*g] = Some(units - 1);
                }
                units - 1
            })
        })
        .collect();
    let inside = |&(a, b): &(usize, usize)| unit[a] == unit[b];
    let between_units: Vec<(usize, usize)> =
        edges.iter().map(|&(a, b)| (unit[a], unit[b])).collect();
    // An edge that is not looked at stands as one from a node to itself, which no walk follows.
    let inner: Vec<(usize, usize)> = edges
        .iter()
        .map(|edge| if inside(edge) { *edge } else { (0, 0) })
        .collect();
    let back: Vec<bool> = back_edges(units, &between_units)
        .into_iter()
        .zip(back_edges(count, &inner))
        .map(|(between, within)| between || within)
        .collect();
    let forward: Vec<(usize, usize)> = edges
        .iter()
        .zip(&back)
        .filter(|((a, b), _)| a != b)
        .map(|(&(a, b), &back)| if back { (b, a) } else { (a, b) })
        .collect();
    let inner_forward: Vec<(usize, usize)> =
        forward.iter().filter(|e| inside(e)).copied().collect();
    let within = assign_layers(count, &inner_forward);

    let mut depth = vec![0_usize; units];
    for v in 0..count {
        depth[unit[v]] = depth[unit[v]].max(within[v]);
    }
    let mut first = vec![0_usize; units];
    // Each round settles at least the next unit along, and there is no cycle left between them.
    for _ in 0..units {
        for &(a, b) in forward.iter().filter(|e| !inside(e)) {
            let from = first[unit[a]];
            let at_least = if stacked {
                from + depth[unit[a]] + 1
            } else {
                (from + within[a] + 1).saturating_sub(within[b])
            };
            first[unit[b]] = first[unit[b]].max(at_least);
        }
    }
    let of_vertex: Vec<usize> = (0..count).map(|v| first[unit[v]] + within[v]).collect();
    let spans = (0..groups)
        .map(|g| {
            let mine = || {
                (0..count)
                    .filter(|&v| of_node[v] == Some(g))
                    .map(|v| of_vertex[v])
            };
            (mine().min().unwrap_or(0), mine().max().unwrap_or(0))
        })
        .collect();
    Layers {
        back,
        of_node: of_vertex,
        spans,
    }
}

/// The group a long line belongs to while it passes `layer`: the one it comes out of or goes into, so that it leaves that box at the far
/// side and not through the top.
pub(super) fn of_passing(
    layer: usize,
    ends: [Option<usize>; 2],
    spans: &[(usize, usize)],
) -> Option<usize> {
    ends.into_iter()
        .flatten()
        .find(|&g| (spans[g].0..=spans[g].1).contains(&layer))
}

/// A layer as the things that stay together in it: a group's members, or one vertex alone.
fn blocks(layer: &[usize], group_of: &[Option<usize>]) -> Vec<(Option<usize>, Vec<usize>)> {
    let mut found: Vec<(Option<usize>, Vec<usize>)> = Vec::new();
    for &v in layer {
        let group = group_of[v];
        match found
            .iter_mut()
            .find(|(known, _)| group.is_some() && *known == group)
        {
            Some((_, members)) => members.push(v),
            None => found.push((group, vec![v])),
        }
    }
    found
}

fn mean(values: impl ExactSizeIterator<Item = f64>) -> f64 {
    let count = values.len().max(1);
    values.sum::<f64>() / count as f64
}

/// Orders the layers to cut crossings, with each group's members together and the groups in one order throughout.
pub(super) fn reduce_crossings(
    order: &mut Vec<Vec<usize>>,
    up: &[Vec<usize>],
    dn: &[Vec<usize>],
    group_of: &[Option<usize>],
    groups: usize,
) {
    let mut sweeping = order.clone();
    in_one_order(&mut sweeping, group_of, groups);
    let mut best = (crossings(&sweeping, dn), sweeping.clone());
    for sweep in 0..SWEEPS {
        let downward = sweep % 2 == 0;
        let layers: Vec<usize> = if downward {
            (1..order.len()).collect()
        } else {
            (0..order.len().saturating_sub(1)).rev().collect()
        };
        for layer in layers {
            let beside = if downward { layer - 1 } else { layer + 1 };
            let place = |v: usize| sweeping[beside].iter().position(|&other| other == v);
            let key = |at: usize, v: usize| {
                let neighbours = if downward { &up[v] } else { &dn[v] };
                let found: Vec<f64> = neighbours
                    .iter()
                    .filter_map(|&n| place(n).map(|p| p as f64))
                    .collect();
                if found.is_empty() {
                    at as f64
                } else {
                    mean(found.into_iter())
                }
            };
            let keys: Vec<(usize, f64)> = sweeping[layer]
                .iter()
                .enumerate()
                .map(|(at, &v)| (v, key(at, v)))
                .collect();
            let key_of = |v: usize| {
                keys.iter()
                    .find(|(other, _)| *other == v)
                    .map_or(0.0, |(_, key)| *key)
            };
            let mut together = blocks(&sweeping[layer], group_of);
            for (_, members) in &mut together {
                members.sort_by(|&a, &b| key_of(a).total_cmp(&key_of(b)));
            }
            let middle = |members: &Vec<usize>| mean(members.iter().map(|&v| key_of(v)));
            together.sort_by(|(_, a), (_, b)| middle(a).total_cmp(&middle(b)));
            sweeping[layer] = together
                .into_iter()
                .flat_map(|(_, members)| members)
                .collect();
        }
        in_one_order(&mut sweeping, group_of, groups);
        let crossed = crossings(&sweeping, dn);
        if crossed < best.0 {
            best = (crossed, sweeping.clone());
        }
    }
    *order = best.1;
}

/// Puts the groups of every layer in the order they have on average.
fn in_one_order(order: &mut [Vec<usize>], group_of: &[Option<usize>], groups: usize) {
    let rank: Vec<f64> = (0..groups)
        .map(|g| {
            let places: Vec<f64> = order
                .iter()
                .flat_map(|layer| {
                    layer
                        .iter()
                        .enumerate()
                        .filter(|&(_, &v)| group_of[v] == Some(g))
                        .map(|(at, _)| (at as f64 + 0.5) / layer.len() as f64)
                })
                .collect();
            mean(places.into_iter())
        })
        .collect();
    for layer in order {
        let together = blocks(layer, group_of);
        let mut ranked: Vec<_> = together
            .iter()
            .filter_map(|(group, members)| group.map(|g| (g, members.clone())))
            .collect();
        ranked.sort_by(|(a, _), (b, _)| rank[*a].total_cmp(&rank[*b]).then(a.cmp(b)));
        let mut ranked = ranked.into_iter();
        *layer = together
            .iter()
            .flat_map(|(group, members)| match group {
                Some(_) => ranked
                    .next()
                    .map(|(_, members)| members)
                    .unwrap_or_default(),
                None => members.clone(),
            })
            .collect();
    }
}

fn crossings(order: &[Vec<usize>], dn: &[Vec<usize>]) -> usize {
    order
        .windows(2)
        .map(|pair| {
            let lines: Vec<(usize, usize)> = pair[0]
                .iter()
                .enumerate()
                .flat_map(|(at, &v)| {
                    dn[v].iter().filter_map(move |n| {
                        pair[1]
                            .iter()
                            .position(|other| other == n)
                            .map(|to| (at, to))
                    })
                })
                .collect();
            lines
                .iter()
                .enumerate()
                .map(|(i, a)| {
                    lines[i + 1..]
                        .iter()
                        .filter(|b| (a.0 < b.0 && a.1 > b.1) || (a.0 > b.0 && a.1 < b.1))
                        .count()
                })
                .sum::<usize>()
        })
        .sum()
}

/// Positions across the layers' axis: every vertex goes to the middle of what it is joined to, as far as its group and the things
/// beside it let it.
pub(super) fn place_across(
    vertices: &[Vertex],
    order: &[Vec<usize>],
    up: &[Vec<usize>],
    dn: &[Vec<usize>],
    group_of: &[Option<usize>],
    rooms: &[Room],
    node_gap: f64,
) -> Vec<f64> {
    let forwards: Vec<_> = order.iter().map(|layer| blocks(layer, group_of)).collect();
    let mut backwards = forwards.clone();
    for layer in &mut backwards {
        layer.reverse();
        for (_, members) in layer {
            members.reverse();
        }
    }
    let after: Vec<(f64, f64)> = rooms.iter().map(|room| room.across).collect();
    let before: Vec<(f64, f64)> = after.iter().map(|&(a, b)| (b, a)).collect();
    let apart = |wanted: &[f64]| {
        let pushed = push(wanted, vertices, &forwards, &after, node_gap);
        let mirrored: Vec<f64> = wanted.iter().map(|x| -x).collect();
        let pulled = push(&mirrored, vertices, &backwards, &before, node_gap);
        // Both keep everything apart, so the middle of the two does as well, and it favours neither side.
        pushed
            .into_iter()
            .zip(pulled)
            .map(|(low, high)| (low - high) / 2.0)
            .collect::<Vec<f64>>()
    };
    let mut across = apart(&vec![0.0; vertices.len()]);
    for round in rounds(order.len()) {
        for &layer in &round.layers {
            let mut wanted = across.clone();
            for &v in &order[layer] {
                wanted[v] = round.wanted(v, &across, up, dn);
            }
            across = apart(&wanted);
        }
    }
    across
}

/// Which side of the middle an edge leaves its node and arrives at the other, as -1, 0 or 1. Where arrows leave a side of a node that
/// others arrive at, the two keep apart, each on the side it comes from.
pub(super) fn lanes(
    e: usize,
    edges: &[(usize, usize)],
    chains: &[Option<Vec<usize>>],
    vertices: &[Vertex],
    across: &[f64],
) -> (f64, f64) {
    // The vertex next to `node` on the way of `edge`.
    let next_to = |edge: usize, node: usize| -> Option<usize> {
        let chain = chains[edge].as_ref()?;
        if chain.first() == Some(&node) {
            chain.get(1).copied()
        } else {
            chain.iter().rev().nth(1).copied()
        }
    };
    let at_end = |node: usize, leaves: bool| -> f64 {
        let Some(next) = next_to(e, node) else {
            return 0.0;
        };
        let ahead = vertices[next].layer > vertices[node].layer;
        let from_here = |leaving: bool| -> Vec<f64> {
            (0..edges.len())
                .filter(|&other| edges[other].0 != edges[other].1)
                .filter(|&other| {
                    node == if leaving {
                        edges[other].0
                    } else {
                        edges[other].1
                    }
                })
                .filter_map(|other| next_to(other, node))
                .filter(|&n| (vertices[n].layer > vertices[node].layer) == ahead)
                .map(|n| across[n])
                .collect()
        };
        let (leaving, arriving) = (from_here(true), from_here(false));
        if leaving.is_empty() || arriving.is_empty() {
            return 0.0;
        }
        let (out, back) = (mean(leaving.into_iter()), mean(arriving.into_iter()));
        // Two arrows between the same nodes have to agree at both ends which of them is on which side.
        let out_is_first = if (out - back).abs() < 0.5 {
            ahead
        } else {
            out < back
        };
        if out_is_first == leaves { -1.0 } else { 1.0 }
    };
    let (from, to) = edges[e];
    (at_end(from, true), at_end(to, false))
}

/// The room the words on an arrow take at `at`, with a little clear space round them.
fn label_room((x, y): (f64, f64), (width, height): (f64, f64)) -> Rect {
    Rect {
        left: x - width / 2.0 - 3.0,
        top: y - height / 2.0 - 1.0,
        right: x + width / 2.0 + 3.0,
        bottom: y + height / 2.0 + 1.0,
    }
}

/// Whether the words on one arrow are over those on another, or over a box.
pub(super) fn labels_collide(
    at: &[(f64, f64)],
    sizes: &[(f64, f64)],
    nodes: &[PlacedNode],
) -> bool {
    let rooms: Vec<Rect> = at
        .iter()
        .zip(sizes)
        .filter(|(_, size)| size.0 > 0.0)
        .map(|(&at, &size)| label_room(at, size))
        .collect();
    rooms.iter().enumerate().any(|(e, room)| {
        nodes.iter().any(|node| room.overlaps(&node.area()))
            || rooms[e + 1..].iter().any(|other| room.overlaps(other))
    })
}

/// Moves the words on the arrows along them, no further than it takes for each to be clear of the boxes, of the lines round them, of
/// their names and of the words already placed, and where there is room of the other arrows too.
pub(super) fn settle_labels(
    at: &mut [(f64, f64)],
    sizes: &[(f64, f64)],
    lines: &[Vec<(f64, f64)>],
    nodes: &[PlacedNode],
    groups: &[PlacedGroup],
) {
    let reaches: Vec<Rect> = lines.iter().map(|line| reach(line)).collect();
    let mut placed: Vec<Rect> = Vec::new();
    for e in 0..at.len() {
        if sizes[e].0 == 0.0 {
            continue;
        }
        let is_clear = |area: &Rect| {
            !nodes.iter().any(|node| area.overlaps(&node.area()))
                && !placed.iter().any(|other| area.overlaps(other))
                && !groups.iter().any(|group| {
                    area.crosses_side_of(&group.area) || area.overlaps(&group.name_area())
                })
        };
        let off_other_lines = |area: &Rect| {
            reaches
                .iter()
                .zip(lines)
                .enumerate()
                .all(|(other, (reach, line))| {
                    other == e
                        || !reach.overlaps(area)
                        || !line.iter().any(|&point| area.contains(point))
                })
        };
        let from = at[e];
        let mut places: Vec<(f64, f64)> = std::iter::once(from)
            .chain(lines[e].iter().step_by(2).copied())
            .collect();
        let distance = |(x, y): (f64, f64)| (x - from.0).hypot(y - from.1);
        places.sort_by(|a, b| distance(*a).total_cmp(&distance(*b)));
        let mut clear = places
            .into_iter()
            .filter(|&place| is_clear(&label_room(place, sizes[e])));
        if let Some(nearest) = clear.next() {
            at[e] = std::iter::once(nearest)
                .chain(clear)
                .find(|&place| off_other_lines(&label_room(place, sizes[e])))
                .unwrap_or(nearest);
        }
        placed.push(label_room(at[e], sizes[e]));
    }
}

/// The smallest rectangle with every point of `line` in it.
fn reach(line: &[(f64, f64)]) -> Rect {
    let nothing = Rect {
        left: f64::MAX,
        top: f64::MAX,
        right: f64::MIN,
        bottom: f64::MIN,
    };
    line.iter().fold(nothing, |found, &(x, y)| Rect {
        left: found.left.min(x),
        top: found.top.min(y),
        right: found.right.max(x),
        bottom: found.bottom.max(y),
    })
}

type Blocks = Vec<(Option<usize>, Vec<usize>)>;

/// The nearest positions at or after `wanted` that keep everything in its order and apart, and everything else out of a group's box.
fn push(
    wanted: &[f64],
    vertices: &[Vertex],
    layers: &[Blocks],
    room: &[(f64, f64)],
    node_gap: f64,
) -> Vec<f64> {
    let mut at = wanted.to_vec();
    let mut starts = vec![f64::NEG_INFINITY; room.len()];
    let mut ends = vec![f64::NEG_INFINITY; room.len()];
    // A group ties its layers together, so a push in one can move the next. Every round settles one more group.
    for _ in 0..=room.len() * 2 {
        let before = (starts.clone(), ends.clone());
        for layer in layers {
            let mut clear_from = f64::NEG_INFINITY;
            for (group, members) in layer {
                let mut floor = clear_from;
                if let Some(g) = *group {
                    starts[g] = starts[g].max(clear_from);
                    floor = starts[g] + room[g].0;
                }
                for (i, &v) in members.iter().enumerate() {
                    if i > 0 {
                        floor += clear_between(&vertices[members[i - 1]], &vertices[v], node_gap);
                    }
                    let half = vertices[v].across / 2.0;
                    at[v] = at[v].max(floor + half);
                    floor = at[v] + half;
                }
                if let Some(g) = *group {
                    ends[g] = ends[g].max(floor + room[g].1);
                    floor = ends[g];
                }
                clear_from = floor + GROUP_GAP;
            }
        }
        if before == (starts.clone(), ends.clone()) {
            break;
        }
    }
    at
}

/// The room each group needs round its members: for its padding, for its name and, where the members are narrower than the name, for the
/// name's width.
pub(super) fn rooms(
    spec: &Spec,
    vertices: &[Vertex],
    order: &[Vec<usize>],
    group_of: &[Option<usize>],
    metrics: &Metrics,
    down: bool,
    places: &[NamePlace],
) -> Vec<Room> {
    spec.groups
        .iter()
        .enumerate()
        .map(|(g, group)| {
            let members = |layer: &[usize]| -> Vec<usize> {
                layer
                    .iter()
                    .copied()
                    .filter(|&v| group_of[v] == Some(g))
                    .collect()
            };
            let rows: Vec<Vec<usize>> = order
                .iter()
                .map(|layer| members(layer))
                .filter(|row| !row.is_empty())
                .collect();
            let thick =
                |row: &Vec<usize>| row.iter().map(|&v| vertices[v].along).fold(0.0, f64::max);
            let long = |row: &Vec<usize>| {
                row.iter().map(|&v| vertices[v].across).sum::<f64>()
                    + row
                        .windows(2)
                        .map(|pair| {
                            clear_between(&vertices[pair[0]], &vertices[pair[1]], metrics.node_gap)
                        })
                        .sum::<f64>()
            };
            let least_width = if down {
                rows.iter().map(long).fold(0.0, f64::max)
            } else {
                rows.iter().map(thick).sum::<f64>()
                    + rows.len().saturating_sub(1) as f64 * metrics.layer_gap
            };
            let wanted = name_width(&group.name) + 2.0 * NAME_INSET;
            let side = metrics.group_padding.max((wanted - least_width) / 2.0);
            let ends = if places[g] == NamePlace::Below {
                (metrics.group_padding, metrics.group_name_room)
            } else {
                (metrics.group_name_room, metrics.group_padding)
            };
            if down {
                let clear_of_middle =
                    name_width(&group.name) + NAME_INSET + 2.0 * NAME_CLEARANCE - least_width / 2.0;
                let left = match places[g] {
                    NamePlace::Beside => side.max(clear_of_middle),
                    NamePlace::Above | NamePlace::Below => side,
                };
                Room {
                    along: ends,
                    across: (left, side),
                }
            } else {
                Room {
                    along: (side, side),
                    across: ends,
                }
            }
        })
        .collect()
}

/// The middle of the name in the box `area`, clear of every line in `lines` where there is such a place, and whether there was.
pub(super) fn place_name(
    name: &str,
    area: &Rect,
    place: NamePlace,
    metrics: &Metrics,
    lines: &[Vec<(f64, f64)>],
) -> ((f64, f64), bool) {
    let width = name_width(name);
    let y = if place == NamePlace::Below {
        area.bottom - metrics.group_name_room / 2.0
    } else {
        area.top + metrics.group_name_room / 2.0
    };
    let (left, right) = (
        area.left + NAME_INSET + width / 2.0,
        area.right - NAME_INSET - width / 2.0,
    );
    let steps = ((right - left) / 6.0).max(0.0) as usize;
    // The left corner, then the right one, then anywhere between.
    let places = [left, right.max(left)]
        .into_iter()
        .chain((1..steps).map(|step| left + step as f64 * 6.0));
    places
        .map(|x| (x, y))
        .find(|&at| {
            let taken = name_rect(at, width, NAME_CLEARANCE);
            !lines.iter().flatten().any(|&point| taken.contains(point))
        })
        .map_or(((left, y), false), |at| (at, true))
}
