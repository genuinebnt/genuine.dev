use super::*;

const DRAWING: &str = r#"<svg viewBox="0 0 400 120" xmlns="http://www.w3.org/2000/svg" role="img">
  <g id="node-producer"><rect x="10" y="40" width="100" height="40"/><text x="60" y="60">Producer</text></g>
  <g id="node-queue" transform="translate(150 0)"><rect x="0" y="40" width="100" height="40"/><text x="50" y="60">Queue</text></g>
  <path id="edge-producer-queue" d="M110 60H150" fill="none" stroke="var(--dim)"/>
  <circle id="part-token" cx="60" cy="60" r="6"/>
</svg>"#;

fn spec(json: &str) -> Spec {
    serde_json::from_str(json).expect("spec")
}

const STORY: &str = r#"{"steps":[
  {"do":"show","targets":["node-queue"],"caption":"A queue appears"},
  {"do":"move","targets":["part-token"],"dx":100,"caption":"The token moves in","easing":"spring"},
  {"do":"dim","targets":["node-producer"],"with_previous":true}
]}"#;

fn problems(json: &str) -> Vec<String> {
    compile(DRAWING, &spec(json)).expect_err("refused").problems
}

#[test]
fn frames_are_the_start_then_the_state_after_each_group_of_steps() {
    let compiled = compile(DRAWING, &spec(STORY)).expect("compiled");
    // The third step runs with the second, so it shares that frame.
    assert_eq!(compiled.frames.len(), 3);
    let queue = |frame: usize| {
        compiled.frames[frame]
            .svg
            .lines()
            .find(|line| line.contains("id=\"node-queue\""))
            .expect("queue")
            .trim()
            .to_owned()
    };
    assert!(
        queue(0).contains("opacity=\"0\""),
        "a part that is shown later starts hidden: {}",
        queue(0)
    );
    assert!(
        !queue(1).contains("opacity"),
        "and is as drawn once shown: {}",
        queue(1)
    );
    assert!(
        compiled.frames[2]
            .svg
            .contains("transform=\"translate(100 0)\"")
    );
    assert!(compiled.frames[2].svg.contains("opacity=\"0.35\""));
    assert_eq!(compiled.frames[1].caption, "A queue appears");
    assert_eq!(compiled.frames[2].caption, "The token moves in");
}

