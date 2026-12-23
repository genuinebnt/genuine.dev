//! `:::explore`: sliders a reader moves, and what follows from them (ADR 2026-12-22-data-blocks).
//!
//! The server draws the block at its starting values, which is all a reader without scripts sees, and hands the
//! browser the formulas as trees. No code from a post runs in a reader's browser.

mod formula;

use std::fmt::Write as _;

use serde_json::{Value, json};

use crate::directive::{Args, Block};
use crate::escape::escape_html;
use crate::html::inline_label;
use crate::types::Diagnostic;
use formula::{Cursor, Expr, Token, evaluate, holds, is_function, shown, to_json, tokens};

const MAX_SLIDERS: usize = 6;
const MAX_LINES: usize = 8;
const MAX_DOTS: f64 = 40.0;
const MAX_STOPS: f64 = 10_000.0;
/// How finely the strip under a slider is worked out; more could not be told apart on a phone.
const MOST_SAMPLES: f64 = 60.0;
const KEYWORDS: [&str; 5] = ["slider", "step", "start", "filled", "ringed"];

#[derive(Debug)]
struct Slider {
    name: String,
    label: String,
    min: Expr,
    max: Expr,
    step: f64,
    start: Expr,
}

/// Some of the dots: how many, and the word the key gives them.
#[derive(Debug)]
struct Marked {
    count: Expr,
    word: String,
}

#[derive(Debug)]
struct Dots {
    count: Expr,
    /// The first ones.
    filled: Option<Marked>,
    /// The last ones, so that the two overlap only when they have to.
    ringed: Option<Marked>,
}

#[derive(Debug)]
struct Say {
    when: Expr,
    yes: String,
    no: Option<String>,
}

#[derive(Debug, Default)]
struct Explore {
    sliders: Vec<Slider>,
    dots: Option<Dots>,
    shows: Vec<(String, Expr)>,
    says: Vec<Say>,
}

/// A slider where it stands.
struct Position {
    name: String,
    min: f64,
    max: f64,
    value: f64,
}

/// Lines that start with `?` or `:` carry on the line above, so a long `say` can be split.
fn joined(body: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for line in body.lines().map(str::trim).filter(|line| !line.is_empty()) {
        match lines.last_mut() {
            Some(last) if line.starts_with(['?', ':']) => {
                last.push(' ');
                last.push_str(line);
            }
            _ => lines.push(line.to_owned()),
        }
    }
    lines
}

fn read_slider(name: &str, cursor: &mut Cursor<'_>) -> Result<Slider, String> {
    if !cursor.eat_word("slider") {
        return Err(format!("`{name} =` is followed by `slider`"));
    }
    let min = cursor.expression()?;
    if !cursor.eat("..") {
        return Err("a slider's range is written `1..7`".to_owned());
    }
    let max = cursor.expression()?;
    let (mut step, mut start, mut label) = (1.0, min.clone(), name.to_owned());
    loop {
        if cursor.eat_word("step") {
            step = match cursor.take() {
                Some(Token::Number(step)) if *step > 0.0 => *step,
                _ => return Err("`step` is followed by a number above zero".to_owned()),
            };
        } else if cursor.eat_word("start") {
            start = cursor.expression()?;
        } else if let Some(text) = cursor.text() {
            label = text.to_owned();
        } else {
            break;
        }
    }
    Ok(Slider {
        name: name.to_owned(),
        label,
        min,
        max,
        step,
        start,
    })
}

fn read_marked(cursor: &mut Cursor<'_>, word: &str) -> Result<Marked, String> {
    let count = cursor.expression()?;
    Ok(Marked {
        count,
        word: cursor.text().unwrap_or(word).to_owned(),
    })
}

fn read_dots(cursor: &mut Cursor<'_>) -> Result<Dots, String> {
    let mut dots = Dots {
        count: cursor.expression()?,
        filled: None,
        ringed: None,
    };
    while cursor.eat(",") {
        if cursor.eat_word("filled") {
            dots.filled = Some(read_marked(cursor, "filled")?);
        } else if cursor.eat_word("ringed") {
            dots.ringed = Some(read_marked(cursor, "ringed")?);
        } else {
            return Err("after `dots`, a comma is followed by `filled` or `ringed`".to_owned());
        }
    }
    Ok(dots)
}

