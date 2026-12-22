//! The figures the site draws with HTML and CSS (charts, memory layouts, the dots of an explorable), drawn as pictures.

use std::fmt::Write as _;

use scraper::ElementRef;

use crate::drawing::{self, PAPER, Picture, SERIES, resolve};
use crate::xml::{escape_text, plain_text};

const WIDTH: f32 = 400.0;
/// JetBrains Mono's advance: every character is this share of the font size.
const MONO_ADVANCE: f32 = 0.6;

pub(crate) fn by_class<'a>(
    root: ElementRef<'a>,
    class: &'static str,
) -> impl Iterator<Item = ElementRef<'a>> {
    root.descendent_elements()
        .filter(move |element| has_class(*element, class))
}

pub(crate) fn has_class(element: ElementRef<'_>, class: &str) -> bool {
    element.value().classes().any(|own| own == class)
}

pub(crate) fn text_of(root: ElementRef<'_>, class: &'static str) -> String {
    by_class(root, class)
        .next()
        .map(plain_text)
        .unwrap_or_default()
}

/// A number the renderer left in the element's style, such as `--v: 0.82`.
fn style_number(element: ElementRef<'_>, name: &str) -> Option<f32> {
    let style = element.value().attr("style")?;
    let value = style[style.find(name)? + name.len()..].trim_start_matches([':', ' ']);
    let end = value
        .find(|c: char| !c.is_ascii_digit() && c != '.')
        .unwrap_or(value.len());
    value[..end].parse().ok()
}

/// The colour the renderer's `s1`…`s8` class stands for.
fn series_colour(element: ElementRef<'_>) -> &'static str {
    let number = element
        .value()
        .classes()
        .find_map(|class| class.strip_prefix('s')?.parse::<usize>().ok())
        .unwrap_or(1);
    SERIES[(number.max(1) - 1) % SERIES.len()]
}

struct Canvas {
    body: String,
    bottom: f32,
}

impl Canvas {
    fn new() -> Self {
        Self {
            body: String::new(),
            bottom: 0.0,
        }
    }

    fn words(&mut self, x: f32, y: f32, size: f32, colour: &str, rest: &str, text: &str) {
        let _ = write!(
            self.body,
            "<text x=\"{x:.1}\" y=\"{y:.1}\" font-size=\"{size}\" fill=\"{colour}\" {rest}>{}</text>",
            escape_text(text)
        );
    }

    fn finish(self, alt: String) -> Option<Picture> {
        let source = format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {WIDTH} {height:.1}\" width=\"{WIDTH}\" height=\"{height:.1}\" \
             font-family=\"Inter\" font-feature-settings=\"&quot;calt&quot; 0, &quot;liga&quot; 0\">\
             <rect width=\"{WIDTH}\" height=\"{height:.1}\" fill=\"{PAPER}\"/>{body}</svg>",
            height = self.bottom,
            body = self.body,
        );
        let mut picture = drawing::from_source(&source)?;
        picture.alt = alt;
        Some(picture)
    }
}

const MONO: &str = "font-family=\"JetBrains Mono\"";

fn mono_width(text: &str, size: f32) -> f32 {
    text.chars().count() as f32 * size * MONO_ADVANCE
}

/// Words cut to the number of characters that fit, with an ellipsis.
fn fitted(text: &str, size: f32, room: f32) -> String {
    let most = (room / (size * MONO_ADVANCE)) as usize;
    if text.chars().count() <= most {
        return text.to_owned();
    }
    text.chars()
        .take(most.saturating_sub(1))
        .chain(['…'])
        .collect()
}

