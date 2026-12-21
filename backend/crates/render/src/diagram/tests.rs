use super::*;

fn spec(json: &str) -> Spec {
    serde_json::from_str(json).expect("spec")
}

const PIPELINE: &str = r#"{
  "title": "Producer feeds a queue",
  "nodes": [
    {"id": "producer", "label": "Producer", "tone": "acc"},
    {"id": "queue", "label": "Bounded queue", "tone": "fnc"},
    {"id": "consumer", "label": "Consumer", "tone": "grn"}
  ],
  "edges": [
    {"from": "producer", "to": "queue", "label": "push"},
    {"from": "queue", "to": "consumer", "label": "pop"}
  ]
}"#;

fn node<'a>(compiled: &'a Compiled, id: &str) -> &'a Placed {
    compiled
        .nodes
        .iter()
        .find(|node| node.id == id)
        .expect("node placed")
}

#[test]
fn a_pipeline_is_three_layers_left_to_right_with_named_parts() {
    let compiled = compile(&spec(PIPELINE)).expect("compiled");
    let (a, b, c) = (
        node(&compiled, "producer"),
        node(&compiled, "queue"),
        node(&compiled, "consumer"),
    );
    assert!(
        a.x + a.width < b.x && b.x + b.width < c.x,
        "layers run left to right"
    );
    assert!(
        (a.y - b.y).abs() < 1.0 && (b.y - c.y).abs() < 1.0,
        "a chain is one straight row"
    );
    assert_eq!(
        compiled.edges,
        ["edge-producer-queue", "edge-queue-consumer"]
    );
    for part in [
        "id=\"node-producer\"",
        "id=\"edge-queue-consumer\"",
        "stroke=\"var(--fnc)\"",
        "role=\"img\"",
        "aria-labelledby=\"svg-title\"",
        "marker-end=\"url(#arrow)\"",
    ] {
        assert!(compiled.svg.contains(part), "{part}\n{}", compiled.svg);
    }
    assert!(
        !compiled.svg.contains('#') || !compiled.svg.contains("fill=\"#"),
        "no raw colours"
    );
    let geometry: Vec<_> = compiled
        .problems
        .iter()
        .filter(|problem| !problem.message.contains("theme"))
        .collect();
    assert!(geometry.is_empty(), "{geometry:?}");
}

#[test]
fn the_same_spec_always_compiles_to_the_same_picture() {
    assert_eq!(
        compile(&spec(PIPELINE)).expect("a").svg,
        compile(&spec(PIPELINE)).expect("b").svg
    );
}

#[test]
fn direction_down_stacks_the_layers() {
    let mut down = spec(PIPELINE);
    down.direction = Direction::Down;
    let compiled = compile(&down).expect("compiled");
    let (a, c) = (node(&compiled, "producer"), node(&compiled, "consumer"));
    assert!(a.y + a.height < c.y);
    assert!(compiled.width < compiled.height + 200);
}

#[test]
fn a_long_edge_goes_round_the_node_between_instead_of_through_it() {
    let compiled = compile(&spec(
        r#"{"nodes":[{"id":"a","label":"A"},{"id":"b","label":"B"},{"id":"c","label":"C"}],
            "edges":[{"from":"a","to":"b"},{"from":"b","to":"c"},{"from":"a","to":"c","label":"skip"}]}"#,
    ))
    .expect("compiled");
    assert!(
        compiled
            .problems
            .iter()
            .all(|problem| !problem.message.contains("passes through")),
        "{:?}",
        compiled.problems
    );
    let (a, b, c) = (
        node(&compiled, "a"),
        node(&compiled, "b"),
        node(&compiled, "c"),
    );
    assert!(a.x < b.x && b.x < c.x);
    assert!(
        (a.y - c.y).abs() > 1.0 || (b.y - a.y).abs() > 1.0,
        "the skip edge makes room"
    );
}