fn read_say(cursor: &mut Cursor<'_>) -> Result<Say, String> {
    let written = "`say` is written `say condition ? \"when it holds\" : \"when it does not\"`";
    let when = cursor.expression()?;
    if !cursor.eat("?") {
        return Err(written.to_owned());
    }
    let yes = cursor.text().ok_or(written)?.to_owned();
    let no = if cursor.eat(":") {
        Some(cursor.text().ok_or(written)?.to_owned())
    } else {
        None
    };
    Ok(Say { when, yes, no })
}

fn parse(body: &str) -> Result<Explore, String> {
    let mut explore = Explore::default();
    let mut names: Vec<String> = Vec::new();
    for line in joined(body) {
        let tokens = tokens(&line)?;
        match tokens.as_slice() {
            [Token::Name(name), Token::Symbol("="), ..] => {
                if names.contains(name) || is_function(name) || KEYWORDS.contains(&name.as_str()) {
                    return Err(format!("`{name}` is already taken"));
                }
                let mut cursor = Cursor::new(&tokens[2..], &names);
                let slider = read_slider(name, &mut cursor)?;
                finish(&cursor, &line)?;
                names.push(name.clone());
                explore.sliders.push(slider);
            }
            [Token::Name(word), ..] if word == "dots" => {
                let mut cursor = Cursor::new(&tokens[1..], &names);
                explore.dots = Some(read_dots(&mut cursor)?);
                finish(&cursor, &line)?;
            }
            [Token::Name(word), ..] if word == "show" => {
                let mut cursor = Cursor::new(&tokens[1..], &names);
                let label = cursor
                    .text()
                    .filter(|_| cursor.eat("="))
                    .ok_or("`show` is written `show \"label\" = formula`")?;
                explore.shows.push((label.to_owned(), cursor.expression()?));
                finish(&cursor, &line)?;
            }
            [Token::Name(word), ..] if word == "say" => {
                let mut cursor = Cursor::new(&tokens[1..], &names);
                explore.says.push(read_say(&mut cursor)?);
                finish(&cursor, &line)?;
            }
            _ => return Err(format!("`{line}` is not a slider, `dots`, `show` or `say`")),
        }
    }
    if explore.sliders.is_empty() || explore.sliders.len() > MAX_SLIDERS {
        return Err(format!("it needs between 1 and {MAX_SLIDERS} sliders"));
    }
    if explore.dots.is_none() && explore.shows.is_empty() && explore.says.is_empty() {
        return Err("nothing follows from its sliders: add `dots`, `show` or `say`".to_owned());
    }
    if explore.shows.len() + explore.says.len() > MAX_LINES {
        return Err(format!(
            "it has more than {MAX_LINES} `show` and `say` lines"
        ));
    }
    start(&explore)?;
    Ok(explore)
}

fn finish(cursor: &Cursor<'_>, line: &str) -> Result<(), String> {
    cursor
        .done()
        .then_some(())
        .ok_or_else(|| format!("`{line}` has more on it than was expected"))
}

/// Where each slider stands, and its value by name.
struct Start {
    positions: Vec<Position>,
    values: Vec<(String, f64)>,
}

/// Every slider at its starting value, each bound worked out from the sliders above it.
fn start(explore: &Explore) -> Result<Start, String> {
    placed(explore, None)
}

/// The sliders at their starting values, but for the one at `moved`, which stands at a value of its own.
fn placed(explore: &Explore, moved: Option<(usize, f64)>) -> Result<Start, String> {
    let mut positions = Vec::new();
    let mut values: Vec<(String, f64)> = Vec::new();
    for (index, slider) in explore.sliders.iter().enumerate() {
        let min = evaluate(&slider.min, &values);
        let max = evaluate(&slider.max, &values).max(min);
        let wanted = match moved {
            Some((at, value)) if at == index => value,
            _ => evaluate(&slider.start, &values),
        };
        let name = &slider.name;
        if !(min.is_finite() && max.is_finite() && wanted.is_finite()) {
            return Err(format!("`{name}` has no number for its range or start"));
        }
        if (max - min) / slider.step > MAX_STOPS {
            return Err(format!(
                "`{name}` has more than {MAX_STOPS} stops; use a larger `step`"
            ));
        }
        let value = (min + ((wanted - min) / slider.step).round() * slider.step).clamp(min, max);
        values.push((name.clone(), value));
        positions.push(Position {
            name: name.clone(),
            min,
            max,
            value,
        });
    }
    Ok(Start { positions, values })
}

