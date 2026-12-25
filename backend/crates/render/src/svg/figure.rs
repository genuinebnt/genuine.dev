//! What the page needs to know about a drawing to show it on a narrow screen: how wide it was drawn and how small its
//! smallest text is. The stylesheet turns the two into the width at which that text can still be read.

use std::collections::HashSet;
use std::fmt::Write as _;

use super::xml::{self, Element, Node};

/// The size text has in an SVG that does not set one: the browser's default.
const DEFAULT_TEXT_PX: f64 = 16.0;

/// A drawing's own width and its smallest text, in the drawing's units.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Measure {
    width: f64,
    text: Option<f64>,
}

impl Measure {
    /// How wide the drawing is once its smallest text is `px` high; without text it can be as narrow as its column.
    #[cfg(feature = "charts")]
    pub(crate) fn width_to_read_at(self, px: f64) -> f64 {
        self.text.map_or(0.0, |text| self.width * px / text)
    }
}

/// Reads `svg`'s size; `None` when it cannot be read or does not say how wide it is.
pub(crate) fn measure(svg: &str) -> Option<Measure> {
    let root = xml::parse(svg).ok()?;
    let (width, _) = root.view_box_size();
    let width = width.filter(|width| *width > 0.0)?;
    Some(Measure {
        width,
        text: smallest_text(&root, DEFAULT_TEXT_PX),
    })
}

