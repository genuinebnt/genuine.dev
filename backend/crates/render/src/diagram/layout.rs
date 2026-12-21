//! Layered layout: edges that close a cycle are taken out and drawn as returns under the diagram, nodes get layers by longest path, long edges get a stand-in vertex in every layer they cross
//! (so other nodes make room for them), each layer is ordered to cut crossings, and nodes are placed to line up with their neighbours.

use std::collections::HashMap;

use super::{Direction, Spec, Tone};

const NODE_HEIGHT: f64 = 40.0;
const CHAR_WIDTH: f64 = 7.3;
const MIN_NODE_WIDTH: f64 = 96.0;
const MAX_NODE_WIDTH: f64 = 260.0;
const LAYER_GAP: f64 = 64.0;
const LABEL_ROOM: f64 = 28.0;
const NODE_GAP: f64 = 28.0;
const BYPASS_GAP: f64 = 18.0;
const MARGIN: f64 = 16.0;
const SWEEPS: usize = 8;
const PLACEMENT_ROUNDS: usize = 6;

pub(super) struct PlacedNode {
    pub id: String,
    pub label: String,
    pub tone: Tone,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

pub(super) struct PlacedEdge {
    pub id: String,
    pub from: usize,
    pub to: usize,
    pub label: Option<String>,
    pub dashed: bool,
    pub path: String,
    /// Points along the drawn line, for the checks.
    pub curve: Vec<(f64, f64)>,
    pub label_at: (f64, f64),
}

pub(super) struct Layout {
    pub width: u32,
    pub height: u32,
    pub direction: Direction,
    pub nodes: Vec<PlacedNode>,
    pub edges: Vec<PlacedEdge>,
}

/// A real node or a stand-in for a long edge passing through a layer.
struct Vertex {
    layer: usize,
    /// Size along the layers' axis and across it.
    along: f64,
    across: f64,
    real: Option<usize>,
}

pub(super) fn node_width(label: &str) -> f64 {
    let wanted = label.trim().chars().count() as f64 * CHAR_WIDTH + 32.0;
    (wanted.clamp(MIN_NODE_WIDTH, MAX_NODE_WIDTH) / 2.0).ceil() * 2.0
}

pub(super) fn layout(spec: &Spec) -> Layout {
    // A return edge goes round the outside only if both its nodes are outermost in their layers; otherwise the nodes between would be in
    // its way, so it is laid out reversed instead, which makes the other nodes leave it room. Each pass only adds edges to that set.
    let mut reversed = vec![false; spec.edges.len()];
    loop {
        let (layout, blocked) = layout_with(spec, &reversed);
        if blocked.is_empty() {
            return layout;
        }
        for edge in blocked {
            reversed[edge] = true;
        }
    }
}

/// The layout with the edges in `reversed` kept in the layers, and the cycle-closing edges not in it left for the outside; the second
/// value lists those outside edges that do not start and end at an outermost node.
fn layout_with(spec: &Spec, reversed: &[bool]) -> (Layout, Vec<usize>) {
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
    let back = back_edges(count, &edges);
    let outside: Vec<bool> = back
        .iter()
        .zip(reversed)
        .map(|(&closes, &kept)| closes && !kept)
        .collect();
    let in_layers = |e: usize| {
        if back[e] {
            (edges[e].1, edges[e].0)
        } else {
            edges[e]
        }
    };
    let forward: Vec<(usize, usize)> = (0..edges.len())
        .filter(|&e| !outside[e])
        .map(in_layers)
        .collect();
    let layers = assign_layers(count, &forward);

    let down = spec.direction == Direction::Down;
    let mut vertices: Vec<Vertex> = (0..count)
        .map(|i| {
            let width = node_width(&spec.nodes[i].label);
            let (along, across) = if down {
                (NODE_HEIGHT, width)
            } else {
                (width, NODE_HEIGHT)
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
    for (e, &leaves_to_outside) in outside.iter().enumerate() {
        if leaves_to_outside {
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
    reduce_crossings(&mut order, &up, &dn);
    let across = place_across(&vertices, &order, &up, &dn);
    let (starts, thickness) = place_along(&vertices, &order, &chains, spec, layer_count);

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
            let width = node_width(&spec.nodes[i].label);
            PlacedNode {
                id: spec.nodes[i].id.clone(),
                label: spec.nodes[i].label.trim().to_owned(),
                tone: spec.nodes[i].tone,
                x: cx - width / 2.0,
                y: cy - NODE_HEIGHT / 2.0,
                width,
                height: NODE_HEIGHT,
            }
        })
        .collect();
    let mut points_of: Vec<Vec<(f64, f64)>> = chains
        .iter()
        .enumerate()
        .map(|(e, chain)| {
            let mut points: Vec<(f64, f64)> = chain.as_ref().map_or_else(Vec::new, |chain| {
                chain[1..chain.len() - 1]
                    .iter()
                    .map(|&v| centre_of(v))
                    .collect()
            });
            if back[e] {
                points.reverse();
            }
            points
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

    let (min_x, min_y, max_x, max_y) = bounds(&nodes, &points_of);
    let (shift_x, shift_y) = (MARGIN - min_x, MARGIN - min_y);
    for node in &mut nodes {
        node.x += shift_x;
        node.y += shift_y;
    }
    for points in &mut points_of {
        for point in points.iter_mut() {
            *point = (point.0 + shift_x, point.1 + shift_y);
        }
    }
    let mut width = max_x - min_x + 2.0 * MARGIN;
    let mut height = max_y - min_y + 2.0 * MARGIN;
    let returns = returns_route(&nodes, &edges, &outside, down);
    let room = returns.iter().map(|route| route.depth).fold(0.0, f64::max);
    if down {
        width += room;
    } else {
        height += room;
    }

    let mut used: HashMap<String, usize> = HashMap::new();
    let placed_edges = spec
        .edges
        .iter()
        .enumerate()
        .map(|(e, edge)| {
            let (from, to) = edges[e];
            let route = if outside[e] {
                returns[e].route.clone()
            } else {
                route(
                    &nodes[from],
                    &nodes[to],
                    &points_of[e],
                    down,
                    lane_of(&edges, e),
                )
            };
            let base = format!("edge-{}-{}", edge.from, edge.to);
            let seen = used.entry(base.clone()).or_insert(0);
            *seen += 1;
            let id = if *seen == 1 {
                base
            } else {
                format!("{base}-{}", *seen)
            };
            PlacedEdge {
                id,
                from,
                to,
                label: edge.label.clone().filter(|label| !label.trim().is_empty()),
                dashed: edge.dashed,
                path: route.path,
                label_at: route.label_at,
                curve: route.curve,
            }
        })
        .collect();
    (
        Layout {
            width: width.ceil() as u32,
            height: height.ceil() as u32,
            direction: spec.direction,
            nodes,
            edges: placed_edges,
        },
        blocked,
    )
}

/// The first of two edges between the same pair of nodes takes one side and its label the near end; the second takes the other, and both labels sit near their own start so they do not meet.
fn lane_of(edges: &[(usize, usize)], e: usize) -> Lane {
    let (a, b) = edges[e];
    match (0..edges.len()).find(|&other| other != e && edges[other] == (b, a)) {
        Some(other) if e < other => Lane {
            offset: -LANE_OFFSET,
            label_at: 0.3,
        },
        Some(_) => Lane {
            offset: LANE_OFFSET,
            label_at: 0.3,
        },
        None => SINGLE_LANE,
    }
}

/// Edges that close a cycle in a depth-first walk from the nodes in the order given; they are laid out reversed.
fn back_edges(count: usize, edges: &[(usize, usize)]) -> Vec<bool> {
    #[derive(Clone, Copy, PartialEq)]
    enum Mark {
        Unseen,
        Open,
        Done,
    }
    fn visit(v: usize, edges: &[(usize, usize)], marks: &mut [Mark], back: &mut [bool]) {
        marks[v] = Mark::Open;
        for (e, &(a, b)) in edges.iter().enumerate() {
            if a != v {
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
fn assign_layers(count: usize, edges: &[(usize, usize)]) -> Vec<usize> {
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

fn gap(a: &Vertex, b: &Vertex) -> f64 {
    if a.real.is_none() || b.real.is_none() {
        BYPASS_GAP
    } else {
        NODE_GAP
    }
}

/// Positions across the layers' axis: packed, then pulled towards the average of the neighbours without breaking the order.
fn place_across(
    vertices: &[Vertex],
    order: &[Vec<usize>],
    up: &[Vec<usize>],
    dn: &[Vec<usize>],
) -> Vec<f64> {
    let mut across = vec![0.0; vertices.len()];
    for layer in order {
        let mut cursor = 0.0;
        for (i, &v) in layer.iter().enumerate() {
            if i > 0 {
                cursor += gap(&vertices[layer[i - 1]], &vertices[v])
                    + (vertices[layer[i - 1]].across + vertices[v].across) / 2.0;
            }
            across[v] = cursor;
        }
        let middle = layer.last().map_or(0.0, |&last| across[last]) / 2.0;
        for &v in layer {
            across[v] -= middle;
        }
    }
    for round in 0..PLACEMENT_ROUNDS {
        let downward = round % 2 == 0;
        let layers: Vec<usize> = if downward {
            (1..order.len()).collect()
        } else {
            (0..order.len().saturating_sub(1)).rev().collect()
        };
        for layer in layers {
            let members = &order[layer];
            let wanted: Vec<f64> = members
                .iter()
                .map(|&v| {
                    let neighbours = if downward { &up[v] } else { &dn[v] };
                    if neighbours.is_empty() {
                        across[v]
                    } else {
                        neighbours.iter().map(|&n| across[n]).sum::<f64>() / neighbours.len() as f64
                    }
                })
                .collect();
            let mut previous: Option<usize> = None;
            for (i, &v) in members.iter().enumerate() {
                let floor = previous.map_or(f64::NEG_INFINITY, |p| {
                    across[p]
                        + gap(&vertices[p], &vertices[v])
                        + (vertices[p].across + vertices[v].across) / 2.0
                });
                across[v] = wanted[i].max(floor);
                previous = Some(v);
            }
        }
    }
    across
}

/// Where each layer starts along the layers' axis and how thick it is.
fn place_along(
    vertices: &[Vertex],
    order: &[Vec<usize>],
    chains: &[Option<Vec<usize>>],
    spec: &Spec,
    layers: usize,
) -> (Vec<f64>, Vec<f64>) {
    let thickness: Vec<f64> = (0..layers)
        .map(|layer| {
            order[layer]
                .iter()
                .map(|&v| vertices[v].along)
                .fold(0.0, f64::max)
        })
        .collect();
    let mut labelled = vec![false; layers];
    for (e, edge) in spec.edges.iter().enumerate() {
        if edge
            .label
            .as_deref()
            .is_some_and(|label| !label.trim().is_empty())
        {
            for pair in chains[e].iter().flat_map(|chain| chain.windows(2)) {
                labelled[vertices[pair[0]].layer] = true;
            }
        }
    }
    let mut starts = Vec::with_capacity(layers);
    let mut cursor = 0.0;
    for layer in 0..layers {
        starts.push(cursor);
        cursor += thickness[layer] + LAYER_GAP + if labelled[layer] { LABEL_ROOM } else { 0.0 };
    }
    (starts, thickness)
}

fn bounds(nodes: &[PlacedNode], points: &[Vec<(f64, f64)>]) -> (f64, f64, f64, f64) {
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
    for point in points.iter().flatten() {
        include(point.0, point.1, point.0, point.1);
    }
    found
}

#[derive(Clone)]
struct Route {
    path: String,
    curve: Vec<(f64, f64)>,
    label_at: (f64, f64),
}

/// How far a returning edge swings out past the nodes, and the edge's route; indexed like the spec's edges.
struct Return {
    route: Route,
    depth: f64,
}

const RETURN_DROP: f64 = 30.0;
const RETURN_STEP: f64 = 24.0;

fn rounded(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

/// Points along a cubic curve, leaving out the ends (a pixel or two inside the node it leaves or reaches, which is not a hit).
fn sample_cubic(p0: (f64, f64), c1: (f64, f64), c2: (f64, f64), p1: (f64, f64)) -> Vec<(f64, f64)> {
    (1..=11)
        .map(|step| {
            let t = f64::from(step) / 12.0;
            let u = 1.0 - t;
            let at = |a: f64, b: f64, c: f64, d: f64| {
                u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d
            };
            (at(p0.0, c1.0, c2.0, p1.0), at(p0.1, c1.1, c2.1, p1.1))
        })
        .collect()
}

/// Edges that run against the layers go round the outside: out of one node's underside (its right side when the layers run down),
/// along beneath all the nodes and up into the other's. Wider spans swing further out so that nested returns do not cross.
fn returns_route(
    nodes: &[PlacedNode],
    edges: &[(usize, usize)],
    back: &[bool],
    down: bool,
) -> Vec<Return> {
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
    let mut out: Vec<Option<Return>> = (0..edges.len()).map(|_| None).collect();
    for (rank, &e) in ranked.iter().enumerate() {
        let (from, to) = (anchor(&nodes[edges[e].0]), anchor(&nodes[edges[e].1]));
        let swing = RETURN_DROP + RETURN_STEP * rank as f64;
        // A cubic with both controls `k` out reaches three quarters of `k`, so ask for four thirds of the swing past the node's side.
        let out_to = reach + swing;
        let (c1, c2, label_at) = if down {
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
        let path = format!(
            "M{} {} C{} {} {} {} {} {}",
            rounded(from.0),
            rounded(from.1),
            rounded(c1.0),
            rounded(c1.1),
            rounded(c2.0),
            rounded(c2.1),
            rounded(to.0),
            rounded(to.1)
        );
        let curve = sample_cubic(from, c1, c2, to);
        out[e] = Some(Return {
            route: Route {
                path,
                curve,
                label_at,
            },
            depth: swing + 8.0,
        });
    }
    out.into_iter()
        .map(|returned| {
            returned.unwrap_or_else(|| Return {
                route: Route {
                    path: String::new(),
                    curve: Vec::new(),
                    label_at: (0.0, 0.0),
                },
                depth: 0.0,
            })
        })
        .collect()
}

/// Where a line sits when another joins the same two nodes the other way: beside it, with its label further along.
#[derive(Clone, Copy)]
struct Lane {
    offset: f64,
    label_at: f64,
}

const SINGLE_LANE: Lane = Lane {
    offset: 0.0,
    label_at: 0.5,
};
const LANE_OFFSET: f64 = 9.0;

/// A smooth line from one node's edge to the other's, through the stand-in points of a long edge.
fn route(
    from: &PlacedNode,
    to: &PlacedNode,
    through: &[(f64, f64)],
    down: bool,
    lane: Lane,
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
    for point in &mut points {
        if down {
            point.0 += lane.offset;
        } else {
            point.1 += lane.offset;
        }
    }
    let mut path = format!("M{} {}", rounded(points[0].0), rounded(points[0].1));
    let mut curve = Vec::new();
    for pair in points.windows(2) {
        let ((x0, y0), (x1, y1)) = (pair[0], pair[1]);
        let (c1, c2) = if down {
            let dy = (y1 - y0) / 2.0;
            ((x0, y0 + dy), (x1, y1 - dy))
        } else {
            let dx = (x1 - x0) / 2.0;
            ((x0 + dx, y0), (x1 - dx, y1))
        };
        path.push_str(&format!(
            " C{} {} {} {} {} {}",
            rounded(c1.0),
            rounded(c1.1),
            rounded(c2.0),
            rounded(c2.1),
            rounded(x1),
            rounded(y1)
        ));
        curve.extend(sample_cubic((x0, y0), c1, c2, (x1, y1)));
    }
    let label_at = if points.len() == 2 {
        (
            points[0].0 + (points[1].0 - points[0].0) * lane.label_at,
            points[0].1 + (points[1].1 - points[0].1) * lane.label_at,
        )
    } else if points.len() % 2 == 1 {
        points[points.len() / 2]
    } else {
        let (a, b) = (points[points.len() / 2 - 1], points[points.len() / 2]);
        ((a.0 + b.0) / 2.0, (a.1 + b.1) / 2.0)
    };
    Route {
        path,
        curve,
        label_at,
    }
}