/// Where along a slider the first verdict holds, the others left as they are, as a CSS gradient for the strip under its
/// track. `frontend/lib/explore.ts` draws it again as the sliders move.
fn holds_along(explore: &Explore, index: usize, at: &Position) -> Option<String> {
    let say = explore.says.first()?;
    if at.max <= at.min {
        return None;
    }
    let step = explore.sliders[index].step;
    let stops = ((at.max - at.min) / step).floor().clamp(1.0, MOST_SAMPLES);
    let mut parts = vec!["90deg".to_owned()];
    let mut from: Option<f64> = None;
    let mut close = |from: f64, to: f64| {
        parts.push(format!(
            "transparent {from:.1}%, var(--grn) {from:.1}% {to:.1}%, transparent {to:.1}%"
        ));
    };
    for stop in 0..=(stops as u32) {
        let along = f64::from(stop) / stops;
        let values = placed(explore, Some((index, at.min + along * (at.max - at.min))))
            .ok()?
            .values;
        // A stop owns the half step on each side of it, so the strip changes where the thumb would snap.
        let edge = ((f64::from(stop) - 0.5) / stops * 100.0).max(0.0);
        match (holds(evaluate(&say.when, &values)), from) {
            (true, None) => from = Some(edge),
            (false, Some(start)) => {
                close(start, edge);
                from = None;
            }
            _ => {}
        }
    }
    if let Some(start) = from {
        close(start, 100.0);
    }
    if parts.len() == 1 {
        parts.push("transparent, transparent".to_owned());
    }
    Some(format!("linear-gradient({})", parts.join(", ")))
}

/// A count of dots from a formula's answer.
fn whole(value: f64, most: f64) -> u32 {
    // In range once clamped; a NaN becomes none.
    if value.is_nan() {
        0
    } else {
        value.floor().clamp(0.0, most) as u32
    }
}

/// How many dots there are, are filled and are ringed.
fn counts(dots: &Dots, values: &[(String, f64)]) -> (u32, u32, u32) {
    let all = whole(evaluate(&dots.count, values), MAX_DOTS);
    let of = |marked: &Option<Marked>| {
        marked
            .as_ref()
            .map_or(0, |m| whole(evaluate(&m.count, values), f64::from(all)))
    };
    (all, of(&dots.filled), of(&dots.ringed))
}

fn said_of_dots(dots: &Dots, (all, filled, ringed): (u32, u32, u32)) -> String {
    let mut said = format!("{all} in all");
    for (marked, count) in [(&dots.filled, filled), (&dots.ringed, ringed)] {
        if let Some(marked) = marked {
            let _ = write!(said, ", {count} {}", marked.word);
        }
    }
    said
}

fn tree(explore: &Explore) -> Value {
    let marked = |m: &Option<Marked>| {
        m.as_ref()
            .map(|m| json!({ "count": to_json(&m.count), "word": m.word }))
    };
    json!({
        "sliders": explore.sliders.iter().map(|s| json!({
            "name": s.name, "min": to_json(&s.min), "max": to_json(&s.max), "step": s.step, "start": to_json(&s.start),
        })).collect::<Vec<_>>(),
        "dots": explore.dots.as_ref().map(|d| json!({
            "count": to_json(&d.count), "filled": marked(&d.filled), "ringed": marked(&d.ringed),
        })),
        "shows": explore.shows.iter().map(|(_, value)| to_json(value)).collect::<Vec<_>>(),
        "says": explore.says.iter().map(|s| json!({ "when": to_json(&s.when), "yes": s.yes, "no": s.no })).collect::<Vec<_>>(),
    })
}

