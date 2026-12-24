//! What a reader would see wrong in a drawing written by hand or by a model: words on top of words, words that run out of
//! the picture or out of the box they sit in. A diagram the compiler draws is measured from its layout
//! (`crate::diagram`); this reads the finished SVG, so it can judge any drawing.
//!
//! It measures by character count, which holds for the site's mono font and errs wide for any other, and it judges only
//! what it can place: text moved by anything but `translate` is left alone.

use super::xml::{self, Element, Node};

/// A character's width and the ascent and descent of a line, as parts of the font size.
const CHARACTER: f64 = 0.6;
const ASCENT: f64 = 0.76;
const DESCENT: f64 = 0.2;
const DEFAULT_TEXT_PX: f64 = 16.0;
/// Slack in the drawing's units for what character counting cannot know.
const SLACK: f64 = 3.0;
/// A rectangle taller than this many lines is a band or a frame behind the drawing, which words may cross.
const TALLEST_BOX_LINES: f64 = 6.0;
/// Enough to act on; more says the drawing needs redoing.
const MOST_PROBLEMS: usize = 6;

/// Left, top, right, bottom.
#[derive(Debug, Clone, Copy)]
struct Area {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl Area {
    fn holds(&self, x: f64, y: f64) -> bool {
        x >= self.left && x <= self.right && y >= self.top && y <= self.bottom
    }

    fn size(&self) -> f64 {
        (self.right - self.left) * (self.bottom - self.top)
    }

    fn overlaps(&self, other: &Area) -> bool {
        self.left.max(other.left) + SLACK < self.right.min(other.right)
            && self.top.max(other.top) + SLACK < self.bottom.min(other.bottom)
    }
}

/// One line of text as placed.
struct Line {
    words: String,
    size: f64,
    area: Area,
    middle: (f64, f64),
}

/// What text inherits from the elements around it.
#[derive(Clone, Copy)]
struct Inherited {
    size: f64,
    anchor: Anchor,
    central: bool,
    shift: (f64, f64),
}

#[derive(Clone, Copy)]
enum Anchor {
    Start,
    Middle,
    End,
}

/// The faults in `svg`, each in words its writer can act on. Empty for a drawing that reads, and for one that cannot be
/// parsed (which is reported elsewhere).
pub(crate) fn problems(svg: &str) -> Vec<String> {
    let Ok(root) = xml::parse(svg) else {
        return Vec::new();
    };
    let mut lines = Vec::new();
    let mut boxes = Vec::new();
    let inherited = Inherited {
        size: DEFAULT_TEXT_PX,
        anchor: Anchor::Start,
        central: false,
        shift: (0.0, 0.0),
    };
    walk(&root, inherited, &mut lines, &mut boxes);

    let mut found = Vec::new();
    let view = view_box(&root);
    for line in &lines {
        let outside = |view: &Area| {
            line.area.left < view.left - SLACK
                || line.area.right > view.right + SLACK
                || line.area.top < view.top - SLACK
                || line.area.bottom > view.bottom + SLACK
        };
        if view.as_ref().is_some_and(outside) {
            found.push(format!(
                "the text \"{}\" runs outside the drawing's viewBox",
                line.words
            ));
            continue;
        }
        // The smallest box its middle is in is the one it was written for.
        let holder = boxes
            .iter()
            .filter(|area: &&Area| {
                area.holds(line.middle.0, line.middle.1)
                    && area.bottom - area.top <= TALLEST_BOX_LINES * line.size
            })
            .min_by(|a, b| a.size().total_cmp(&b.size()));
        if holder.is_some_and(|area| {
            line.area.left < area.left - SLACK || line.area.right > area.right + SLACK
        }) {
            found.push(format!(
                "the text \"{}\" is wider than the box it is in",
                line.words
            ));
        }
    }
    for (index, line) in lines.iter().enumerate() {
        for other in &lines[index + 1..] {
            if line.area.overlaps(&other.area) {
                found.push(format!(
                    "the texts \"{}\" and \"{}\" overlap",
                    line.words, other.words
                ));
            }
        }
    }
    found.truncate(MOST_PROBLEMS);
    found
}

fn view_box(root: &Element) -> Option<Area> {
    let numbers: Vec<f64> = root
        .attribute("viewBox")?
        .split([' ', ','])
        .filter_map(|part| part.parse().ok())
        .collect();
    match numbers.as_slice() {
        [x, y, width, height] => Some(Area {
            left: *x,
            top: *y,
            right: x + width,
            bottom: y + height,
        }),
        _ => None,
    }
}

/// A declaration from the inline style, or else the attribute of the same name.
pub(super) fn property<'a>(element: &'a Element, name: &str) -> Option<&'a str> {
    element
        .attribute("style")
        .and_then(|style| {
            style.split(';').find_map(|declaration| {
                let (property, value) = declaration.split_once(':')?;
                (property.trim() == name).then(|| value.trim())
            })
        })
        .or_else(|| element.attribute(name).map(str::trim))
}