/// The `style` attribute that hands the sizes of one figure's drawings to the stylesheet (`.fig-strip`), or nothing. The steps
/// of a player share one width, so it is the step that needs the most room that counts.
pub(crate) fn size_style(drawings: &[Measure]) -> String {
    size_properties(drawings, "fig")
        .map(|sizes| format!(r#" style="{sizes}""#))
        .unwrap_or_default()
}

/// [`size_style`] of a figure that is drawn twice, for a wide column and for a phone; the stylesheet picks the pair that shows.
pub(crate) fn both_sizes_style(wide: &[Measure], phone: &[Measure]) -> String {
    let sizes: Vec<_> = [(wide, "wide"), (phone, "tall")]
        .into_iter()
        .filter_map(|(drawings, name)| size_properties(drawings, name))
        .collect();
    format!(r#" style="{}""#, sizes.join("; "))
}

/// The most a drawing for a phone may measure: at that width its text is hardly smaller than drawn on any phone.
const MOST_PHONE_WIDTH: f64 = 400.0;

impl Measure {
    pub(crate) fn fits_a_phone(&self) -> bool {
        fits_a_phone(self.width)
    }
}

pub(crate) fn fits_a_phone(width: f64) -> bool {
    width <= MOST_PHONE_WIDTH
}

fn size_properties(drawings: &[Measure], name: &str) -> Option<String> {
    let needs = |drawing: &Measure| drawing.text.map_or(0.0, |text| drawing.width / text);
    let widest = drawings.iter().copied().reduce(|most, next| {
        if (needs(&next), next.width) > (needs(&most), most.width) {
            next
        } else {
            most
        }
    })?;
    let mut sizes = format!("--{name}-w: {}px", widest.width);
    if let Some(text) = widest.text {
        let _ = write!(sizes, "; --{name}-text: {text}");
    }
    Some(sizes)
}

fn smallest_text(element: &Element, inherited: f64) -> Option<f64> {
    let size = own_text_size(element).unwrap_or(inherited);
    let is_text = matches!(element.name.as_str(), "text" | "tspan" | "textPath");
    let own = (is_text
        && element
            .children
            .iter()
            .any(|child| matches!(child, Node::Text(text) if !text.trim().is_empty())))
    .then_some(size);
    element
        .child_elements()
        .filter_map(|child| smallest_text(child, size))
        .chain(own)
        .reduce(f64::min)
}

/// `font-size` from the attribute or the inline style, in pixels; a relative size is left to the inherited one.
fn own_text_size(element: &Element) -> Option<f64> {
    let styled = element.attribute("style").and_then(|style| {
        style.split(';').find_map(|declaration| {
            let (property, value) = declaration.split_once(':')?;
            (property.trim() == "font-size").then(|| value.trim())
        })
    });
    let value = styled.or_else(|| element.attribute("font-size"))?.trim();
    let size: f64 = value.strip_suffix("px").unwrap_or(value).parse().ok()?;
    (size > 0.0).then_some(size)
}

/// Gives every id in `svg`, and every use of it, `prefix`. A page takes the first element with an id, so when the drawings of a
/// player share one, the visible step would point at an arrowhead in a hidden one and lose it.
pub(crate) fn scope_ids(svg: &str, prefix: &str) -> String {
    let ids: HashSet<&str> = ids(svg).collect();
    if ids.is_empty() {
        return svg.to_owned();
    }
    let mut out = String::with_capacity(svg.len());
    let mut done = 0;
    for (at, mark) in svg.match_indices(['#', '"', '\'', ' ']) {
        let after = &svg[at + 1..];
        let name = &after[..after.find(|c: char| !is_name(c)).unwrap_or(after.len())];
        let before = &svg[..at];
        let names_an_id = match mark {
            "#" => is_reference(before),
            " " => in_id_list(before),
            _ => ends_with_attribute(before, "id=") || starts_id_list(before),
        };
        if names_an_id && ids.contains(name) {
            out.push_str(&svg[done..=at]);
            out.push_str(prefix);
            done = at + 1;
        }
    }
    out.push_str(&svg[done..]);
    out
}

/// A number for `text` that is the same in the server and in the editor's WASM (32-bit FNV-1a).
pub(crate) fn fingerprint(text: &str) -> u32 {
    text.bytes().fold(0x811c_9dc5, |hash, byte| {
        (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193)
    })
}

/// Whether a quote after `before` opens a list of ids, as `aria-labelledby="title desc"` is.
fn starts_id_list(before: &str) -> bool {
    ["aria-labelledby=", "aria-describedby="]
        .iter()
        .any(|attribute| ends_with_attribute(before, attribute))
}

/// Whether a space after `before` stands between two ids of such a list.
fn in_id_list(before: &str) -> bool {
    before
        .rfind(['"', '\''])
        .is_some_and(|quote| starts_id_list(&before[..quote]))
}

fn is_name(c: char) -> bool {
    c.is_alphanumeric() || matches!(c, '-' | '_' | '.' | ':')
}

/// Whether a `#` after `before` starts a reference rather than a colour: in `url(…)`, in a link, or in a selector of a `<style>`.
fn is_reference(before: &str) -> bool {
    let unquoted = before.trim_end_matches(['"', '\'']);
    if unquoted.ends_with("url(") || unquoted.ends_with("href=") {
        return true;
    }
    let in_style = before.rfind("<style") > before.rfind("</style");
    // Past a `:` and before the next brace or semicolon is a value, where `#` can only be a colour.
    in_style && before.rfind(['{', '}', ';', '>']) > before.rfind(':')
}

fn ends_with_attribute(before: &str, attribute: &str) -> bool {
    before
        .strip_suffix(attribute)
        .is_some_and(|rest| rest.ends_with(char::is_whitespace))
}

fn ids(svg: &str) -> impl Iterator<Item = &str> {
    svg.match_indices("id=").filter_map(|(at, attribute)| {
        let mut value = svg[at + attribute.len()..].chars();
        let quote = value.next().filter(|c| matches!(c, '"' | '\''))?;
        svg[..at]
            .ends_with(char::is_whitespace)
            .then(|| value.as_str().split(quote).next())?
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_smallest_visible_text_counts_and_inherits_its_size() {
        let svg = r#"<svg viewBox="0 0 640 200"><g font-size="9"><rect/><text font-size="12">a</text></g>
            <g style="fill: red; font-size: 10.5px"><text>b</text><text><tspan font-size="11">c</tspan></text></g></svg>"#;
        assert_eq!(
            measure(svg),
            Some(Measure {
                width: 640.0,
                text: Some(10.5)
            })
        );
    }

    #[test]
    fn a_drawing_without_a_size_says_nothing() {
        assert_eq!(measure("<svg><text>a</text></svg>"), None);
        assert_eq!(size_style(&[]), "");
    }

    #[test]
    fn a_player_takes_the_step_that_needs_the_most_room() {
        let step = |width, text| Measure {
            width,
            text: Some(text),
        };
        assert_eq!(
            size_style(&[step(700.0, 14.0), step(640.0, 10.0), step(640.0, 12.0)]),
            r#" style="--fig-w: 640px; --fig-text: 10""#
        );
    }

    #[test]
    fn steps_that_share_an_id_each_get_their_own() {
        let svg = r##"<svg aria-labelledby="t d"><title id="t">T</title><desc id="d">t d</desc><marker id="a"/><marker id='ab'/><path fill="#ab0" stroke="#ab" marker-end="url(#a)"/><use href="#ab"/></svg>"##;
        assert_eq!(
            scope_ids(svg, "s1-"),
            r##"<svg aria-labelledby="s1-t s1-d"><title id="s1-t">T</title><desc id="s1-d">t d</desc><marker id="s1-a"/><marker id='s1-ab'/><path fill="#ab0" stroke="#ab" marker-end="url(#s1-a)"/><use href="#s1-ab"/></svg>"##
        );
    }

    #[test]
    fn a_style_sheet_in_a_drawing_follows_its_ids() {
        let svg = r##"<svg><style>#dot { fill: #dot } @media print { #dot, #x { fill: red } }</style><g id="dot" data-id="dot"/></svg>"##;
        assert_eq!(
            scope_ids(svg, "p-"),
            r##"<svg><style>#p-dot { fill: #dot } @media print { #p-dot, #x { fill: red } }</style><g id="p-dot" data-id="dot"/></svg>"##
        );
    }
}
