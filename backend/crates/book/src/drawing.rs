//! An SVG figure as a picture a book can hold.
//!
//! On the site a drawing borrows the page's colours (`var(--fg)`), fonts and scroll strip. In a book it is an image file on
//! its own: every colour is written out, words become outlines, animation is replaced by its finished frame, the empty margin
//! is cropped away and the whole stands on a card of its own colour. It then looks the same on a white, sepia or black page
//! and in readers whose SVG support is thin, and opens larger with the reader's own double tap.

use std::fmt::Write as _;
use std::sync::LazyLock;

use scraper::{ElementRef, Node};
use usvg::fontdb;

use crate::xml::{escape_attribute, escape_text};

const INTER: &[u8] = include_bytes!("../assets/fonts/Inter-Regular.ttf");
const INTER_DISPLAY: &[u8] = include_bytes!("../assets/fonts/InterDisplay-ExtraBold.ttf");
const JETBRAINS_MONO: &[u8] = include_bytes!("../assets/fonts/JetBrainsMono-Medium.ttf");

static FONTS: LazyLock<usvg::FontdbResolver> = LazyLock::new(|| {
    usvg::FontdbResolver::new(|| {
        let mut fonts = fontdb::Database::new();
        for data in [INTER, INTER_DISPLAY, JETBRAINS_MONO] {
            fonts.load_font_data(data.to_vec());
        }
        // The names authors and Mermaid write that the book does not carry end at these.
        fonts.set_serif_family("Inter");
        fonts.set_sans_serif_family("Inter");
        fonts.set_monospace_family("JetBrains Mono");
        fonts
    })
});

/// The card every drawing stands on.
pub(crate) const PAPER: &str = "#fbfcfd";
const CARD_EDGE: &str = "#dfe3e8";
/// Room between the drawing and the card's edge.
const CARD_PADDING: f32 = 12.0;
/// Words of a drawing with no title that are read out instead of one.
const SPOKEN_LABELS_MAX: usize = 240;

/// The site's light palette (`genuine-light` in `_tokens.scss`), with tints flattened onto [`PAPER`].
const TOKENS: &[(&str, &str)] = &[
    ("fg", "#11161d"),
    ("text", "#11161d"),
    ("mut", "#424850"),
    ("muted", "#424850"),
    ("dim", "#585e66"),
    ("faint", "#585e66"),
    ("line", "#c3c9d1"),
    ("line2", "#d9dde2"),
    ("border", "#c3c9d1"),
    ("bg", PAPER),
    ("panel", "#ffffff"),
    ("surface", "#ffffff"),
    ("raise", "#eef0f3"),
    ("inset", "#f1f3f6"),
    ("acc", "#9b4805"),
    ("acc-base", "#9b4805"),
    ("fnc", "#065da0"),
    ("blue", "#065da0"),
    ("vio", "#654abb"),
    ("purple", "#654abb"),
    ("pink", "#98397e"),
    ("grn", "#006f49"),
    ("green", "#006f49"),
    ("warn", "#875400"),
    ("red", "#b3261e"),
    ("bad", "#b3261e"),
    ("acc-bg", "#f6e9de"),
    ("fnc-bg", "#e1edf6"),
    ("vio-bg", "#ebe7f8"),
    ("grn-bg", "#dff0e8"),
    ("warn-bg", "#f4ecdb"),
    ("bad-bg", "#f9e5e3"),
    ("mono", "JetBrains Mono, monospace"),
    ("mono-code", "JetBrains Mono, monospace"),
    ("sans", "Inter, sans-serif"),
];

/// The colours of a chart's series and a memory layout's fields, in the order the renderer numbers them.
pub(crate) const SERIES: [&str; 8] = [
    "#065da0", "#9b4805", "#006f49", "#654abb", "#98397e", "#875400", "#b3261e", "#585e66",
];

pub(crate) struct Picture {
    pub svg: String,
    /// The size it is drawn at, in the site's pixels.
    pub width: f32,
    pub alt: String,
}

/// Draws an `<svg>` element of a page.
pub(crate) fn from_element(element: ElementRef<'_>) -> Option<Picture> {
    from_element_lighting(element, None)
}

/// The drawing with the parts of one step standing out, as the site lights them by `data-part`; `None` draws every part alike.
pub(crate) fn from_element_lighting(
    element: ElementRef<'_>,
    lit: Option<&[&str]>,
) -> Option<Picture> {
    let mut source = String::new();
    write_svg_element(element, true, lit, &mut source);
    let mut picture = from_source(&source)?;
    picture.alt = spoken(element);
    Some(picture)
}