#[test]
fn a_cycle_is_drawn_with_its_back_edge_and_every_node_placed_once() {
    let compiled = compile(&spec(
        r#"{"nodes":[{"id":"read","label":"Read"},{"id":"write","label":"Write"},{"id":"sync","label":"Sync"}],
            "edges":[{"from":"read","to":"write"},{"from":"write","to":"sync"},{"from":"sync","to":"read","dashed":true}]}"#,
    ))
    .expect("compiled");
    assert_eq!(compiled.nodes.len(), 3);
    assert_eq!(compiled.edges.len(), 3);
    assert!(compiled.svg.contains("stroke-dasharray=\"5 4\""));
}

#[test]
fn a_returning_edge_leaves_the_chain_straight_and_runs_below_every_node() {
    let compiled = compile(&spec(
        r#"{"nodes":[{"id":"a","label":"A"},{"id":"b","label":"B"},{"id":"c","label":"C"}],
            "edges":[{"from":"a","to":"b"},{"from":"b","to":"c"},{"from":"c","to":"a","label":"retry"}]}"#,
    ))
    .expect("compiled");
    let (a, b, c) = (
        node(&compiled, "a"),
        node(&compiled, "b"),
        node(&compiled, "c"),
    );
    assert!(
        (a.y - b.y).abs() < 1.0 && (b.y - c.y).abs() < 1.0,
        "the forward chain is one row"
    );
    let lowest_node = compiled
        .nodes
        .iter()
        .map(|node| node.y + node.height)
        .fold(0.0, f64::max);
    assert!(
        f64::from(compiled.height) > lowest_node + 30.0,
        "the picture makes room for the return"
    );
    assert!(
        compiled
            .problems
            .iter()
            .all(|problem| !problem.message.contains("passes through")
                && !problem.message.contains("overlaps")),
        "{:?}",
        compiled.problems
    );
}

#[test]
fn two_edges_between_the_same_nodes_run_side_by_side_with_labels_apart() {
    let compiled = compile(&spec(
        r#"{"direction":"down","nodes":[{"id":"cache","label":"Cache"},{"id":"database","label":"Database"}],
            "edges":[{"from":"cache","to":"database","label":"on a miss"},{"from":"database","to":"cache","label":"fill","dashed":true}]}"#,
    ))
    .expect("compiled");
    let starts: Vec<&str> = compiled
        .svg
        .lines()
        .filter(|line| line.contains("<path d=\"M") && line.contains("marker-end"))
        .filter_map(|line| line.split('"').nth(1))
        .collect();
    assert_eq!(starts.len(), 2);
    assert_ne!(
        starts[0].split_whitespace().next(),
        starts[1].split_whitespace().next(),
        "the two lines start at different x: {starts:?}"
    );
    assert!(
        compiled
            .problems
            .iter()
            .all(|problem| problem.message.contains("theme")),
        "{:?}",
        compiled.problems
    );
}

#[test]
fn a_fan_out_puts_the_branches_in_one_layer_without_overlap() {
    let compiled = compile(&spec(
        r#"{"nodes":[{"id":"api","label":"API"},{"id":"db","label":"Database"},{"id":"cache","label":"Cache"},{"id":"queue","label":"Queue"}],
            "edges":[{"from":"api","to":"db"},{"from":"api","to":"cache"},{"from":"api","to":"queue"}]}"#,
    ))
    .expect("compiled");
    let layer: Vec<&Placed> = ["db", "cache", "queue"]
        .iter()
        .map(|id| node(&compiled, id))
        .collect();
    assert!(layer.iter().all(|n| (n.x - layer[0].x).abs() < 1.0));
    let mut tops: Vec<f64> = layer.iter().map(|n| n.y).collect();
    tops.sort_by(f64::total_cmp);
    assert!(
        tops.windows(2).all(|pair| pair[1] - pair[0] >= 40.0),
        "{tops:?}"
    );
}