fn figure(title: &str, explore: &Explore) -> String {
    let Ok(Start { positions, values }) = start(explore) else {
        return String::new();
    };
    let mut card = String::from(r#"<div class="ex-controls">"#);
    for (index, (slider, at)) in explore.sliders.iter().zip(&positions).enumerate() {
        let strip = holds_along(explore, index, at)
            .map(|gradient| format!("; --holds: {gradient}"))
            .unwrap_or_default();
        let (name, label) = (escape_html(&at.name), escape_html(&slider.label));
        let percent = if at.max > at.min {
            (at.value - at.min) / (at.max - at.min) * 100.0
        } else {
            0.0
        };
        let value = shown(at.value);
        let _ = write!(
            card,
            r#"<div class="ex-row"><span class="ex-label">{label}</span><span class="k-rng" role="slider" tabindex="0" data-name="{name}" aria-label="{label}" aria-valuemin="{}" aria-valuemax="{}" aria-valuenow="{value}" style="--v: {percent:.2}%{strip}"><i></i><u></u><b></b></span><span class="ex-value">{value}</span></div>"#,
            shown(at.min),
            shown(at.max),
        );
    }
    let key = if explore.says.is_empty() {
        ""
    } else {
        r#"<span class="ex-key-holds" aria-hidden="true">settings that give ✓</span>"#
    };
    let _ = write!(card, r#"<div class="ex-foot">{key}</div></div>"#);

    if let Some(dots) = &explore.dots {
        let counted = counts(dots, &values);
        let (all, filled, ringed) = counted;
        let _ = write!(
            card,
            r#"<div class="ex-dots" role="img" aria-label="{}">"#,
            escape_html(&said_of_dots(dots, counted))
        );
        for at in 0..all {
            let on = if at < filled { " filled" } else { "" };
            let ring = if at >= all - ringed { " ringed" } else { "" };
            let _ = write!(card, r#"<span class="ex-dot{on}{ring}">{}</span>"#, at + 1);
        }
        card.push_str("</div>");
        // The class names are written whole, so the old-design check can see that they are used.
        let keys: String = [
            (&dots.filled, "ex-key-filled"),
            (&dots.ringed, "ex-key-ringed"),
        ]
        .into_iter()
        .filter_map(|(marked, class)| {
            marked
                .as_ref()
                .map(|m| format!(r#"<span class="{class}">{}</span>"#, escape_html(&m.word)))
        })
        .collect();
        if !keys.is_empty() {
            let _ = write!(
                card,
                r#"<div class="ex-key" aria-hidden="true">{keys}</div>"#
            );
        }
    }

    if !explore.shows.is_empty() || !explore.says.is_empty() {
        card.push_str(r#"<div class="ex-out" aria-live="polite">"#);
        for (label, value) in &explore.shows {
            let _ = write!(
                card,
                r#"<p class="ex-show"><span>{}</span> <b>{}</b></p>"#,
                escape_html(label),
                shown(evaluate(value, &values))
            );
        }
        for say in &explore.says {
            let holds = holds(evaluate(&say.when, &values));
            let text = if holds {
                Some(&say.yes)
            } else {
                say.no.as_ref()
            };
            let hidden = if text.is_none() { " hidden" } else { "" };
            let _ = write!(
                card,
                r#"<p class="ex-say" data-ok="{holds}"{hidden}>{}</p>"#,
                escape_html(text.map_or("", String::as_str))
            );
        }
        card.push_str("</div>");
    }

    format!(
        r#"<figure class="explore" data-figure data-explore="{}"><div class="ex-card">{card}</div><figcaption>{}</figcaption></figure>"#,
        escape_html(&tree(explore).to_string()),
        inline_label(title),
    )
}

/// The block at its starting values, as words, for a reader without the sliders.
pub(crate) fn to_markdown(title: &str, body: &str) -> Option<String> {
    let explore = parse(body).ok()?;
    let Start { positions, values } = start(&explore).ok()?;
    let sliders: Vec<String> = explore
        .sliders
        .iter()
        .zip(&positions)
        .map(|(slider, at)| {
            format!(
                "- {}: {} ({} to {})",
                slider.label,
                shown(at.value),
                shown(at.min),
                shown(at.max)
            )
        })
        .collect();
    let mut parts = vec![format!("**{title}**"), sliders.join("\n")];
    if let Some(dots) = &explore.dots {
        parts.push(said_of_dots(dots, counts(dots, &values)));
    }
    parts.extend(
        explore
            .shows
            .iter()
            .map(|(label, value)| format!("{label}: {}", shown(evaluate(value, &values)))),
    );
    parts.extend(explore.says.iter().filter_map(|say| {
        if holds(evaluate(&say.when, &values)) {
            Some(say.yes.clone())
        } else {
            say.no.clone()
        }
    }));
    Some(parts.join("\n\n"))
}

/// The figure, or nothing and a diagnostic.
pub(crate) fn render(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    match parse(&block.body) {
        Ok(explore) => figure(args.quoted(0).unwrap_or("Try it"), &explore),
        Err(message) => {
            diagnostics.push(Diagnostic {
                line: block.line,
                message: format!("`:::explore`: {message}"),
            });
            String::new()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::html::MarkdownRenderer;
    use crate::types::{NoLinkTargets, Renderer};

    const QUORUM: &str = "N = slider 1..7 start 5 \"replicas N\"
W = slider 1..N start 3
R = slider 1..N start 3
dots N, filled W \"written\", ringed R \"read\"
show \"overlap\" = max(R + W - N, 0)
say R + W > N ? \"every read sees the latest write\"
              : \"a read can miss the latest write\"";

    #[test]
    fn the_page_shows_the_starting_values_without_any_script() {
        let out = MarkdownRenderer::new().render(
            &format!(":::explore \"Quorum overlap\"\n{QUORUM}\n:::"),
            &NoLinkTargets,
        );

        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
        for part in [
            r#"aria-label="replicas N" aria-valuemin="1" aria-valuemax="7" aria-valuenow="5""#,
            r#"<span class="ex-dot filled ringed">3</span><span class="ex-dot ringed">4</span>"#,
            r#"<span>overlap</span> <b>1</b>"#,
            r#"data-ok="true">every read sees the latest write</p>"#,
        ] {
            assert!(out.html.contains(part), "{part}\n{}", out.html);
        }
    }

    #[test]
    fn a_slider_starts_inside_a_range_that_an_earlier_slider_sets() {
        let explore = parse("N = slider 1..7 start 2\nW = slider 1..N start 5\nshow \"w\" = W")
            .expect("two sliders");

        let Start { positions, .. } = start(&explore).expect("numbers");

        assert_eq!((positions[1].max, positions[1].value), (2.0, 2.0));
    }

    #[test]
    fn the_strip_under_a_slider_covers_the_settings_that_hold() {
        let explore = parse(QUORUM).expect("a block");
        let positions = start(&explore).expect("numbers").positions;

        // With five replicas and three read, a write needs three of them: stops 3, 4 and 5 of 1 to 5.
        assert_eq!(
            holds_along(&explore, 1, &positions[1]).as_deref(),
            Some(
                "linear-gradient(90deg, transparent 37.5%, var(--grn) 37.5% 100.0%, transparent 100.0%)"
            )
        );
    }

    #[test]
    fn a_block_that_cannot_work_says_what_is_wrong() {
        for (body, named) in [
            ("dots N", "not a slider written above"),
            ("N = slider 1..7", "nothing follows"),
            ("N = slider 1..7\nshow \"a\" = M", "`M` is not a slider"),
            ("N = slider 1..7\nN = slider 1..7\ndots N", "already taken"),
            ("N = slider 1 to 7\ndots N", "range is written"),
            ("N = slider 0..100000\ndots N", "more than 10000 stops"),
            ("N = slider 1..1/0\ndots N", "no number"),
            ("N = slider 1..7\nsay N > 2", "`say` is written"),
            ("N = slider 1..7\ndots N filled N", "more on it"),
        ] {
            let error = parse(body).expect_err(body);

            assert!(error.contains(named), "{body}: {error}");
        }
    }

    #[test]
    fn words_in_a_block_never_become_markup() {
        let body = "N = slider 1..3 \"<img>\"\ndots N, filled N \"<script>\"\nshow \"<b>\" = N\nsay N > 0 ? \"<em>\"";

        let html = figure("<kbd>", &parse(body).expect("a block"));

        for tag in ["<img", "<script", "<b>\"", "<em>", "<kbd>"] {
            assert!(!html.contains(tag), "{tag}: {html}");
        }
    }
}
