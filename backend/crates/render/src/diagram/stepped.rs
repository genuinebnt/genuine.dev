//! A drawing told in steps from a list: the boxes once, then what happens at each step, one arrow or more with the words it has
//! there. Every step is drawn on one layout, so nothing moves but what the step is about, and the same two boxes can be joined
//! again later with other words, which a `:::flow` lights but cannot say anew. The block holds only the pictures; [`read`] gives the
//! list back for one that is still as it was drawn, so that a change is made in the list and every layout is drawn from it.

use std::collections::BTreeSet;
use std::fmt::Write as _;

use serde::{Deserialize, Serialize};

use super::layout::{Layout, label_size, wrap};
use super::verify::{Problem, verify};
use super::{
    EdgeSpec, NodeSpec, PHONE_WIDTH, Spec, SpecError, Tone, across_the_column, emit,
    narrowest_down, turned_if_narrower, validate,
};
use crate::svg::figure;
use crate::svg::xml::{self, Element};

const MIN_STEPS: usize = 2;
const MAX_STEPS: usize = 12;
const MAX_CAPTION_CHARS: usize = 160;
/// What the step is not about: still there to read, and quiet.
const QUIET_BOX: f64 = 0.55;
const QUIET_ARROW: f64 = 0.35;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct StepSpec {
    pub caption: String,
    /// What passes between the boxes in this step.
    #[serde(default)]
    pub arrows: Vec<EdgeSpec>,
    /// Boxes the step is about beside the ends of its arrows, by id.
    #[serde(default)]
    pub boxes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct SteppedSpec {
    pub nodes: Vec<NodeSpec>,
    pub steps: Vec<StepSpec>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Stepped {
    /// The `:::step-by-step` block.
    pub block: String,
    pub problems: Vec<Problem>,
}

/// Draws every step of `told`. `Err` lists what is wrong with it; `Ok` may still carry problems with the picture.
pub fn compile(told: &SteppedSpec) -> Result<Stepped, SpecError> {
    let whole = Spec {
        nodes: told.nodes.clone(),
        edges: one_for_each_pair(&told.steps),
        ..Spec::default()
    };
    let mut problems = problems(told);
    if let Err(error) = validate(&whole) {
        problems.extend(error.problems);
    }
    if !problems.is_empty() {
        return Err(SpecError { problems });
    }

    let wide = across_the_column(&whole).unwrap_or_else(|| turned_if_narrower(&whole));
    let narrow = (wide.width > PHONE_WIDTH)
        .then(|| narrowest_down(&whole))
        .filter(|down| down.width < wide.width && figure::fits_a_phone(f64::from(down.width)));

    let mut block = String::from(":::step-by-step\n");
    for (at, step) in told.steps.iter().enumerate() {
        let _ = writeln!(block, ":::step \"{}\"", caption(&step.caption));
        block.push_str(&frame(&whole, &wide, &told.steps, at));
        if let Some(narrow) = &narrow {
            let phone = frame(&whole, narrow, &told.steps, at);
            let _ = write!(
                block,
                "\n{}",
                phone.replacen("<svg", "<svg data-for=\"phone\"", 1)
            );
        }
        block.push_str("\n:::\n");
    }
    block.push_str(":::");
    let problems = verify(&whole, &wide);
    Ok(Stepped { block, problems })
}

fn caption(words: &str) -> String {
    words
        .replace('"', "'")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn problems(told: &SteppedSpec) -> Vec<String> {
    let mut found = Vec::new();
    if !(MIN_STEPS..=MAX_STEPS).contains(&told.steps.len()) {
        found.push(format!(
            "it needs {MIN_STEPS} to {MAX_STEPS} steps; this has {}",
            told.steps.len()
        ));
    }
    for (at, step) in told.steps.iter().enumerate() {
        let n = at + 1;
        let length = step.caption.trim().chars().count();
        if length == 0 || length > MAX_CAPTION_CHARS {
            found.push(format!(
                "the caption of step {n} must be 1 to {MAX_CAPTION_CHARS} characters"
            ));
        }
        if step.arrows.is_empty() && step.boxes.is_empty() {
            found.push(format!("step {n} names no arrow and no box"));
        }
        for id in &step.boxes {
            if told.nodes.iter().all(|node| node.id != *id) {
                found.push(format!("step {n} names `{id}`, which is not a box"));
            }
        }
        let mut pairs = BTreeSet::new();
        for arrow in &step.arrows {
            if !pairs.insert((&arrow.from, &arrow.to)) {
                found.push(format!(
                    "step {n} has two arrows from {} to {}; make them one, or two steps",
                    arrow.from, arrow.to
                ));
            }
        }
    }
    found
}

/// One arrow for every two boxes that are ever joined, with the longest words it has, so the layout has room for all of them.
fn one_for_each_pair(steps: &[StepSpec]) -> Vec<EdgeSpec> {
    let mut found: Vec<EdgeSpec> = Vec::new();
    let room = |edge: &EdgeSpec| {
        let (width, height) = label_size(&words(edge));
        width * height
    };
    for arrow in steps.iter().flat_map(|step| &step.arrows) {
        match found
            .iter_mut()
            .find(|edge| edge.from == arrow.from && edge.to == arrow.to)
        {
            Some(edge) if room(arrow) > room(edge) => edge.label.clone_from(&arrow.label),
            Some(_) => {}
            None => found.push(arrow.clone()),
        }
    }
    found
}

fn words(edge: &EdgeSpec) -> Vec<String> {
    wrap(edge.label.as_deref().unwrap_or_default())
}

/// The drawing at step `at`: its own arrows and boxes in full, the arrows of earlier steps quiet, and none that are still to come.
fn frame(whole: &Spec, layout: &Layout, steps: &[StepSpec], at: usize) -> String {
    let step = &steps[at];
    let mut drawn = layout.clone();
    let mut quiet: Vec<(String, f64)> = Vec::new();
    drawn.edges.retain_mut(|edge| {
        let joins = |arrow: &&EdgeSpec| {
            arrow.from == layout.nodes[edge.from].id && arrow.to == layout.nodes[edge.to].id
        };
        let now = step.arrows.iter().find(joins);
        let Some(arrow) = now.or_else(|| {
            steps[..at]
                .iter()
                .rev()
                .find_map(|earlier| earlier.arrows.iter().find(joins))
        }) else {
            return false;
        };
        edge.label = words(arrow);
        edge.dashed = arrow.dashed;
        if now.is_none() {
            quiet.push((edge.id.clone(), QUIET_ARROW));
        }
        true
    });
    let is_about = |id: &String| {
        step.boxes.contains(id)
            || step
                .arrows
                .iter()
                .any(|arrow| arrow.from == *id || arrow.to == *id)
    };
    quiet.extend(
        layout
            .nodes
            .iter()
            .filter(|node| !is_about(&node.id))
            .map(|node| (format!("node-{}", node.id), QUIET_BOX)),
    );
    let svg = emit::svg(whole, &drawn);
    quiet.iter().fold(svg, |svg, (id, opacity)| {
        svg.replacen(
            &format!("<g id=\"{id}\">"),
            &format!("<g id=\"{id}\" opacity=\"{opacity}\">"),
            1,
        )
    })
}

/// The list that `block` was drawn from, or `None` for one that was drawn by hand or changed since: a drawing made again from the
/// list would then lose what somebody did to it.
pub fn read(block: &str) -> Option<SteppedSpec> {
    let steps: Vec<(&str, Element)> = block
        .split(":::step \"")
        .skip(1)
        .map(|step| {
            let (caption, rest) = step.split_once("\"\n")?;
            let end = rest.find("</svg>")? + "</svg>".len();
            Some((caption, xml::parse(&rest[..end]).ok()?))
        })
        .collect::<Option<_>>()?;
    let nodes: Vec<NodeSpec> = steps
        .first()?
        .1
        .child_elements()
        .filter_map(drawn_node)
        .collect();
    let told = SteppedSpec {
        steps: steps
            .iter()
            .map(|(caption, svg)| step_of(caption, svg, &nodes))
            .collect::<Option<_>>()?,
        nodes,
    };
    (compile(&told).ok()?.block == block.trim_end()).then_some(told)
}

fn drawn_node(part: &Element) -> Option<NodeSpec> {
    let id = part.attribute("id")?.strip_prefix("node-")?.to_owned();
    let outline = part.child_elements().find(|child| child.name == "rect")?;
    let tone = outline.attribute("stroke")?;
    Some(NodeSpec {
        id,
        label: label_of(part)?,
        tone: Tone::named(tone.strip_prefix("var(--")?.strip_suffix(')')?)?,
    })
}

fn label_of(part: &Element) -> Option<String> {
    part.child_elements()
        .find(|child| child.name == "text")
        .map(Element::text)
}

/// What is not quiet is what the step is about.
fn step_of(caption: &str, svg: &Element, nodes: &[NodeSpec]) -> Option<StepSpec> {
    let about = || {
        svg.child_elements()
            .filter(|part| part.attribute("opacity").is_none())
            .filter_map(|part| Some((part, part.attribute("id")?)))
    };
    let arrows: Vec<EdgeSpec> = about()
        .filter(|(_, id)| id.starts_with("edge-"))
        .map(|(part, id)| {
            // An id may have hyphens of its own, so its ends are found among the boxes.
            let (from, to) = nodes
                .iter()
                .flat_map(|from| nodes.iter().map(move |to| (&from.id, &to.id)))
                .find(|(from, to)| id == format!("edge-{from}-{to}"))?;
            let line = part.child_elements().find(|child| child.name == "path")?;
            Some(EdgeSpec {
                from: from.clone(),
                to: to.clone(),
                label: label_of(part),
                dashed: line.attribute("stroke-dasharray").is_some(),
            })
        })
        .collect::<Option<_>>()?;
    let boxes = about()
        .filter_map(|(_, id)| id.strip_prefix("node-"))
        .filter(|id| {
            arrows
                .iter()
                .all(|arrow| arrow.from != *id && arrow.to != *id)
        })
        .map(str::to_owned)
        .collect();
    Some(StepSpec {
        caption: caption.to_owned(),
        arrows,
        boxes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::access::{self, Severity};
    use crate::{MarkdownRenderer, NoLinkTargets, Renderer};

    fn told(json: &str) -> SteppedSpec {
        serde_json::from_str(json).expect("spec")
    }

    const EXECUTOR: &str = r#"{
        "nodes": [{"id": "exec", "label": "Executor"}, {"id": "task", "label": "Task", "tone": "fnc"}, {"id": "waker", "label": "Waker", "tone": "vio"}],
        "steps": [
            {"caption": "The executor polls the task.", "arrows": [{"from": "exec", "to": "task", "label": "poll"}]},
            {"caption": "It is not \"ready\", so it leaves its waker.", "arrows": [{"from": "task", "to": "waker", "label": "register"}, {"from": "task", "to": "exec", "label": "Pending", "dashed": true}]},
            {"caption": "The waker puts it back in the queue.", "arrows": [{"from": "waker", "to": "exec", "label": "wake"}]},
            {"caption": "The executor polls it again.", "arrows": [{"from": "exec", "to": "task", "label": "poll again"}]}
        ]}"#;

    fn steps_of(block: &str) -> Vec<&str> {
        block.split(":::step \"").skip(1).collect()
    }

    #[test]
    fn every_step_says_its_own_words_on_an_arrow_that_comes_back() {
        let block = compile(&told(EXECUTOR)).expect("drawn").block;
        let steps = steps_of(&block);

        assert_eq!(steps.len(), 4);
        assert!(steps[0].starts_with("The executor polls the task.\"\n<svg"));
        assert!(steps[1].starts_with("It is not 'ready', so it leaves its waker.\""));
        assert!(steps[0].contains(">poll<") && !steps[0].contains("again"));
        assert!(steps[3].contains(">poll again<") && !steps[3].contains(">poll<"));
    }

    #[test]
    fn nothing_moves_between_steps_and_what_is_to_come_is_not_drawn() {
        let block = compile(&told(EXECUTOR)).expect("drawn").block;
        let steps = steps_of(&block);
        let place = |step: &str| {
            step.split("id=\"node-exec\"")
                .nth(1)
                .and_then(|rest| rest.split("fill").next())
                .and_then(|rest| rest.split("<rect").nth(1))
                .map(str::to_owned)
        };

        assert!(place(steps[0]).is_some());
        assert!(steps.iter().all(|step| place(step) == place(steps[0])));
        assert!(!steps[0].contains("edge-waker-exec"));
        assert!(steps[3].contains("id=\"edge-waker-exec\" opacity"));
        assert!(steps[0].contains("id=\"node-waker\" opacity"));
    }

    #[test]
    fn the_block_is_drawn_and_read_out_with_nothing_to_complain_about() {
        let block = compile(&told(EXECUTOR)).expect("drawn").block;
        let rendered = MarkdownRenderer::new().render(&block, &NoLinkTargets);
        let audit: Vec<_> = access::audit(&block)
            .into_iter()
            .filter(|issue| issue.severity != Severity::Note)
            .collect();

        assert!(
            rendered.diagnostics.is_empty(),
            "{:?}",
            rendered.diagnostics
        );
        assert!(audit.is_empty(), "{audit:?}");
        assert!(rendered.html.contains("pl-step"));
    }

    #[test]
    fn a_drawing_too_wide_for_a_phone_has_a_layout_for_one_in_every_step() {
        let mut wide = told(EXECUTOR);
        wide.steps[0].arrows[0].label = Some("poll the future once".to_owned());
        let block = compile(&wide).expect("drawn").block;

        assert_eq!(block.matches("<svg data-for=\"phone\"").count(), 4);
    }

    #[test]
    fn long_names_of_boxes_stand_on_two_lines_where_a_phone_needs_it() {
        let mut asleep = told(EXECUTOR);
        asleep.nodes[0].label = "Executor (sleeps until woken)".to_owned();
        asleep.steps[1].arrows[1].label = Some("Ready with a value".to_owned());
        asleep.steps[2].arrows[0].label = Some("deadline passes, wake".to_owned());
        let block = compile(&asleep).expect("drawn").block;

        assert_eq!(block.matches("<svg data-for=\"phone\"").count(), 4);
        assert!(block.contains(">Executor (sleeps until woken)<"));
        assert!(block.contains(">Executor (sleeps</tspan>"));
        let rendered = MarkdownRenderer::new().render(&block, &NoLinkTargets);
        assert!(
            rendered.diagnostics.is_empty(),
            "{:?}",
            rendered.diagnostics
        );
        assert!(read(&block).is_some());
    }

    #[test]
    fn a_block_gives_back_the_list_it_was_drawn_from() {
        let mut executor = told(EXECUTOR);
        executor.steps[0].arrows[0].label = Some("poll the future & \"wait\"".to_owned());
        executor.steps[2].boxes = vec!["task".to_owned()];
        let block = compile(&executor).expect("drawn").block;
        // A caption has no straight quotes left in it.
        executor.steps[1].caption = executor.steps[1].caption.replace('"', "'");

        assert_eq!(read(&block), Some(executor));
    }

    #[test]
    fn a_drawing_that_somebody_changed_is_not_read_as_a_list() {
        let block = compile(&told(EXECUTOR)).expect("drawn").block;

        assert_eq!(read(&block.replacen("rx=\"8\"", "rx=\"20\"", 1)), None);
        assert_eq!(
            read(":::step-by-step\n:::step \"One\"\n<svg><g/></svg>\n:::\n:::"),
            None
        );
    }

    #[test]
    fn what_is_wrong_is_said_all_at_once() {
        let error = compile(&told(
            r#"{"nodes": [{"id": "a", "label": "A"}], "steps": [{"caption": "", "arrows": [{"from": "a", "to": "b"}], "boxes": ["c"]}]}"#,
        ))
        .unwrap_err();

        for part in [
            "2 to 12 steps",
            "caption of step 1",
            "`c`, which is not a box",
            "a node `b`",
        ] {
            assert!(error.to_string().contains(part), "{part}: {error}");
        }
    }
}
