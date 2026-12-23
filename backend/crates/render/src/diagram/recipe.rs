//! The words a drawing is written in (ADR 2026-12-22-drawings-keep-their-recipe): the body of a `:::flow`, one box or arrow to a
//! line. It is what the post stores, so a later change is a change to one line and not a new picture.
//!
//! ```text
//! @about A worker takes jobs from the queue and tries again when one fails.
//! queue: Job queue
//! worker vio: Worker
//! @box Worker machine: worker
//! queue -> worker: take
//! worker --> queue: retry
//! @step queue, queue -> worker: A worker takes the next job.
//! ```
//!
//! `:::flow "Caption" follow` keeps the drawing in view while its steps are read as text; otherwise a reader plays them.

use std::fmt::Write as _;

use super::{Direction, EdgeSpec, GroupSpec, NodeSpec, Spec, StepSpec, Tone};
use crate::directive::{self, Args, Block, Node};

/// The word after the caption of a drawing that follows its text.
pub const FOLLOW: &str = "follow";

/// Reads a body into a spec titled `caption`. Every line that cannot be read is reported, so all of them can be fixed in one go;
/// whether the parts fit together is [`super::compile`]'s to say.
pub fn parse(caption: &str, body: &str) -> Result<Spec, Vec<String>> {
    let mut spec = Spec {
        direction: Direction::default(),
        title: Some(one_line(caption)).filter(|title| !title.is_empty()),
        desc: None,
        nodes: Vec::new(),
        edges: Vec::new(),
        groups: Vec::new(),
        steps: Vec::new(),
        follow: false,
    };
    let problems: Vec<String> = body
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .filter_map(|line| read_line(line, &mut spec).err())
        .collect();
    if problems.is_empty() {
        Ok(spec)
    } else {
        Err(problems)
    }
}

/// Reads the first `:::flow` in `markdown`.
pub fn from_markdown(markdown: &str) -> Result<Spec, Vec<String>> {
    let (nodes, _) = directive::parse(markdown);
    nodes
        .iter()
        .find_map(|node| match node {
            Node::Directive(block) if block.name == "flow" => Some(from_block(block)),
            _ => None,
        })
        .unwrap_or_else(|| Err(vec!["there is no `:::flow` here".to_owned()]))
}

pub(super) fn from_block(block: &Block) -> Result<Spec, Vec<String>> {
    let args = Args::parse(&block.arg, block.line, &mut Vec::new());
    let mut spec = parse(args.quoted(0).unwrap_or_default(), &block.body)?;
    spec.follow = (0..args.len()).any(|at| args.word(at) == Some(FOLLOW));
    Ok(spec)
}

fn read_line(line: &str, spec: &mut Spec) -> Result<(), String> {
    if let Some(setting) = line.strip_prefix('@') {
        return read_setting(setting, spec);
    }
    let (head, label) = match line.split_once(':') {
        Some((head, label)) => (head.trim(), label.trim()),
        None => (line, ""),
    };
    if let Some((from, to)) = head.split_once("->") {
        // An id cannot end in a hyphen, so a hyphen before the arrow can only make it a dashed one.
        let dashed = from.ends_with('-');
        spec.edges.push(EdgeSpec {
            from: from.trim_end_matches('-').trim().to_owned(),
            to: to.trim().to_owned(),
            label: (!label.is_empty()).then(|| label.to_owned()),
            dashed,
        });
        return Ok(());
    }
    let mut words = head.split_whitespace();
    let (id, tone, rest) = (words.next(), words.next(), words.next());
    let (Some(id), None, false) = (id, rest, label.is_empty()) else {
        return Err(format!(
            "`{line}` is neither a box (`queue: Job queue`) nor an arrow (`queue -> worker: take`)"
        ));
    };
    let tone = match tone {
        Some(word) => Tone::named(word).ok_or_else(|| {
            format!("`{word}` in `{line}` is not a colour: acc, fnc, vio, grn, warn, bad or dim")
        })?,
        None => Tone::default(),
    };
    spec.nodes.push(NodeSpec {
        id: id.to_owned(),
        label: label.to_owned(),
        tone,
    });
    Ok(())
}

fn read_setting(setting: &str, spec: &mut Spec) -> Result<(), String> {
    let (name, value) = setting
        .split_once(char::is_whitespace)
        .unwrap_or((setting, ""));
    match (name, value.trim()) {
        ("about", text) if !text.is_empty() => spec.desc = Some(text.to_owned()),
        ("step", step) => {
            let (parts, text) = step.split_once(':').ok_or_else(|| {
                format!("`@{setting}` needs what it lights, a colon and a sentence: `@step queue, queue -> worker: The worker takes a job.`")
            })?;
            spec.steps.push(StepSpec {
                parts: parts
                    .split(',')
                    .map(one_line)
                    .filter(|part| !part.is_empty())
                    .collect(),
                text: text.trim().to_owned(),
            });
        }
        ("box", group) => {
            let (name, around) = group.split_once(':').ok_or_else(|| {
                format!("`@{setting}` needs a name, a colon and the boxes it goes round: `@box Worker machine: one, two`")
            })?;
            spec.groups.push(GroupSpec {
                name: one_line(name),
                around: around
                    .split(',')
                    .map(one_line)
                    .filter(|id| !id.is_empty())
                    .collect(),
            });
        }
        ("direction", "right") => spec.direction = Direction::Right,
        ("direction", "down") => spec.direction = Direction::Down,
        _ => {
            return Err(format!(
                "`@{setting}` is not a setting: use `@about` with a sentence, `@step` with what it lights and a sentence, `@box` with a name and the boxes it goes round, or `@direction` with right or down"
            ));
        }
    }
    Ok(())
}

/// The body that reads back as `spec`.
pub fn write(spec: &Spec) -> String {
    let mut lines = Vec::new();
    let about = spec.desc.as_deref().map(one_line).unwrap_or_default();
    if !about.is_empty() {
        lines.push(format!("@about {about}"));
    }
    if spec.direction == Direction::Down {
        lines.push("@direction down".to_owned());
    }
    for node in &spec.nodes {
        let mut line = node.id.clone();
        if node.tone != Tone::default() {
            let _ = write!(line, " {}", node.tone.token());
        }
        lines.push(format!("{line}: {}", one_line(&node.label)));
    }
    for group in &spec.groups {
        lines.push(format!(
            "@box {}: {}",
            one_line(&group.name),
            group.around.join(", ")
        ));
    }
    for edge in &spec.edges {
        let arrow = if edge.dashed { "-->" } else { "->" };
        let mut line = format!("{} {arrow} {}", edge.from, edge.to);
        let label = edge.label.as_deref().map(one_line).unwrap_or_default();
        if !label.is_empty() {
            let _ = write!(line, ": {label}");
        }
        lines.push(line);
    }
    for step in &spec.steps {
        lines.push(format!(
            "@step {}: {}",
            step.parts.join(", "),
            one_line(&step.text)
        ));
    }
    lines.join("\n")
}

/// The whole `:::flow` for `spec`, captioned with its title.
pub fn block(spec: &Spec) -> String {
    let caption = one_line(spec.title.as_deref().unwrap_or_default()).replace('"', "'");
    let follow = if spec.follow {
        format!(" {FOLLOW}")
    } else {
        String::new()
    };
    format!(":::flow \"{caption}\"{follow}\n{}\n:::", write(spec))
}

/// `text` with every run of white space, line breaks included, as one space: a line is a statement here.
fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}