/// Draws SVG source whose colours are already plain.
pub(crate) fn from_source(source: &str) -> Option<Picture> {
    let tree = parse(source)?;
    let canvas = tree.size();
    let bounds = tree.root().abs_stroke_bounding_box()?;
    // What sticks out of the drawing's own frame is not seen on the site either.
    let left = bounds.left().max(0.0) - CARD_PADDING;
    let top = bounds.top().max(0.0) - CARD_PADDING;
    let width = bounds.right().min(canvas.width()) + CARD_PADDING - left;
    let height = bounds.bottom().min(canvas.height()) + CARD_PADDING - top;
    if width <= 2.0 * CARD_PADDING || height <= 2.0 * CARD_PADDING {
        return None;
    }
    let written = tree.to_string(&usvg::WriteOptions {
        preserve_text: false,
        coordinates_precision: 2,
        transforms_precision: 4,
        ..usvg::WriteOptions::default()
    });
    let body = &written[written.find('>')? + 1..written.rfind("</svg>")?];
    let svg = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" \
         width=\"{width:.0}\" height=\"{height:.0}\" viewBox=\"{left:.1} {top:.1} {width:.1} {height:.1}\">\
         <rect x=\"{:.1}\" y=\"{:.1}\" width=\"{:.1}\" height=\"{:.1}\" rx=\"8\" fill=\"{PAPER}\" stroke=\"{CARD_EDGE}\"/>\
         {body}</svg>",
        left + 0.5,
        top + 0.5,
        width - 1.0,
        height - 1.0,
    );
    Some(Picture {
        svg,
        width,
        alt: String::new(),
    })
}

/// Reads SVG with the book's fonts and without access to anything outside the drawing.
pub(crate) fn parse(source: &str) -> Option<usvg::Tree> {
    let resolvers = usvg::Resolvers {
        image_href: usvg::ImageHrefResolver {
            resolve_data: Box::new(|_, _, _, _| None),
            resolve_string: Box::new(|_, _, _| None),
        },
        font: &*FONTS,
    };
    let options = usvg::Options {
        font_family: "Inter".to_owned(),
        max_depth: 128,
        ..usvg::Options::default()
    };
    usvg::Tree::from_str(source, &options, &resolvers)
        .inspect_err(|error| tracing::warn!(%error, "a drawing could not be read for a book"))
        .ok()
}

/// Elements that move or script a drawing, or put HTML in it.
const NOT_DRAWN: &[&str] = &[
    "script",
    "foreignObject",
    "animate",
    "animateTransform",
    "animateMotion",
    "set",
    "title",
    "desc",
];

/// How faint the parts are that a step does not speak of. The site has 0.24, on a screen that glows; paper-like readers need more.
const UNLIT_OPACITY: &str = "0.3";

fn write_svg_element(
    element: ElementRef<'_>,
    outermost: bool,
    lit: Option<&[&str]>,
    out: &mut String,
) {
    let name = element.value().name();
    if NOT_DRAWN.contains(&name) {
        return;
    }
    let mut finished = finished_attributes(element);
    let part = element.value().attr("data-part");
    if lit
        .zip(part)
        .is_some_and(|(lit, part)| !lit.contains(&part))
    {
        finished.push(("opacity".to_owned(), UNLIT_OPACITY.to_owned()));
    }
    let _ = write!(out, "<{name}");
    if outermost {
        // The letters as typed: `!=` stays two characters, as on the site.
        out.push_str(
            " xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" \
             color=\"#11161d\" font-feature-settings=\"&quot;calt&quot; 0, &quot;liga&quot; 0\"",
        );
    }
    let written = element.value().attrs().filter(|(attribute, _)| {
        !(attribute.starts_with("on")
            || attribute.starts_with("data-")
            || attribute.starts_with("aria-")
            || attribute.starts_with("xmlns")
            || ["class", "role", "tabindex", "color"].contains(attribute)
            || finished.iter().any(|(name, _)| name == attribute))
    });
    for (attribute, value) in written {
        // An animated part often starts hidden in its own style; without the animation it would never appear.
        let value = if attribute == "style" && value.contains("animation") {
            value
                .replace("opacity:0", "opacity:1")
                .replace("opacity: 0", "opacity: 1")
        } else {
            value.to_owned()
        };
        let _ = write!(
            out,
            " {attribute}=\"{}\"",
            escape_attribute(&resolve(&value))
        );
    }
    for (attribute, value) in &finished {
        let _ = write!(
            out,
            " {attribute}=\"{}\"",
            escape_attribute(&resolve(value))
        );
    }
    out.push('>');
    for child in element.children() {
        match child.value() {
            Node::Text(text) if name == "style" => out.push_str(&escape_text(&resolve(text))),
            Node::Text(text) => out.push_str(&escape_text(text)),
            Node::Element(_) => {
                if let Some(child) = ElementRef::wrap(child) {
                    write_svg_element(child, false, lit, out);
                }
            }
            _ => {}
        }
    }
    let _ = write!(out, "</{name}>");
}