#[test]
fn a_move_keeps_the_parts_own_transform() {
    let compiled = compile(
        DRAWING,
        &spec(r#"{"steps":[{"do":"move","targets":["node-queue"],"dy":-20}]}"#),
    )
    .expect("compiled");
    assert!(
        compiled.frames[1]
            .svg
            .contains("transform=\"translate(0 -20) translate(150 0)\""),
        "{}",
        compiled.frames[1].svg
    );
}

#[test]
fn the_block_is_a_diagram_sequence_whose_frames_survive_cleaning_unchanged() {
    let compiled = compile(DRAWING, &spec(STORY)).expect("compiled");
    assert!(
        compiled
            .block
            .starts_with(":::diagram-sequence\n:::step \"Start\"\n<svg")
    );
    assert!(compiled.block.ends_with("\n:::\n:::"));
    for frame in &compiled.frames {
        let cleaned =
            crate::svg::clean(&frame.svg, &crate::svg::Options::default()).expect("clean");
        assert!(
            cleaned.svg.contains("opacity=") == frame.svg.contains("opacity="),
            "opacity is kept"
        );
        assert!(
            cleaned.svg.contains("translate(") == frame.svg.contains("translate("),
            "the offset is kept"
        );
    }
}

#[test]
fn steps_run_one_after_another_with_a_pause_and_together_when_asked() {
    let compiled = compile(DRAWING, &spec(STORY)).expect("compiled");
    let starts: Vec<(&str, u32)> = compiled
        .timeline
        .iter()
        .map(|tween| (tween.target.as_str(), tween.start_ms))
        .collect();
    assert_eq!(
        starts,
        [
            ("node-queue", 0),
            // The edge into it, which no step names, appears with it.
            ("edge-producer-queue", 0),
            ("part-token", 180 + HOLD_MS),
            ("node-producer", 180 + HOLD_MS)
        ]
    );
    assert_eq!(compiled.total_ms, 180 + HOLD_MS + 180);
    let token = &compiled.timeline[2];
    assert_eq!(
        (token.property, token.from.as_str(), token.to.as_str()),
        ("transform", "translate(0px, 0px)", "translate(100px, 0px)")
    );
    assert_eq!(token.easing, "cubic-bezier(0.34, 1.56, 0.64, 1)");
}

#[test]
fn the_css_uses_the_motion_tokens_holds_hidden_parts_and_ends_with_a_reduced_motion_block() {
    let css = compile(DRAWING, &spec(STORY)).expect("compiled").css;
    assert!(
        css.contains(
            "#node-queue { opacity: 0; animation: choreo-1 var(--dur) var(--ease) 0ms forwards; }"
        ),
        "{css}"
    );
    assert!(
        css.contains("choreo-3 var(--dur) var(--spring) 780ms forwards"),
        "{css}"
    );
    let reduced = css
        .split("@media (prefers-reduced-motion: reduce)")
        .nth(1)
        .expect("a reduced-motion block");
    assert!(
        reduced.contains(
            "#part-token { animation: none; opacity: 1; transform: translate(100px, 0px); }"
        ),
        "{reduced}"
    );
    assert!(!css.contains("infinite"));
}

#[test]
fn every_problem_is_listed_at_once_with_the_ids_that_exist() {
    let found = problems(
        r#"{"steps":[{"do":"show","targets":["node-cache"]},{"do":"move","targets":["node-queue"]},{"do":"hide","targets":[],"with_previous":false}]}"#,
    );
    assert!(
        found
            .iter()
            .any(|message| message.contains("`node-cache`") && message.contains("node-producer")),
        "{found:?}"
    );
    assert!(
        found
            .iter()
            .any(|message| message.contains("step 2 moves nothing")),
        "{found:?}"
    );
    assert!(
        found
            .iter()
            .any(|message| message.contains("step 3 must name")),
        "{found:?}"
    );
}

#[test]
fn too_many_steps_or_too_long_a_story_is_refused() {
    let many = format!(
        r#"{{"steps":[{}]}}"#,
        [r#"{"do":"dim","targets":["node-queue"]}"#; 13].join(",")
    );
    assert!(
        problems(&many)
            .iter()
            .any(|message| message.contains("at most 12 steps"))
    );
    let slow = format!(
        r#"{{"steps":[{}]}}"#,
        [r#"{"do":"dim","targets":["node-queue"],"speed":"slow"}"#; 12].join(",")
    );
    assert!(
        problems(&slow)
            .iter()
            .any(|message| message.contains("split them into two"))
    );
}

#[test]
fn a_part_that_fades_in_and_out_quickly_is_flagged_as_flashing() {
    let step = |action: &str| {
        format!(
            r#"{{"do":"{action}","targets":["node-queue"],"speed":"fast","with_previous":true}}"#
        )
    };
    let steps = ["hide", "show", "hide", "show"].map(step).join(",");
    let warned = compile(
        DRAWING,
        &spec(&format!(
            r#"{{"steps":[{{"do":"dim","targets":["node-queue"]}},{steps}]}}"#
        )),
    )
    .expect("compiled")
    .warnings;
    assert!(
        warned.iter().any(|message| message.contains("flashing")),
        "{warned:?}"
    );
}

#[test]
fn a_move_longer_than_the_drawing_is_flagged() {
    let warned = compile(
        DRAWING,
        &spec(r#"{"steps":[{"do":"move","targets":["part-token"],"dx":900}]}"#),
    )
    .expect("compiled")
    .warnings;
    assert!(
        warned.iter().any(|message| message.contains("long"))
            && warned
                .iter()
                .any(|message| message.contains("further than the drawing")),
        "{warned:?}"
    );
}

#[test]
fn text_that_is_not_an_svg_is_refused_with_words() {
    assert!(compile("<p>hello</p>", &spec(STORY)).is_err());
    assert!(
        compile("not xml at all", &spec(STORY))
            .expect_err("refused")
            .problems[0]
            .contains("could not be read")
    );
}

const LINKED: &str = r#"<svg viewBox="0 0 400 120" xmlns="http://www.w3.org/2000/svg">
  <g id="edge-read-write-ahead"><path d="M100 60H150"/></g>
  <g id="edge-write-ahead-read"><path d="M150 80H100"/></g>
  <g id="node-read"><rect x="10" y="40" width="90" height="40"/></g>
  <g id="node-write-ahead"><rect x="150" y="40" width="90" height="40"/></g>
</svg>"#;

#[test]
fn an_edge_no_step_names_waits_for_both_its_nodes_and_an_empty_start_is_not_shown() {
    let compiled = compile(
        LINKED,
        &spec(r#"{"steps":[{"do":"show","targets":["node-read"],"caption":"A read"},{"do":"show","targets":["node-write-ahead"],"caption":"The log"}]}"#),
    )
    .expect("compiled");
    let hidden = |frame: usize, id: &str| {
        compiled.frames[frame]
            .svg
            .lines()
            .any(|line| line.contains(&format!("id=\"{id}\"")) && line.contains("opacity=\"0\""))
    };
    for edge in ["edge-read-write-ahead", "edge-write-ahead-read"] {
        assert!(hidden(1, edge), "{edge} before both ends are there");
        assert!(!hidden(2, edge), "{edge} once they are");
    }
    assert!(
        compiled
            .block
            .starts_with(":::diagram-sequence\n:::step \"A read\"\n<svg"),
        "{}",
        compiled.block
    );
}