/// A length in the drawing's units; `em` is of `size`.
fn length(value: &str, size: f64) -> Option<f64> {
    if let Some(ems) = value.strip_suffix("em") {
        return ems.parse::<f64>().ok().map(|ems| ems * size);
    }
    value.strip_suffix("px").unwrap_or(value).parse().ok()
}

/// The offset a `transform` made only of translations adds; `None` for any other.
fn translation(value: &str) -> Option<(f64, f64)> {
    let mut rest = value.trim();
    let mut total = (0.0, 0.0);
    while !rest.is_empty() {
        let (arguments, after) = rest.strip_prefix("translate(")?.split_once(')')?;
        let mut numbers = arguments
            .split([' ', ','])
            .filter(|part| !part.is_empty())
            .map(str::parse::<f64>);
        total.0 += numbers.next()?.ok()?;
        total.1 += numbers.next().transpose().ok()?.unwrap_or(0.0);
        rest = after.trim_start();
    }
    Some(total)
}

fn walk(element: &Element, mut inherited: Inherited, lines: &mut Vec<Line>, boxes: &mut Vec<Area>) {
    if matches!(
        element.name.as_str(),
        "defs" | "title" | "desc" | "style" | "metadata" | "marker" | "symbol"
    ) || property(element, "opacity") == Some("0")
        || property(element, "display") == Some("none")
    {
        return;
    }
    if let Some(transform) = element.attribute("transform") {
        let Some((dx, dy)) = translation(transform) else {
            return;
        };
        inherited.shift = (inherited.shift.0 + dx, inherited.shift.1 + dy);
    }
    if let Some(size) = property(element, "font-size").and_then(|v| length(v, inherited.size)) {
        inherited.size = size;
    }
    match property(element, "text-anchor") {
        Some("middle") => inherited.anchor = Anchor::Middle,
        Some("end") => inherited.anchor = Anchor::End,
        Some("start") => inherited.anchor = Anchor::Start,
        _ => {}
    }
    if let Some(baseline) = property(element, "dominant-baseline") {
        inherited.central = matches!(baseline, "middle" | "central");
    }
    match element.name.as_str() {
        "text" => place(element, inherited, lines),
        "rect" => {
            let number = |name: &str| {
                element
                    .attribute(name)
                    .and_then(|v| length(v, inherited.size))
            };
            if let (Some(width), Some(height)) = (number("width"), number("height")) {
                let left = number("x").unwrap_or(0.0) + inherited.shift.0;
                let top = number("y").unwrap_or(0.0) + inherited.shift.1;
                boxes.push(Area {
                    left,
                    top,
                    right: left + width,
                    bottom: top + height,
                });
            }
        }
        _ => {
            for child in element.child_elements() {
                walk(child, inherited, lines, boxes);
            }
        }
    }
}

