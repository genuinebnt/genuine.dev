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

/// What a sequence of messages becomes: one box that asks several others, each of which answers.
const ASKS_AND_ANSWERS: &str = r#"{"nodes":[{"id":"stub","label":"Stub"},{"id":"resolver","label":"Recursive resolver"},{"id":"root","label":"Root server"},{"id":"tld","label":"com server"},{"id":"auth","label":"example.com server"}],
    "edges":[{"from":"stub","to":"resolver","label":"A www.example.com (RD=1)"},{"from":"resolver","to":"root","label":"where is com?"},{"from":"root","to":"resolver","label":"referral: com NS"},
        {"from":"resolver","to":"tld","label":"where is example.com?"},{"from":"tld","to":"resolver","label":"referral: example.com NS"},{"from":"resolver","to":"auth","label":"A www.example.com"},{"from":"auth","to":"resolver","label":"authoritative answer (AA=1)"}]}"#;

#[test]
fn words_on_arrows_that_go_both_ways_stay_apart() {
    for direction in [Direction::Right, Direction::Down] {
        let asked = Spec {
            direction,
            ..spec(ASKS_AND_ANSWERS)
        };
        let drawn = draw(&asked).expect("drawn");
        for compiled in std::iter::once(&drawn.wide).chain(&drawn.narrow) {
            let over: Vec<&Problem> = compiled
                .problems
                .iter()
                .filter(|problem| problem.message.contains("overlap"))
                .collect();
            assert!(over.is_empty(), "{direction:?}: {over:?}");
        }
    }
}