/// Where the animations inside `element` leave it. One that repeats for ever has no end, so it keeps the drawn value unless
/// that hides the part.
fn finished_attributes(element: ElementRef<'_>) -> Vec<(String, String)> {
    element
        .child_elements()
        .filter(|child| matches!(child.value().name(), "animate" | "set"))
        .filter_map(|animation| {
            let of = |name| animation.value().attr(name);
            let attribute = of("attributeName")?;
            let drawn = element.value().attr(attribute);
            let hidden = drawn.is_some_and(|value| value.trim() == "0");
            if of("repeatCount") == Some("indefinite") {
                return hidden.then(|| (attribute.to_owned(), "1".to_owned()));
            }
            let last =
                of("to").or_else(|| of("values")?.rsplit(';').find(|v| !v.trim().is_empty()))?;
            Some((attribute.to_owned(), last.trim().to_owned()))
        })
        .collect()
}

/// `value` with the site's variables and colour mixes written out as plain values.
pub(crate) fn resolve(value: &str) -> String {
    let mut rest = value;
    let mut out = String::with_capacity(value.len());
    loop {
        let variable = rest.find("var(");
        let mix = rest.find("color-mix(");
        let (start, opening) = match (variable, mix) {
            (Some(at), other) if other.is_none_or(|mix| at < mix) => (at, "var("),
            (_, Some(at)) => (at, "color-mix("),
            _ => {
                out.push_str(rest);
                return out;
            }
        };
        let inside = &rest[start + opening.len()..];
        let Some(end) = closing_parenthesis(inside) else {
            out.push_str(rest);
            return out;
        };
        out.push_str(&rest[..start]);
        out.push_str(&if opening == "var(" {
            variable_value(&inside[..end])
        } else {
            mixed(&inside[..end])
        });
        rest = &inside[end + 1..];
    }
}

fn closing_parenthesis(text: &str) -> Option<usize> {
    let mut depth = 0;
    text.char_indices().find_map(|(at, c)| match c {
        '(' => {
            depth += 1;
            None
        }
        ')' if depth == 0 => Some(at),
        ')' => {
            depth -= 1;
            None
        }
        _ => None,
    })
}

fn variable_value(inside: &str) -> String {
    let (name, fallback) = inside.split_once(',').unwrap_or((inside, ""));
    let name = name.trim().trim_start_matches("--");
    match TOKENS.iter().find(|(token, _)| *token == name) {
        Some((_, value)) => (*value).to_owned(),
        None if fallback.trim().is_empty() => "#585e66".to_owned(),
        None => resolve(fallback.trim()),
    }
}

/// `in oklab, <colour> <share>%, <colour>`. The mix is made in sRGB, which is close enough for a tint.
fn mixed(inside: &str) -> String {
    let inside = resolve(inside);
    let parts: Vec<&str> = inside.split(',').map(str::trim).collect();
    let (Some(first), Some(second)) = (parts.get(1), parts.get(2)) else {
        return "#585e66".to_owned();
    };
    let share = first
        .rsplit_once(' ')
        .and_then(|(_, share)| share.strip_suffix('%')?.parse::<f32>().ok())
        .unwrap_or(50.0)
        / 100.0;
    let colour = |text: &str| {
        let text = text.split_whitespace().next().unwrap_or_default();
        channels(text)
            .or_else(|| channels(PAPER))
            .unwrap_or_default()
    };
    let (a, b) = (colour(first), colour(second));
    let channel = |i: usize| (a[i] * share + b[i] * (1.0 - share)).round() as u8;
    format!("#{:02x}{:02x}{:02x}", channel(0), channel(1), channel(2))
}