/// `figure.chart`: horizontal bars, group by group, each with its value beside it.
pub(crate) fn chart(figure: ElementRef<'_>) -> Option<Picture> {
    const BAR: f32 = 16.0;
    let ink = resolve("var(--fg)");
    let quiet = resolve("var(--dim)");
    let mut canvas = Canvas::new();
    let mut y = 14.0;
    let title = text_of(figure, "chart-title");
    canvas.words(
        0.0,
        y,
        13.0,
        &ink,
        "font-weight=\"800\" font-family=\"Inter Display\"",
        &title,
    );
    let note = text_of(figure, "chart-note");
    if !note.is_empty() {
        y += 16.0;
        canvas.words(0.0, y, 11.0, &quiet, "", &note);
    }

    let legend: Vec<ElementRef<'_>> = by_class(figure, "chart-legend")
        .flat_map(|list| list.child_elements())
        .collect();
    if !legend.is_empty() {
        y += 20.0;
        let mut x = 0.0;
        for entry in legend {
            let name = plain_text(entry);
            let wide = 16.0 + mono_width(&name, 11.0) + 14.0;
            if x > 0.0 && x + wide > WIDTH {
                x = 0.0;
                y += 16.0;
            }
            let colour = series_colour(entry);
            let _ = write!(
                canvas.body,
                "<rect x=\"{x:.1}\" y=\"{:.1}\" width=\"10\" height=\"10\" rx=\"2\" fill=\"{colour}\"/>",
                y - 9.0
            );
            canvas.words(x + 15.0, y, 11.0, &quiet, MONO, &name);
            x += wide;
        }
    }

    let bars: Vec<ElementRef<'_>> = by_class(figure, "chart-bar").collect();
    let value_of = |bar: ElementRef<'_>| {
        bar.child_elements()
            .find(|child| child.value().name() == "b")
            .map(plain_text)
            .unwrap_or_default()
    };
    let widest_value = bars
        .iter()
        .map(|bar| mono_width(&value_of(*bar), 12.0))
        .fold(0.0, f32::max);
    let room = WIDTH - widest_value - 8.0;
    let mut spoken = Vec::new();
    for group in by_class(figure, "chart-group") {
        let label = text_of(group, "chart-label");
        y += 24.0;
        canvas.words(0.0, y, 12.0, &ink, "", &label);
        y += 6.0;
        for bar in by_class(group, "chart-bar") {
            let length = (style_number(bar, "--v")? * room).max(2.0);
            let value = value_of(bar);
            let colour = series_colour(bar);
            let _ = write!(
                canvas.body,
                "<rect x=\"0\" y=\"{y:.1}\" width=\"{length:.1}\" height=\"{BAR}\" rx=\"3\" fill=\"{colour}\"/>"
            );
            canvas.words(length + 7.0, y + 12.5, 12.0, &ink, MONO, &value);
            spoken.push(format!(
                "{label}, {}{value}",
                text_with_space(bar, "chart-said")
            ));
            y += BAR + 4.0;
        }
    }
    canvas.bottom = y;
    canvas.finish(format!("{title}. {}", spoken.join("; ")))
}

fn text_with_space(root: ElementRef<'_>, class: &'static str) -> String {
    let text = text_of(root, class);
    if text.is_empty() {
        text
    } else {
        format!("{text} ")
    }
}