#[test]
fn a_drawing_a_little_too_wide_is_drawn_closer_before_it_is_turned() {
    let compiled = compile(&spec(ASKS_AND_ANSWERS)).expect("compiled");
    assert!(compiled.width <= COLUMN_WIDTH, "{}", compiled.width);
    assert!(node(&compiled, "stub").x < node(&compiled, "resolver").x);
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
    ] {
        assert!(text.contains(fragment), "{fragment} missing from: {text}");
    }
    assert!(compile(&spec(r#"{"nodes":[]}"#)).is_err());
}

#[test]
fn a_wide_chain_is_drawn_downwards_and_a_faint_theme_outline_is_named() {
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
        compiled.width <= 720 && compiled.height > compiled.width,
        "{} x {}",
        compiled.width,
        compiled.height
    );
    assert!(
        messages
            .iter()
            .any(|message| message.contains("warn outline is under 3:1")),
        "{messages:?}"
    );
}

#[test]
fn the_block_keeps_the_boxes_and_arrows_and_not_the_picture() {
    let mut spec = spec(PIPELINE);
    spec.title = Some("Producer and consumer \"share\" a queue".to_owned());
    spec.desc = Some("One side pushes,\n\nthe other pops.".to_owned());
    assert_eq!(
        recipe::block(&spec),
        ":::flow \"Producer and consumer 'share' a queue\"\n@about One side pushes, the other pops.\nproducer: Producer\nqueue fnc: Bounded queue\nconsumer grn: Consumer\nproducer -> queue: push\nqueue -> consumer: pop\n:::"
    );
}

#[test]
fn a_drawing_survives_the_svg_cleaner_unchanged() {
    let compiled = compile(&spec(PIPELINE)).expect("compiled");
    let cleaned =
        crate::svg::clean(&compiled.svg, &crate::svg::Options::default()).expect("cleaned");
    assert_eq!(cleaned.svg, compiled.svg);
    assert!(cleaned.ids.is_empty());
}

#[test]
fn every_line_of_a_recipe_that_cannot_be_read_is_named_at_once() {
    let problems = recipe::parse(
        "x",
        "api: API\napi\nqueue pink: Queue\n@colour red\na b c: Label",
    )
    .unwrap_err();
    assert_eq!(problems.len(), 4, "{problems:?}");
    assert!(problems[0].contains("neither a box"));
    assert!(problems[1].contains("`pink`"));
    assert!(problems[2].contains("`@colour red`"));
}

#[test]
fn a_label_may_hold_colons_and_arrows() {
    let read = recipe::parse("x", "a: std::sync -> Arc\nb: B\na --> b: full: 429").unwrap();
    assert_eq!(read.nodes[0].label, "std::sync -> Arc");
    assert_eq!(read.edges[0].label.as_deref(), Some("full: 429"));
    assert!(read.edges[0].dashed);
}

const JOBS: &str = ":::flow \"How a job runs\"\n@about The API queues a job and a worker takes it.\napi fnc: API\nqueue: Job queue\nworker vio: Worker\ndb grn: Postgres\napi -> queue: push\nqueue -> worker: take\nworker -> db: result\n:::";

fn rendered(markdown: &str) -> crate::Rendered {
    use crate::Renderer as _;
    crate::MarkdownRenderer::new().render(markdown, &crate::NoLinkTargets)
}

#[test]
fn a_wide_drawing_brings_a_phone_layout_and_no_id_is_used_twice() {
    let out = rendered(&format!("{JOBS}\n\n:::flow \"Small\"\na: A\n:::"));
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    assert!(out.html.contains(r#"class="fig-strip flow-wide""#));
    assert!(out.html.contains(r#"class="fig-strip flow-tall""#));
    assert!(out.html.contains(r#"class="fig-strip flow-only""#));
    let ids: Vec<&str> = out
        .html
        .split(" id=\"")
        .skip(1)
        .filter_map(|rest| rest.split('"').next())
        .collect();
    let distinct: std::collections::HashSet<&&str> = ids.iter().collect();
    assert_eq!(ids.len(), distinct.len(), "{ids:?}");
    assert_eq!(out.html.matches(r#"data-part="node-worker""#).count(), 2);
}

#[test]
fn a_drawing_with_an_arrow_to_nowhere_says_so_and_draws_nothing() {
    let out = rendered(":::flow \"X\"\na: A\na -> b\n:::");
    assert!(!out.html.contains("<svg"));
    assert!(
        out.diagnostics[0]
            .message
            .contains("`b` that does not exist")
    );
}

#[test]
fn a_feed_gets_the_arrows_as_words() {
    let plain = crate::fallback::plain_markdown(JOBS);
    assert!(plain.starts_with("**How a job runs**\n\nThe API queues a job"));
    assert!(plain.contains("- Worker → Postgres (result)"));
}

fn jobs() -> Spec {
    recipe::from_markdown(JOBS).expect("read")
}

#[test]
fn a_block_reads_back_as_the_drawing_that_wrote_it() {
    assert_eq!(recipe::block(&jobs()), JOBS);
}

fn edits(json: &str) -> Vec<edit::Edit> {
    serde_json::from_str(json).expect("edits")
}

#[test]
fn an_arrow_listed_before_its_box_still_lands_and_names_the_parts_it_made() {
    let (after, outcomes) = edit::apply(
        &jobs(),
        &edits(
            r#"[{"do":"connect","from":"worker","to":"dead","label":"after 3 tries","dashed":true},
            {"do":"add","id":"dead","label":"Dead letters","tone":"bad"},
            {"do":"connect","from":"worker","to":"queue","label":"retry"},
            {"do":"connect","from":"queue","to":"worker","label":"again"}]"#,
        ),
    );
    let made = |id: &str| edit::Outcome::Done(vec![id.to_owned()]);
    assert_eq!(
        outcomes,
        [
            made("edge-worker-dead"),
            made("node-dead"),
            made("edge-worker-queue"),
            made("edge-queue-worker-2")
        ]
    );
    assert_eq!(compile(&after).expect("draws").nodes.len(), 5);
}

#[test]
fn an_edit_that_does_not_fit_is_refused_and_leaves_the_rest_as_it_was() {
    let before = jobs();
    let (after, outcomes) = edit::apply(
        &before,
        &edits(
            r#"[{"do":"rename","id":"cache","label":"Cache"},{"do":"add","id":"api","label":"API"},
            {"do":"connect","from":"api","to":"queue","label":"push"},{"do":"disconnect","from":"db","to":"api"}]"#,
        ),
    );
    assert_eq!(after, before);
    assert!(
        outcomes
            .iter()
            .all(|outcome| matches!(outcome, edit::Outcome::Refused(_)))
    );
}

#[test]
fn removing_a_box_takes_its_arrows_with_it() {
    let (after, _) = edit::apply(&jobs(), &edits(r#"[{"do":"remove","id":"queue"}]"#));
    assert_eq!(after.nodes.len(), 3);
    assert_eq!(after.edges.len(), 1);
    assert!(compile(&after).is_ok());
}

fn geometry(compiled: &Compiled) -> Vec<&str> {
    compiled
        .problems
        .iter()
        .map(|problem| problem.message.as_str())
        .filter(|message| !message.contains("theme"))
        .collect()
}

#[test]
fn long_edge_labels_wrap_and_get_a_gap_wide_enough_to_be_read() {
    let compiled = compile(&spec(
        r#"{"nodes":[{"id":"follower","label":"Follower"},{"id":"candidate","label":"Candidate"},{"id":"leader","label":"Leader"}],
            "edges":[{"from":"follower","to":"candidate","label":"election timeout"},{"from":"candidate","to":"leader","label":"majority of votes"},
                     {"from":"candidate","to":"follower","label":"sees a newer term"},{"from":"leader","to":"follower","label":"sees a newer term"}]}"#,
    ))
    .expect("compiled");
    assert_eq!(geometry(&compiled), Vec::<&str>::new(), "{}", compiled.svg);
    assert!(
        compiled.svg.contains(">majority of</tspan>"),
        "{}",
        compiled.svg
    );
}

#[test]
fn a_label_beside_the_outermost_line_stays_inside_the_picture() {
    let compiled = compile(&spec(
        r#"{"direction":"down","nodes":[{"id":"c","label":"C"},{"id":"s","label":"S"}],
            "edges":[{"from":"c","to":"s","label":"ClientHello, keys"},{"from":"s","to":"c","label":"ServerFinished now"}]}"#,
    ))
    .expect("compiled");
    assert_eq!(geometry(&compiled), Vec::<&str>::new(), "{}", compiled.svg);
    for text in compiled.svg.split("<text ").skip(1) {
        let x: f64 = text
            .split('"')
            .nth(1)
            .and_then(|value| value.parse().ok())
            .expect("x");
        let widest = text
            .split_once('>')
            .and_then(|(_, rest)| rest.split_once("</text>"))
            .map_or("", |(words, _)| words)
            .split('<')
            .map(|piece| piece.rsplit('>').next().unwrap_or(piece).chars().count())
            .max()
            .unwrap_or(0) as f64
            * 6.6;
        assert!(
            x - widest / 2.0 >= 0.0 && x + widest / 2.0 <= f64::from(compiled.width),
            "{text}\n{}",
            compiled.svg
        );
    }
}

#[test]
fn a_node_may_point_at_itself_in_either_direction() {
    for direction in [Direction::Right, Direction::Down] {
        let mut looped = spec(
            r#"{"nodes":[{"id":"candidate","label":"Candidate"},{"id":"leader","label":"Leader"}],
                "edges":[{"from":"candidate","to":"candidate","label":"split vote"},{"from":"candidate","to":"leader","label":"wins"}]}"#,
        );
        looped.direction = direction;
        let compiled = compile(&looped).expect("compiled");
        assert!(compiled.svg.contains("id=\"edge-candidate-candidate\""));
        assert_eq!(geometry(&compiled), Vec::<&str>::new(), "{}", compiled.svg);
    }
}

#[test]
fn labels_on_lines_that_leave_one_node_together_stay_apart_in_either_direction() {
    for direction in [Direction::Right, Direction::Down] {
        let mut fan = spec(
            r#"{"nodes":[{"id":"lb","label":"Balancer"},{"id":"a","label":"Worker 1"},{"id":"b","label":"Worker 2"},{"id":"c","label":"Worker 3"},{"id":"d","label":"Worker 4"}],
                "edges":[{"from":"lb","to":"a","label":"round robin"},{"from":"lb","to":"b","label":"round robin"},{"from":"lb","to":"c","label":"round robin"},{"from":"lb","to":"d","label":"round robin"}]}"#,
        );
        fan.direction = direction;
        let compiled = compile(&fan).expect("compiled");
        assert_eq!(geometry(&compiled), Vec::<&str>::new(), "{}", compiled.svg);
    }
}

#[test]
fn a_node_where_lines_part_or_meet_sits_in_the_middle_of_them() {
    let compiled = compile(&spec(
        r#"{"direction":"down","nodes":[{"id":"client","label":"Client"},{"id":"lb","label":"Balancer"},{"id":"a","label":"A"},{"id":"b","label":"B"},{"id":"c","label":"C"},{"id":"q","label":"Queue"},{"id":"db","label":"Store"}],
            "edges":[{"from":"client","to":"lb"},{"from":"lb","to":"a"},{"from":"lb","to":"b"},{"from":"lb","to":"c"},{"from":"a","to":"q"},{"from":"b","to":"q"},{"from":"c","to":"q"},{"from":"q","to":"db"}]}"#,
    ))
    .expect("compiled");
    let centre = |id: &str| {
        let placed = node(&compiled, id);
        placed.x + placed.width / 2.0
    };
    for id in ["client", "lb", "q", "db"] {
        assert!(
            (centre(id) - centre("b")).abs() < 1.0,
            "{id} at {} and the middle branch at {}",
            centre(id),
            centre("b")
        );
    }
}

mod fuzz {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        /// Any graph over a few nodes compiles without panicking, places every node inside the picture and names every edge.
        #[test]
        fn any_small_graph_compiles_inside_its_viewbox(count in 1usize..8, raw_edges in prop::collection::vec((0usize..8, 0usize..8), 0..14), down in any::<bool>()) {
            let nodes: Vec<NodeSpec> = (0..count).map(|i| NodeSpec { id: format!("n{i}"), label: format!("Node {i}"), tone: Tone::Acc }).collect();
            let edges: Vec<EdgeSpec> = raw_edges.into_iter().filter(|(a, b)| *a < count && *b < count).map(|(a, b)| EdgeSpec { from: format!("n{a}"), to: format!("n{b}"), label: (a % 2 == 0).then(|| "a fairly long edge label".to_owned()), dashed: false }).collect();
            let spec = Spec { direction: if down { Direction::Down } else { Direction::Right }, title: None, desc: None, nodes, edges, groups: vec![], steps: vec![], follow: false };
            let compiled = compile(&spec).expect("valid by construction");
            prop_assert_eq!(compiled.edges.len(), spec.edges.len());
            for placed in &compiled.nodes {
                prop_assert!(placed.x >= 0.0 && placed.y >= 0.0);
                prop_assert!(placed.x + placed.width <= f64::from(compiled.width) && placed.y + placed.height <= f64::from(compiled.height));
            }
        }

        /// Whatever is joined to what, a box goes round its own nodes and nothing else, and no two boxes touch.
        #[test]
        fn a_box_round_boxes_holds_its_own_and_nothing_else(group_of in prop::collection::vec(0usize..5, 1..10), raw_edges in prop::collection::vec((0usize..10, 0usize..10), 0..16), down in any::<bool>()) {
            let count = group_of.len();
            let nodes: Vec<NodeSpec> = (0..count).map(|i| NodeSpec { id: format!("n{i}"), label: format!("Node {i}"), tone: Tone::Acc }).collect();
            let edges: Vec<EdgeSpec> = raw_edges.into_iter().filter(|(a, b)| *a < count && *b < count).map(|(a, b)| EdgeSpec { from: format!("n{a}"), to: format!("n{b}"), label: (a % 2 == 0).then(|| "sends it".to_owned()), dashed: false }).collect();
            let groups: Vec<GroupSpec> = (1..5).map(|g| GroupSpec { name: format!("Machine number {g}"), around: (0..count).filter(|&i| group_of[i] == g).map(|i| format!("n{i}")).collect() }).filter(|group| !group.around.is_empty()).collect();
            let spec = Spec { direction: if down { Direction::Down } else { Direction::Right }, title: None, desc: None, nodes, edges, groups, steps: vec![], follow: false };
            for metrics in [&ROOMY, &STACKED] {
                let placed = layout::layout(&spec, metrics);
                for (at, group) in placed.groups.iter().enumerate() {
                    prop_assert!(group.area.left >= 0.0 && group.area.top >= 0.0 && group.area.right <= f64::from(placed.width) && group.area.bottom <= f64::from(placed.height));
                    for (index, node) in placed.nodes.iter().enumerate() {
                        let area = node.area();
                        if group.members.contains(&index) {
                            prop_assert!(area.left > group.area.left && area.right < group.area.right && area.top > group.area.top && area.bottom < group.area.bottom, "{} sticks out of {}", node.id, group.name);
                        } else {
                            prop_assert!(!group.area.overlaps(&area), "{} is inside {}", node.id, group.name);
                        }
                        prop_assert!(!group.name_area().overlaps(&area), "{} is over the name of {}", node.id, group.name);
                    }
                    for other in &placed.groups[at + 1..] {
                        prop_assert!(!group.area.overlaps(&other.area), "{} touches {}", group.name, other.name);
                    }
                }
                for (at, node) in placed.nodes.iter().enumerate() {
                    for other in &placed.nodes[at + 1..] {
                        prop_assert!(!node.area().overlaps(&other.area()), "{} is over {}", node.id, other.id);
                    }
                }
            }
        }
    }
}

const TOLD: &str = "api: API\nqueue: Queue\nworker: Worker\napi -> queue: push\nqueue -> worker: take\nworker --> queue: retry\n@step api, api -> queue: The API pushes a job.\n@step worker, worker -> queue: A failed job goes back.";

#[test]
fn steps_are_read_written_back_and_played_on_the_one_drawing() {
    let read = recipe::parse("How it runs", TOLD).expect("read");
    assert_eq!(recipe::write(&read), TOLD);
    let html = rendered(&recipe::block(&read)).html;
    assert!(
        html.contains(r#"data-lights="node-api edge-api-queue""#),
        "{html}"
    );
    assert!(
        html.contains(r#"data-lights="node-worker edge-worker-queue""#),
        "a dashed arrow is named like any other: {html}"
    );
    assert_eq!(html.matches("data-figure").count(), 1);
}

#[test]
fn a_step_that_lights_something_not_drawn_is_named() {
    let mut read = recipe::parse("x", TOLD).expect("read");
    read.steps[0].parts.push("api -> worker".to_owned());
    let problems = compile(&read).expect_err("refused").problems;
    assert_eq!(
        problems,
        ["step 1 names `api -> worker`, which is not in the drawing"]
    );
}

#[test]
fn taking_a_box_out_takes_it_out_of_the_steps() {
    let read = recipe::parse("x", TOLD).expect("read");
    let (after, _) = edit::apply(
        &read,
        &[edit::Edit::Remove {
            id: "worker".to_owned(),
        }],
    );
    assert_eq!(after.steps.len(), 1);
    assert!(compile(&after).is_ok());
}

/// The board's own drawing (docs/redesign/DrawingAndMedia.html).
const LIFE: &str = ":::flow \"The life of a job\" follow\n@about A pending job is claimed by a worker and ends as done or failed, or goes back to pending.\npending dim: pending\nclaimed vio: claimed\ndone grn: done\nfailed bad: failed\npending -> claimed: claim\nclaimed -> done: success\nclaimed -> failed: 5 tries\nclaimed --> pending: try again\n@step pending: A job starts as a row that nobody owns. It is **pending**.\n@step pending, claimed, pending -> claimed: A worker asks for the oldest pending row.\n:::";

#[test]
fn a_drawing_that_follows_its_text_is_read_as_paragraphs_and_names_what_each_lights() {
    let out = rendered(LIFE);
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    for part in [
        r#"<div class="along"><div class="al-stage"><figure class="diagram-wrap flow" data-figure>"#,
        r#"<p class="al-step" data-lights="node-pending">A job starts as a row that nobody owns. It is <strong>pending</strong>.</p>"#,
        r#"data-lights="node-pending node-claimed edge-pending-claimed""#,
    ] {
        assert!(out.html.contains(part), "{part}\n{}", out.html);
    }
    assert!(!out.html.contains("pl-play"));
    assert_eq!(
        recipe::block(&recipe::from_markdown(LIFE).expect("read")),
        LIFE
    );
}

#[test]
fn on_a_phone_it_stays_low_and_keeps_only_the_words_that_go_round_the_outside() {
    let drawn = draw(&recipe::from_markdown(LIFE).expect("read")).expect("draws");
    let narrow = drawn.narrow.expect("a layout for a phone");
    assert!(
        narrow.width <= PHONE_WIDTH && narrow.height <= 160,
        "{} by {}",
        narrow.width,
        narrow.height
    );
    assert_eq!(geometry(&narrow), [""; 0]);
    assert!(narrow.svg.contains("try again") && !narrow.svg.contains("5 tries"));
}

#[test]
fn a_long_chain_that_follows_its_text_is_never_so_tall_that_it_hides_it() {
    let names = ["client", "gateway", "queue", "worker", "store", "report"];
    let boxes: String = names
        .iter()
        .map(|name| format!("{name}: {name}\n"))
        .collect();
    let arrows: String = names
        .windows(2)
        .map(|pair| format!("{} -> {}: hands on\n", pair[0], pair[1]))
        .collect();
    let block = format!(":::flow \"A chain\" follow\n{boxes}{arrows}@step client: It starts.\n:::");
    let drawn = draw(&recipe::from_markdown(&block).expect("read")).expect("draws");
    assert!(drawn.wide.height < 200, "{}", drawn.wide.height);
    assert!(drawn.narrow.is_none(), "it moves sideways instead");
}

#[test]
fn long_steps_are_warned_about_only_where_they_are_played() {
    let long = "word ".repeat(40);
    let block = LIFE.replace("A worker asks for the oldest pending row.", long.trim());
    let warned = |block: &str| {
        let compiled = compile(&recipe::from_markdown(block).expect("read")).expect("draws");
        geometry(&compiled)
            .iter()
            .any(|message| message.contains("step 2"))
    };
    assert!(!warned(&block));
    assert!(warned(&block.replace("\" follow", "\"")));
}

/// The board's own drawing (docs/redesign/DrawingAndMedia.html).
const MACHINES: &str = ":::flow \"Who runs what\"\n@about The site puts jobs in Postgres. Two workers on one machine take them and write what they did.\nsite fnc: Site\njobs: jobs\nhistory: history\none vio: worker 1\ntwo vio: worker 2\n@box Postgres: jobs, history\n@box Worker machine: one, two\nsite -> jobs: add\njobs -> one: take\njobs -> two\ntwo -> history: done\n@step two, two -> history: A worker writes what it did.\n:::";

#[test]
fn a_box_round_boxes_is_drawn_behind_them_with_its_name_and_lights_with_them() {
    let read = recipe::from_markdown(MACHINES).expect("read");
    assert_eq!(recipe::block(&read), MACHINES);
    let drawn = draw(&read).expect("draws");
    let narrow = drawn.narrow.as_ref().expect("a layout for phones");
    assert!(narrow.width <= PHONE_WIDTH, "{} wide", narrow.width);
    for one in [&drawn.wide, narrow] {
        let at = |part: &str| one.svg.find(part).unwrap_or_else(|| panic!("{part}"));
        assert!(at("id=\"box-worker-machine\"") < at("id=\"edge-site-jobs\""));
        assert!(one.svg.contains(">Worker machine</text>"));
        assert_eq!(geometry(one), Vec::<&str>::new(), "{}", one.svg);
    }
    // What comes back to a box does not push it along: both tables stay side by side.
    assert_eq!(node(narrow, "jobs").y, node(narrow, "history").y);
    let html = rendered(MACHINES).html;
    assert!(
        html.contains(r#"data-lights="node-two edge-two-history box-worker-machine""#),
        "{html}"
    );
}

#[test]
fn a_box_that_cannot_be_drawn_says_why() {
    let read = recipe::parse(
        "x",
        "a: A\nb: B\n@box One: a, b\n@box one: a\n@box Two: c\n@box Three:",
    )
    .expect("read");
    assert_eq!(
        compile(&read).expect_err("refused").problems,
        [
            "there are two `@box` lines named `one`",
            "`a` is named twice in `@box` lines; a box can be inside one other box only",
            "`@box Two` names `c`, which is not in the drawing",
            "`@box Three` has nothing in it",
        ]
    );
}

#[test]
fn a_box_round_boxes_is_added_moved_and_taken_away_by_name() {
    let read = recipe::from_markdown(MACHINES).expect("read");
    let around = |ids: &[&str]| ids.iter().map(|id| (*id).to_owned()).collect::<Vec<_>>();
    let (after, outcomes) = edit::apply(
        &read,
        &[
            edit::Edit::Box {
                name: "Browser".to_owned(),
                around: around(&["site"]),
            },
            edit::Edit::Box {
                name: "Second machine".to_owned(),
                around: around(&["two"]),
            },
            edit::Edit::Unbox {
                name: "postgres".to_owned(),
            },
            edit::Edit::Unbox {
                name: "Nowhere".to_owned(),
            },
        ],
    );
    let written: Vec<(&str, &[String])> = after
        .groups
        .iter()
        .map(|group| (group.name.as_str(), group.around.as_slice()))
        .collect();
    assert_eq!(
        written,
        [
            ("Worker machine", around(&["one"]).as_slice()),
            ("Browser", around(&["site"]).as_slice()),
            ("Second machine", around(&["two"]).as_slice()),
        ]
    );
    assert_eq!(
        outcomes[0],
        edit::Outcome::Done(vec!["box-browser".to_owned()])
    );
    assert!(matches!(&outcomes[3], edit::Outcome::Refused(why) if why.contains("Nowhere")));
    let (without, _) = edit::apply(
        &after,
        &[edit::Edit::Remove {
            id: "one".to_owned(),
        }],
    );
    assert_eq!(without.groups.len(), 2, "a box with nothing in it goes too");
}

#[test]
fn an_arrow_that_runs_through_the_words_of_another_is_drawn_under_them() {
    let workers = "w1: Worker 1\nw2: Worker 2\nw3: Worker 3\nr1: Row 1\nr2: Row 2\nr3: Row 3\n@box Jobs table: r1, r2, r3\n\
        w1 -> r1: locks\nw2 --> r1: skips\nw2 -> r2: locks\nw3 --> r1: skips\nw3 --> r2: skips\nw3 -> r3: locks";
    let spec = recipe::parse("Who locks what", workers).expect("a recipe");
    let drawn = compile(&spec).expect("compiled").svg;
    let drawn_at = |id: &str| drawn.find(&format!("<g id=\"{id}\">")).expect(id);

    assert!(drawn_at("edge-w3-r1") < drawn_at("edge-w2-r2"), "{drawn}");
}

#[test]
fn words_on_arrows_that_would_touch_are_moved_apart() {
    let mail = "web: Web server\ndb: Postgres\nbroker: Broker\nworker: Worker\nmail: Email\ndead: Dead letter queue\n\
        web -> db: save booking\nweb -> broker: reminder due\nbroker -> worker: pick up\nworker -> mail: send\n\
        worker --> broker: retry later\nbroker --> dead: fifth failure";
    let drawn =
        draw(&recipe::parse("How a reminder goes out", mail).expect("a recipe")).expect("draws");

    for one in std::iter::once(&drawn.wide).chain(&drawn.narrow) {
        let touching: Vec<_> = one
            .problems
            .iter()
            .filter(|problem| problem.message.contains("overlap"))
            .collect();
        assert!(touching.is_empty(), "{touching:?}\n{}", one.svg);
    }
}

const POLLED_TWICE: &str = r#"{
  "nodes": [{"id": "exec", "label": "Executor"}, {"id": "task", "label": "Task"}, {"id": "waker", "label": "Waker"}],
  "edges": [
    {"from": "exec", "to": "task", "label": "poll with a Context"},
    {"from": "exec", "to": "task", "label": "poll again"},
    {"from": "task", "to": "waker", "label": "register"}
  ]
}"#;

/// Words apart, and no line that runs over another in the middle of the gap.
fn reads_apart(json: &str, direction: Direction) {
    let mut told = spec(json);
    told.direction = direction;
    let placed = layout::layout(&told, &layout::ROOMY);
    let problems: Vec<_> = verify::verify(&told, &placed)
        .into_iter()
        .filter(|problem| problem.message.contains("overlap") || problem.message.contains("passes"))
        .collect();
    assert!(problems.is_empty(), "{direction:?}: {problems:?}");
    for (at, edge) in placed.edges.iter().enumerate() {
        for other in &placed.edges[at + 1..] {
            let middle = |edge: &layout::PlacedEdge| edge.curve[edge.curve.len() / 2];
            let (a, b) = (middle(edge), middle(other));
            assert!(
                (a.0 - b.0).hypot(a.1 - b.1) >= 12.0,
                "{direction:?}: {} runs over {}",
                edge.id,
                other.id
            );
        }
    }
}

#[test]
fn two_arrows_that_point_the_same_way_between_two_boxes_are_two_lines() {
    for direction in [Direction::Right, Direction::Down] {
        reads_apart(POLLED_TWICE, direction);
    }
}

#[test]
fn each_of_three_arrows_between_two_boxes_has_its_own_words_on_it() {
    let three = POLLED_TWICE.replace(
        r#""from": "task", "to": "waker", "label": "register""#,
        r#""from": "exec", "to": "task", "label": "cancel"}, {"from": "task", "to": "waker", "label": "register""#,
    );
    for direction in [Direction::Right, Direction::Down] {
        reads_apart(&three, direction);
    }
}

#[test]
fn a_return_goes_round_the_words_of_the_returns_inside_it() {
    let told = spec(
        r#"{
  "nodes": [{"id": "exec", "label": "Executor"}, {"id": "future", "label": "Future"}, {"id": "driver", "label": "Driver thread"}],
  "edges": [
    {"from": "exec", "to": "future", "label": "poll with a Context"},
    {"from": "future", "to": "driver", "label": "leave a clone of the waker"},
    {"from": "future", "to": "exec", "label": "Pending; executor sleeps"},
    {"from": "driver", "to": "exec", "label": "deadline passes, then wake"},
    {"from": "future", "to": "exec", "label": "Ready with a value"}
  ]
}"#,
    );
    let placed = layout::layout(&told, &layout::ROOMY);
    for line in &placed.edges {
        for words in placed.edges.iter().filter(|edge| edge.id != line.id) {
            let area = verify::label_box(words);
            let runs_through = line
                .curve
                .iter()
                .any(|&(x, y)| area.left < x && x < area.right && area.top < y && y < area.bottom);
            assert!(
                !runs_through,
                "{} runs through the words of {}",
                line.id, words.id
            );
        }
    }
}