fn channels(hex: &str) -> Option<[f32; 3]> {
    let digits = hex
        .strip_prefix('#')
        .filter(|digits| digits.len() == 6 && digits.is_ascii())?;
    let channel = |at: usize| {
        u8::from_str_radix(&digits[at..at + 2], 16)
            .ok()
            .map(f32::from)
    };
    Some([channel(0)?, channel(2)?, channel(4)?])
}

/// What the drawing says to someone who cannot see it: its own title and description, or else the words in it.
fn spoken(svg: ElementRef<'_>) -> String {
    let own = |name: &str| {
        svg.child_elements()
            .find(|child| child.value().name() == name)
            .map(|child| crate::xml::plain_text(child))
            .filter(|text| !text.is_empty())
    };
    let said: Vec<String> = [own("title"), own("desc")].into_iter().flatten().collect();
    if !said.is_empty() {
        return said.join(". ");
    }
    if let Some(label) = svg.value().attr("aria-label") {
        return label.to_owned();
    }
    let mut words = String::new();
    for text in svg
        .descendent_elements()
        .filter(|e| e.value().name() == "text")
    {
        let label = crate::xml::plain_text(text);
        if label.is_empty() || words.len() + label.len() > SPOKEN_LABELS_MAX {
            continue;
        }
        if !words.is_empty() {
            words.push_str(", ");
        }
        words.push_str(&label);
    }
    if words.is_empty() {
        "Diagram".to_owned()
    } else {
        format!("Diagram: {words}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use scraper::{Html, Selector};

    fn drawn(svg: &str) -> Picture {
        let page = Html::parse_fragment(svg);
        let selector = Selector::parse("svg").unwrap();
        from_element(page.select(&selector).next().unwrap()).unwrap()
    }

    #[test]
    fn theme_variables_and_mixes_become_plain_colours() {
        assert_eq!(resolve("var(--fg)"), "#11161d");
        assert_eq!(resolve("var(--nothing, var(--acc))"), "#9b4805");
        assert_eq!(
            resolve("color-mix(in oklab, #000000 50%, #ffffff)"),
            "#808080"
        );
        assert_eq!(resolve("1px solid var(--grn)"), "1px solid #006f49");
    }

    #[test]
    fn a_drawing_is_cropped_to_what_is_drawn_and_keeps_no_text_or_script() {
        let picture = drawn(
            "<svg viewBox=\"0 0 600 200\"><title>A box</title><script>x()</script>\
             <rect x=\"100\" y=\"50\" width=\"100\" height=\"40\" fill=\"var(--acc-bg)\" onclick=\"x()\"/>\
             <text x=\"110\" y=\"75\" font-family=\"var(--mono)\" font-size=\"12\">queue</text></svg>",
        );
        assert_eq!(picture.width, 100.0 + 2.0 * CARD_PADDING);
        assert_eq!(picture.alt, "A box");
        assert!(!picture.svg.contains("<text") && !picture.svg.contains("script"));
        assert!(!picture.svg.contains("var(") && !picture.svg.contains("onclick"));
    }

    #[test]
    fn an_animated_part_is_drawn_as_it_ends() {
        let hidden = "<svg viewBox=\"0 0 100 50\"><rect width=\"90\" height=\"40\" opacity=\"0\">ANIMATION</rect></svg>";
        for animation in [
            "<animate attributeName=\"opacity\" values=\"0;1\" dur=\"1s\"/>",
            "<animate attributeName=\"opacity\" values=\"0;1;0\" dur=\"1s\" repeatCount=\"indefinite\"/>",
            "<set attributeName=\"opacity\" to=\"1\" begin=\"1s\"/>",
        ] {
            let picture = drawn(&hidden.replace("ANIMATION", animation));
            assert!(!picture.svg.contains("opacity=\"0\""), "{}", picture.svg);
            assert!(!picture.svg.contains("animate"), "{}", picture.svg);
        }
    }

    #[test]
    fn a_drawing_with_no_title_is_described_by_its_labels() {
        let picture = drawn(
            "<svg viewBox=\"0 0 200 50\"><text x=\"9\" y=\"20\">head</text><text x=\"90\" y=\"20\">tail</text></svg>",
        );
        assert_eq!(picture.alt, "Diagram: head, tail");
    }
}