#[test]
fn a_spec_that_is_wrong_says_everything_wrong_with_it_at_once() {
    let error = compile(&spec(
        r#"{"nodes":[{"id":"A b","label":""},{"id":"x","label":"X"},{"id":"x","label":"X"}],"edges":[{"from":"x","to":"ghost"},{"from":"x","to":"x"}]}"#,
    ))
    .expect_err("refused");
    let text = error.to_string();
    for fragment in [
        "`A b` must be lower-case",
        "label of `A b`",
        "`x` is used twice",
        "`ghost` that does not exist",
        "`x` cannot point at itself",
    ] {
        assert!(text.contains(fragment), "{fragment} missing from: {text}");
    }
    assert!(compile(&spec(r#"{"nodes":[]}"#)).is_err());
}

#[test]
fn a_wide_chain_is_reported_with_the_fix_and_a_faint_theme_outline_is_named() {
    let nodes: Vec<String> = (0..8)
        .map(|i| format!(r#"{{"id":"n{i}","label":"Node number {i}","tone":"warn"}}"#))
        .collect();
    let edges: Vec<String> = (0..7)
        .map(|i| format!(r#"{{"from":"n{i}","to":"n{}"}}"#, i + 1))
        .collect();
    let compiled = compile(&spec(&format!(
        r#"{{"nodes":[{}],"edges":[{}]}}"#,
        nodes.join(","),
        edges.join(",")
    )))
    .expect("compiled");
    let messages: Vec<&str> = compiled
        .problems
        .iter()
        .map(|problem| problem.message.as_str())
        .collect();
    assert!(
        messages
            .iter()
            .any(|message| message.contains("try direction \"down\"")),
        "{messages:?}"
    );
    assert!(
        messages
            .iter()
            .any(|message| message.contains("warn outline is under 3:1")),
        "{messages:?}"
    );
}

#[test]
fn the_block_is_a_diagram_directive_with_its_caption_and_survives_the_svg_cleaner_unchanged() {
    let compiled = compile(&spec(PIPELINE)).expect("compiled");
    let block = block(&compiled, "Producer and consumer \"share\" a queue");
    assert!(block.starts_with(":::diagram \"Producer and consumer 'share' a queue\"\n<svg "));
    assert!(block.ends_with("</svg>\n:::"));
    assert!(!block.contains("\n\n"), "a blank line would end the block");
    let cleaned =
        crate::svg::clean(&compiled.svg, &crate::svg::Options::default()).expect("cleaned");
    assert_eq!(cleaned.svg, compiled.svg);
    assert!(cleaned.ids.is_empty());
}

mod fuzz {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// Any graph over a few nodes compiles without panicking, places every node inside the picture and names every edge.
        #[test]
        fn any_small_graph_compiles_inside_its_viewbox(count in 1usize..8, raw_edges in prop::collection::vec((0usize..8, 0usize..8), 0..14), down in any::<bool>()) {
            let nodes: Vec<NodeSpec> = (0..count).map(|i| NodeSpec { id: format!("n{i}"), label: format!("Node {i}"), tone: Tone::Acc }).collect();
            let edges: Vec<EdgeSpec> = raw_edges.into_iter().filter(|(a, b)| a != b && *a < count && *b < count).map(|(a, b)| EdgeSpec { from: format!("n{a}"), to: format!("n{b}"), label: None, dashed: false }).collect();
            let spec = Spec { direction: if down { Direction::Down } else { Direction::Right }, title: None, desc: None, nodes, edges };
            let compiled = compile(&spec).expect("valid by construction");
            prop_assert_eq!(compiled.edges.len(), spec.edges.len());
            for placed in &compiled.nodes {
                prop_assert!(placed.x >= 0.0 && placed.y >= 0.0);
                prop_assert!(placed.x + placed.width <= f64::from(compiled.width) && placed.y + placed.height <= f64::from(compiled.height));
            }
        }
    }
}