/// The lines of one `<text>`: a `<tspan>` with a position of its own starts another, anything else runs on.
fn place(text: &Element, inherited: Inherited, lines: &mut Vec<Line>) {
    let first = |element: &Element, name: &str| {
        element
            .attribute(name)
            .and_then(|value| value.split([' ', ',']).next())
            .and_then(|value| length(value, inherited.size))
    };
    let mut at = (
        first(text, "x").unwrap_or(0.0),
        first(text, "y").unwrap_or(0.0) + first(text, "dy").unwrap_or(0.0),
    );
    let mut words = String::new();
    let mut finish = |words: &mut String, at: (f64, f64)| {
        let said = words.split_whitespace().collect::<Vec<_>>().join(" ");
        words.clear();
        if said.is_empty() {
            return;
        }
        let said_width = xml::decoded(&said).chars().count() as f64 * CHARACTER * inherited.size;
        let x = at.0 + inherited.shift.0;
        let y = at.1 + inherited.shift.1;
        let left = match inherited.anchor {
            Anchor::Start => x,
            Anchor::Middle => x - said_width / 2.0,
            Anchor::End => x - said_width,
        };
        let middle = if inherited.central {
            y
        } else {
            y - (ASCENT - DESCENT) / 2.0 * inherited.size
        };
        let half = (ASCENT + DESCENT) / 2.0 * inherited.size;
        lines.push(Line {
            words: said,
            size: inherited.size,
            area: Area {
                left,
                top: middle - half,
                right: left + said_width,
                bottom: middle + half,
            },
            middle: (left + said_width / 2.0, middle),
        });
    };
    for node in &text.children {
        match node {
            Node::Text(run) => words.push_str(run),
            Node::Element(span) => {
                let moves = ["x", "y", "dy"]
                    .iter()
                    .any(|name| span.attribute(name).is_some_and(|value| value != "0"));
                if moves {
                    finish(&mut words, at);
                    at.0 = first(span, "x").unwrap_or(at.0);
                    at.1 = first(span, "y").unwrap_or(at.1) + first(span, "dy").unwrap_or(0.0);
                }
                words.push_str(&span.text());
            }
        }
    }
    finish(&mut words, at);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn drawing(inner: &str) -> String {
        format!(r#"<svg viewBox="0 0 320 120" font-family="var(--mono)">{inner}</svg>"#)
    }

    #[test]
    fn words_that_sit_in_their_boxes_and_apart_have_nothing_wrong() {
        let svg = drawing(
            r#"<rect x="10" y="40" width="100" height="40"/><text x="60" y="64" text-anchor="middle" font-size="12">Producer</text>
               <g transform="translate(200 0)"><rect x="0" y="40" width="100" height="40"/><text x="50" y="60" dy=".35em" text-anchor="middle" font-size="12">Queue</text></g>
               <text x="160" y="20" text-anchor="middle" font-size="11"><tspan x="160" dy="0">two lines of</tspan><tspan x="160" dy="14">a label</tspan></text>"#,
        );
        assert_eq!(problems(&svg), Vec::<String>::new());
    }

    #[test]
    fn words_on_words_are_named() {
        let svg = drawing(
            r#"<text x="20" y="50" font-size="12">leader election</text><text x="60" y="52" font-size="12">timeout</text>"#,
        );
        assert_eq!(
            problems(&svg),
            [r#"the texts "leader election" and "timeout" overlap"#]
        );
    }

    #[test]
    fn words_past_the_edge_and_past_their_box_are_named() {
        let svg = drawing(
            r#"<rect x="30" y="40" width="60" height="30"/><text x="60" y="60" text-anchor="middle" font-size="12">AppendEntries</text>
               <text x="300" y="100" font-size="12">overflowing</text>"#,
        );
        assert_eq!(
            problems(&svg),
            [
                r#"the text "AppendEntries" is wider than the box it is in"#,
                r#"the text "overflowing" runs outside the drawing's viewBox"#,
            ]
        );
    }

    #[test]
    fn hidden_and_rotated_words_are_left_alone() {
        let svg = drawing(
            r#"<text x="20" y="50">one</text><g opacity="0"><text x="20" y="50">two</text></g>
               <text x="20" y="50" transform="rotate(-90 20 50)">three</text>"#,
        );
        assert_eq!(problems(&svg), Vec::<String>::new());
    }
}