/// One `div.mem-block` of a `figure.memory`: eight bytes to a row, a cell for every field and gap.
pub(crate) fn memory(block: ElementRef<'_>) -> Option<Picture> {
    const ROW: f32 = 30.0;
    const OFFSETS: f32 = 34.0;
    const BYTES: f32 = 8.0;
    let ink = resolve("var(--fg)");
    let quiet = resolve("var(--dim)");
    let line = resolve("var(--line)");
    let byte = (WIDTH - OFFSETS) / BYTES;
    let mut canvas = Canvas::new();
    let title = text_of(block, "mem-title");
    canvas.words(0.0, 14.0, 12.0, &ink, MONO, &fitted(&title, 12.0, WIDTH));
    canvas.words(0.0, 30.0, 11.0, &quiet, "", &text_of(block, "mem-note"));
    let mut y = 42.0;
    let rows = by_class(block, "mem-rows").next()?;
    for row in rows.child_elements() {
        if has_class(row, "mem-line") {
            canvas.words(OFFSETS, y + 12.0, 10.0, &quiet, MONO, &plain_text(row));
            y += 18.0;
            continue;
        }
        canvas.words(0.0, y + 19.0, 11.0, &quiet, MONO, &text_of(row, "mem-off"));
        let mut x = OFFSETS;
        for cell in by_class(row, "mem-cell") {
            let width = style_number(cell, "--span")? * byte;
            let padding = has_class(cell, "mem-pad");
            let (fill, stroke, words) = if padding {
                (resolve("var(--inset)"), line.clone(), quiet.clone())
            } else {
                let colour = series_colour(cell).to_owned();
                (
                    resolve(&format!("color-mix(in oklab, {colour} 14%, {PAPER})")),
                    colour.clone(),
                    ink.clone(),
                )
            };
            let dashes = if padding {
                " stroke-dasharray=\"3 3\""
            } else {
                ""
            };
            let _ = write!(
                canvas.body,
                "<rect x=\"{:.1}\" y=\"{y:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"3\" fill=\"{fill}\" stroke=\"{stroke}\"{dashes}/>",
                x + 1.0,
                width - 2.0,
                ROW - 4.0,
            );
            let room = width - 6.0;
            let wide = if padding {
                plain_text(cell)
            } else {
                text_of(cell, "mem-wide")
            };
            let label = if mono_width(&wide, 11.0) <= room || padding {
                wide
            } else {
                text_of(cell, "mem-narrow")
            };
            canvas.words(
                x + width / 2.0,
                y + 17.0,
                11.0,
                &words,
                &format!("{MONO} text-anchor=\"middle\""),
                &fitted(&label, 11.0, room),
            );
            x += width;
        }
        y += ROW;
    }
    canvas.bottom = y;
    canvas.finish(format!("{title}. {}", text_of(block, "mem-said")))
}

/// `div.ex-dots`: a row of numbered dots, filled, ringed or both.
pub(crate) fn dots(row: ElementRef<'_>, key: Option<ElementRef<'_>>) -> Option<Picture> {
    const DOT: f32 = 34.0;
    let ink = resolve("var(--fg)");
    let line = resolve("var(--line)");
    let (filled, ringed) = (SERIES[2], SERIES[1]);
    let mut canvas = Canvas::new();
    let per_row = (WIDTH / DOT) as usize;
    let mut bottom = 0.0;
    for (index, dot) in by_class(row, "ex-dot").enumerate() {
        let x = (index % per_row) as f32 * DOT + DOT / 2.0;
        let y = (index / per_row) as f32 * DOT + DOT / 2.0;
        if has_class(dot, "ringed") {
            let _ = write!(
                canvas.body,
                "<circle cx=\"{x}\" cy=\"{y}\" r=\"15\" fill=\"none\" stroke=\"{ringed}\" stroke-width=\"2\"/>"
            );
        }
        let (fill, edge, words) = if has_class(dot, "filled") {
            (filled, filled, "#ffffff")
        } else {
            (PAPER, line.as_str(), ink.as_str())
        };
        let _ = write!(
            canvas.body,
            "<circle cx=\"{x}\" cy=\"{y}\" r=\"11\" fill=\"{fill}\" stroke=\"{edge}\"/>"
        );
        canvas.words(
            x,
            y + 4.0,
            11.0,
            words,
            &format!("{MONO} text-anchor=\"middle\""),
            &plain_text(dot),
        );
        bottom = y + DOT / 2.0;
    }
    if let Some(key) = key {
        bottom += 18.0;
        let mut x = 2.0;
        for (class, colour, fill) in [
            ("ex-key-filled", filled, filled),
            ("ex-key-ringed", ringed, "none"),
        ] {
            let word = text_of(key, class);
            if word.is_empty() {
                continue;
            }
            let _ = write!(
                canvas.body,
                "<circle cx=\"{}\" cy=\"{}\" r=\"4.5\" fill=\"{fill}\" stroke=\"{colour}\" stroke-width=\"2\"/>",
                x + 5.0,
                bottom - 4.0
            );
            canvas.words(x + 16.0, bottom, 12.0, &ink, "", &word);
            x += 34.0 + word.chars().count() as f32 * 7.0;
        }
        bottom += 4.0;
    }
    canvas.bottom = bottom;
    canvas.finish(
        row.value()
            .attr("aria-label")
            .unwrap_or_default()
            .to_owned(),
    )
}
