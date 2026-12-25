//! The SVG cleaner (docs/AGENT-PLAN.md W16): a pasted drawing becomes a small, safe SVG in the site's tokens with ids a post can
//! animate, and a report of what was done. Deterministic; a model only ever names and describes (the caller passes its words in
//! [`Options`]).
//!
//! It is also the SVG sanitizer: elements and attributes are an allowlist, so script, embedded HTML, event handlers, CSS and
//! references outside the drawing cannot survive a clean. What it will not guess it reports (gradients, filters, masks, colours
//! with no close token).

mod arrowheads;
pub mod choreo;
mod colour;
pub(crate) mod figure;
pub(crate) mod geometry;
mod names;
pub(crate) mod references;
pub(crate) mod xml;

use std::collections::{BTreeMap, BTreeSet, HashSet};

use serde::{Deserialize, Serialize};

use crate::address::{as_an_address, decode};

pub use names::Kind;
pub use xml::XmlError;
use xml::{Element, Node};

/// What the caller supplies: the accessible name and description to write into the drawing, once the owner accepted them.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Options {
    pub title: Option<String>,
    pub desc: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Removal {
    pub what: &'static str,
    pub count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ColourChange {
    pub from: String,
    pub to: String,
    pub count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct IdChange {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Target {
    pub id: String,
    pub kind: Kind,
}

#[derive(Debug, Clone, Serialize)]
pub struct Cleaned {
    pub svg: String,
    pub bytes_before: usize,
    pub bytes_after: usize,
    pub removed: Vec<Removal>,
    pub colours: Vec<ColourChange>,
    /// Colours with no close theme token, left as drawn.
    pub kept_colours: Vec<String>,
    pub ids: Vec<IdChange>,
    /// The parts a post can animate or highlight by id.
    pub targets: Vec<Target>,
    /// What was kept but not changed, and what was dropped that the owner may miss.
    pub warnings: Vec<String>,
    /// Count of SMIL animation elements; a reduced-motion path for them is the accessibility audit's to ask for.
    pub animations: usize,
    pub title: Option<String>,
    pub desc: Option<String>,
    /// A title made from the labels, offered when the drawing has none.
    pub proposed_title: Option<String>,
}

pub(crate) const ALLOWED_ELEMENTS: &[&str] = &[
    "svg",
    "g",
    "defs",
    "title",
    "desc",
    "path",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "text",
    "tspan",
    "textPath",
    "use",
    "symbol",
    "marker",
    "linearGradient",
    "radialGradient",
    "stop",
    "clipPath",
    "mask",
    "pattern",
    "filter",
    "feGaussianBlur",
    "feOffset",
    "feColorMatrix",
    "feBlend",
    "feFlood",
    "feComposite",
    "feMerge",
    "feMergeNode",
    "feDropShadow",
    "animate",
    "animateTransform",
    "animateMotion",
    "set",
    "mpath",
];

pub(crate) const ALLOWED_ATTRIBUTES: &[&str] = &[
    "id",
    "x",
    "y",
    "width",
    "height",
    "rx",
    "ry",
    "cx",
    "cy",
    "r",
    "x1",
    "y1",
    "x2",
    "y2",
    "points",
    "d",
    "viewBox",
    "preserveAspectRatio",
    "transform",
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-opacity",
    "stroke-miterlimit",
    "opacity",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "text-anchor",
    "dominant-baseline",
    "alignment-baseline",
    "letter-spacing",
    "text-decoration",
    "marker-start",
    "marker-mid",
    "marker-end",
    "markerWidth",
    "markerHeight",
    "refX",
    "refY",
    "orient",
    "markerUnits",
    "clip-path",
    "clip-rule",
    "mask",
    "filter",
    "href",
    "gradientUnits",
    "gradientTransform",
    "offset",
    "stop-color",
    "stop-opacity",
    "fx",
    "fy",
    "patternUnits",
    "patternTransform",
    "patternContentUnits",
    "maskUnits",
    "maskContentUnits",
    "clipPathUnits",
    "dx",
    "dy",
    "rotate",
    "textLength",
    "lengthAdjust",
    "startOffset",
    "visibility",
    "display",
    "role",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
    "aria-hidden",
    "xmlns",
    "in",
    "in2",
    "result",
    "stdDeviation",
    "values",
    "type",
    "mode",
    "operator",
    "flood-color",
    "flood-opacity",
    "color",
    "attributeName",
    "from",
    "to",
    "by",
    "dur",
    "begin",
    "end",
    "repeatCount",
    "calcMode",
    "keyTimes",
    "keySplines",
    "keyPoints",
    "path",
    "additive",
    "accumulate",
    "restart",
    "min",
    "max",
    "focusable",
    "vector-effect",
    "paint-order",
    "shape-rendering",
    // The columns of a listing drawn in a label are spaces.
    "xml:space",
];

/// What ties a shape to a drawing's own CSS, kept where that CSS is.
pub(crate) const STYLED_BY: [&str; 4] = ["class", "style", "transform-origin", "transform-box"];

/// An attribute whose value is only words: read out, or read by a script of the site, never loaded or run.
pub(crate) fn is_a_label(name: &str) -> bool {
    let plain = name
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    matches!(name, "lang" | "xml:lang")
        || plain && (name.starts_with("data-") || name.starts_with("aria-"))
}

/// Presentation properties that may arrive in a `style` attribute and become attributes.
const STYLE_PROPERTIES: &[&str] = &[
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-opacity",
    "stroke-miterlimit",
    "opacity",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "text-anchor",
    "dominant-baseline",
    "letter-spacing",
    "text-decoration",
    "stop-color",
    "stop-opacity",
    "flood-color",
    "flood-opacity",
    "visibility",
    "display",
    "clip-rule",
    "paint-order",
    "vector-effect",
];

const COLOUR_ATTRIBUTES: [&str; 5] = ["fill", "stroke", "stop-color", "flood-color", "color"];

/// Cleans one drawing. `Err` when the text is not an SVG that can be read.
pub fn clean(source: &str, options: &Options) -> Result<Cleaned, XmlError> {
    let mut root = xml::parse(source)?;
    if root.name != "svg" {
        return Err(XmlError::Empty);
    }
    let mut cleaner = Cleaner::default();
    cleaner.sanitize(&mut root);
    cleaner.flatten(&mut root);
    cleaner.remove_unused_definitions(&mut root);
    cleaner.map_colours(&mut root);
    tidy(&mut root);
    let (ids, targets, labels) = rename(&mut root);
    let (title, desc, proposed_title) = describe(&mut root, options, &labels);
    cleaner.note_kept_features(&root);
    let svg = xml::write(&root);
    Ok(Cleaned {
        bytes_before: source.len(),
        bytes_after: svg.len(),
        svg,
        removed: cleaner
            .removed
            .into_iter()
            .map(|(what, count)| Removal { what, count })
            .collect(),
        colours: cleaner
            .colours
            .into_iter()
            .map(|((from, to), count)| ColourChange { from, to, count })
            .collect(),
        kept_colours: cleaner.kept.into_iter().collect(),
        ids,
        targets,
        warnings: cleaner.warnings,
        animations: cleaner.animations,
        title,
        desc,
        proposed_title,
    })
}

/// A drawing made safe and otherwise left as drawn.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Sanitized {
    pub svg: String,
    /// What was taken out, and what the drawing still lacks or should not do.
    pub problems: Vec<String>,
}

/// The allowlist pass of [`clean`] alone, with no CSS: what `:::safe-svg` publishes. Only the re-written drawing is
/// returned, so nothing of `source` that the reader did not understand reaches the page.
pub fn sanitize(source: &str) -> Result<Sanitized, XmlError> {
    let mut root = xml::parse(source)?;
    if root.name != "svg" {
        return Err(XmlError::Empty);
    }
    let mut cleaner = Cleaner::default();
    cleaner.sanitize(&mut root);
    let mut problems = cleaner.removals();
    for name in ["title", "desc"] {
        let said = root
            .child_elements()
            .any(|child| child.name == name && !child.text().trim().is_empty());
        if !said {
            problems.push(format!("the drawing has no <{name}>"));
        }
    }
    literal_colours(&root, &mut problems);
    arrowheads::take_their_colours(&mut root);
    root.set_attribute("role", "img".to_owned());
    Ok(Sanitized {
        svg: xml::write_as_drawn(&root),
        problems,
    })
}

/// What a hand-drawn block (`:::diagram`, a player's step) publishes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Publishable {
    pub svg: String,
    /// The same picture laid out for a phone, where the block holds one: an `<svg data-for="phone">` beside the first.
    pub phone: Option<String>,
    /// What was taken out.
    pub problems: Vec<String>,
}

/// The attribute that marks the drawing of a block that is laid out for a phone.
pub(crate) const FOR_PHONE: (&str, &str) = ("data-for", "phone");

/// Makes a hand-drawn block safe to publish: the drawing as its author wrote it, its CSS and class names included, less whatever
/// could run or load something. A block may hold several drawings; anything beside them is left out.
pub fn publishable(source: &str) -> Result<Publishable, XmlError> {
    let mut cleaner = Cleaner {
        css: Css::KeepSafe,
        ..Cleaner::default()
    };
    let (roots, loose_text) = xml::parse_all(source)?;
    if loose_text {
        cleaner.drop_one("lines of text outside the drawing");
    }
    let mut drawings = Vec::new();
    for mut root in roots {
        if root.name == "svg" {
            cleaner.sanitize(&mut root);
            arrowheads::take_their_colours(&mut root);
            drawings.push(root);
        } else {
            cleaner.drop_one("elements outside the drawing");
        }
    }
    let is_for_phone = |root: &Element| root.attribute(FOR_PHONE.0) == Some(FOR_PHONE.1);
    let (mut phone, mut wide): (Vec<_>, Vec<_>) = drawings.into_iter().partition(is_for_phone);
    if wide.is_empty() {
        wide = std::mem::take(&mut phone);
    }
    if wide.is_empty() {
        return Err(XmlError::Empty);
    }
    if !phone.is_empty() {
        wide.iter_mut().for_each(|root| add_class(root, "fig-wide"));
        phone
            .iter_mut()
            .for_each(|root| add_class(root, "fig-tall"));
        if let Some(name) = wide.first().and_then(name_of) {
            phone
                .iter_mut()
                .filter(|root| name_of(root).is_none())
                .for_each(|root| root.set_attribute("aria-label", name.clone()));
        }
    }
    // A picture with no name is announced as nothing at all; left as what it holds, its labels are read out.
    for root in wide.iter_mut().chain(&mut phone) {
        if root.attribute("role") == Some("img") && name_of(root).is_none() {
            root.remove_attribute("role");
        }
    }
    let written = |roots: &[Element]| {
        let drawings: Vec<_> = roots.iter().map(xml::write_as_drawn).collect();
        drawings.join("\n")
    };
    Ok(Publishable {
        svg: written(&wide),
        phone: (!phone.is_empty()).then(|| written(&phone)),
        problems: cleaner.removals(),
    })
}

/// What a screen reader calls the drawing: its label, or the words of its `<title>`.
fn name_of(root: &Element) -> Option<String> {
    let title = || {
        root.child_elements()
            .find(|child| child.name == "title")
            .map(Element::text)
    };
    root.attribute("aria-label")
        .map(str::to_owned)
        .or_else(title)
        .filter(|name| !name.trim().is_empty())
}

fn add_class(root: &mut Element, class: &str) {
    let classes = root
        .attribute("class")
        .map_or_else(|| class.to_owned(), |others| format!("{others} {class}"));
    root.set_attribute("class", classes);
}

/// Where the first drawing of `markdown` is, without the one for a phone that may follow it: what a tool that works on a picture reads.
pub fn first_drawing(markdown: &str) -> Option<std::ops::Range<usize>> {
    let start = markdown.find("<svg")?;
    let phone = markdown[start..]
        .match_indices("<svg")
        .skip(1)
        .map(|(at, _)| start + at)
        .find(|at| {
            let tag = markdown[*at..].split('>').next().unwrap_or_default();
            tag.contains(r#"data-for="phone""#)
        });
    let end = markdown[start..phone.unwrap_or(markdown.len())].rfind("</svg>")?;
    Some(start..start + end + "</svg>".len())
}

/// [`publishable`] for a drawing already read, before it is shown in a preview.
fn make_publishable(root: &mut Element) {
    Cleaner {
        css: Css::KeepSafe,
        ..Cleaner::default()
    }
    .sanitize(root);
    arrowheads::take_their_colours(root);
}

/// A colour that will not follow the light and dark themes, each named once.
fn literal_colours(element: &Element, problems: &mut Vec<String>) {
    for name in COLOUR_ATTRIBUTES {
        let Some(value) = element.attribute(name).map(str::trim) else {
            continue;
        };
        let follows_the_theme = value.starts_with("var(")
            || value.starts_with("url(#")
            || ["none", "currentColor", "transparent", "inherit"].contains(&value);
        let problem = format!("the colour `{value}` is not a theme variable");
        if !follows_the_theme && !problems.contains(&problem) {
            problems.push(problem);
        }
    }
    for child in element.child_elements() {
        literal_colours(child, problems);
    }
}

/// What happens to a drawing's own CSS.
#[derive(Default, Clone, Copy, PartialEq, Eq)]
enum Css {
    /// Presentation properties become attributes and the rest goes: a cleaned drawing is styled by its shapes alone.
    #[default]
    ToAttributes,
    /// Rules, class names and inline styles stay unless they could load something.
    KeepSafe,
}

#[derive(Default)]
struct Cleaner {
    css: Css,
    removed: BTreeMap<&'static str, usize>,
    colours: BTreeMap<(String, String), usize>,
    kept: BTreeSet<String>,
    warnings: Vec<String>,
    animations: usize,
}

impl Cleaner {
    fn drop_one(&mut self, what: &'static str) {
        *self.removed.entry(what).or_insert(0) += 1;
    }

    fn removals(&self) -> Vec<String> {
        self.removed
            .iter()
            .map(|(what, count)| format!("{what} were removed ({count})"))
            .collect()
    }

    fn warn(&mut self, message: &str) {
        if !self.warnings.iter().any(|existing| existing == message) {
            self.warnings.push(message.to_owned());
        }
    }

    fn sanitize(&mut self, element: &mut Element) {
        self.sanitize_attributes(element);
        let mut kept = Vec::with_capacity(element.children.len());
        for node in std::mem::take(&mut element.children) {
            let Node::Element(mut child) = node else {
                kept.push(node);
                continue;
            };
            if self.keeps_stylesheet(element, &child) {
                child.attributes.clear();
                kept.push(Node::Element(child));
                continue;
            }
            match self.verdict(&child.name) {
                Verdict::Keep => {
                    self.sanitize(&mut child);
                    kept.push(Node::Element(child));
                }
                Verdict::Unwrap => {
                    self.sanitize(&mut child);
                    kept.extend(child.children);
                }
                Verdict::Drop(what, warning) => {
                    self.drop_one(what);
                    if let Some(warning) = warning {
                        self.warn(warning);
                    }
                }
            }
        }
        element.children = kept;
    }

    /// A `<style>` that holds only safe rules. Inside a label an HTML parser reads it by other rules, so there it never stays.
    fn keeps_stylesheet(&self, parent: &Element, child: &Element) -> bool {
        self.css == Css::KeepSafe
            && child.name == "style"
            && !xml::holds_text(&parent.name)
            && child
                .children
                .iter()
                .all(|node| matches!(node, Node::Text(rules) if safe_css(rules, Loads::Nothing)))
    }

    fn verdict(&mut self, name: &str) -> Verdict {
        if ALLOWED_ELEMENTS.contains(&name) {
            return Verdict::Keep;
        }
        match name {
            "metadata" => Verdict::Drop("editor metadata", None),
            "a" | "switch" => Verdict::Unwrap,
            "script" => Verdict::Drop("scripts", Some("A script in the SVG was removed.")),
            "foreignObject" => Verdict::Drop(
                "embedded HTML",
                Some("Embedded HTML (foreignObject) was removed; text in it is gone."),
            ),
            "style" => Verdict::Drop(
                "CSS rules",
                Some(
                    "CSS in a <style> element was removed; class names no longer style anything. Redraw with colours on the shapes.",
                ),
            ),
            "image" => Verdict::Drop(
                "images",
                Some("An <image> was removed; add the picture to the post as an image instead."),
            ),
            name if name.contains(':') => Verdict::Drop("editor metadata", None),
            _ => Verdict::Drop("unsupported elements", None),
        }
    }

    fn sanitize_attributes(&mut self, element: &mut Element) {
        let mut attributes = std::mem::take(&mut element.attributes);
        let keeps_styles = self.css == Css::KeepSafe;
        // CSS in `style` wins over a presentation attribute of the same name, so it is read last.
        if let Some(position) = attributes.iter().position(|(name, value)| {
            name == "style" && !(keeps_styles && safe_css(value, Loads::Nothing))
        }) {
            let (_, style) = attributes.remove(position);
            for declaration in style.split(';') {
                let Some((property, value)) = declaration.split_once(':') else {
                    continue;
                };
                let property = property.trim().to_ascii_lowercase();
                let value = value
                    .trim()
                    .trim_end_matches("!important")
                    .trim()
                    .to_owned();
                if STYLE_PROPERTIES.contains(&property.as_str()) && safe_value(&value) {
                    attributes.retain(|(name, _)| *name != property);
                    attributes.push((property, value));
                } else {
                    self.drop_one("unsupported CSS");
                }
            }
        }
        for (name, value) in attributes {
            let name = if name == "xlink:href" {
                "href".to_owned()
            } else {
                name
            };
            if name == "href" && !value.trim().starts_with('#') {
                self.drop_one("external references");
                self.warn("A link or reference to something outside the drawing was removed.");
                continue;
            }
            if name.starts_with("on") {
                self.drop_one("event handlers");
                continue;
            }
            // An animation can set what the checks here would have refused.
            if name == "attributeName" && !animatable(&value) {
                self.drop_one("unsafe animations");
                continue;
            }
            if keeps_styles && is_a_label(&name) {
                element.set_attribute(&name, value);
                continue;
            }
            let allowed = ALLOWED_ATTRIBUTES.contains(&name.as_str())
                || keeps_styles && STYLED_BY.contains(&name.as_str());
            if !allowed {
                self.drop_one("editor attributes");
                continue;
            }
            if !safe_value(&value) {
                self.drop_one("unsafe values");
                continue;
            }
            element.set_attribute(&name, value);
        }
        if matches!(
            element.name.as_str(),
            "animate" | "animateTransform" | "animateMotion" | "set"
        ) {
            self.animations += 1;
        }
    }

    /// Groups with no attributes only nest; groups with nothing in them draw nothing.
    fn flatten(&mut self, element: &mut Element) {
        for node in &mut element.children {
            if let Node::Element(child) = node {
                self.flatten(child);
            }
        }
        let mut flat = Vec::with_capacity(element.children.len());
        for node in std::mem::take(&mut element.children) {
            match node {
                Node::Element(group) if group.name == "g" && group.attributes.is_empty() => {
                    self.drop_one("redundant groups");
                    flat.extend(group.children);
                }
                Node::Element(group)
                    if matches!(group.name.as_str(), "g" | "defs") && group.children.is_empty() =>
                {
                    self.drop_one("empty groups")
                }
                other => flat.push(other),
            }
        }
        element.children = flat;
    }

    fn remove_unused_definitions(&mut self, root: &mut Element) {
        let mut referenced = HashSet::new();
        collect_references(root, &mut referenced);
        self.drop_unreferenced(root, &referenced);
        // Dropping one definition can orphan another it used (a gradient in a pattern).
        let mut again = HashSet::new();
        collect_references(root, &mut again);
        self.drop_unreferenced(root, &again);
        let mut remaining = std::mem::take(&mut root.children);
        remaining.retain(|node| !matches!(node, Node::Element(child) if child.name == "defs" && child.children.is_empty()));
        root.children = remaining;
    }

    fn drop_unreferenced(&mut self, element: &mut Element, referenced: &HashSet<String>) {
        for node in &mut element.children {
            let Node::Element(child) = node else { continue };
            if child.name == "defs" {
                let before = child.children.len();
                child.children.retain(|inner| match inner {
                    Node::Element(def) => def
                        .attribute("id")
                        .is_some_and(|id| referenced.contains(id)),
                    Node::Text(_) => false,
                });
                for _ in child.children.len()..before {
                    self.drop_one("unused definitions");
                }
            } else {
                self.drop_unreferenced(child, referenced);
            }
        }
    }

    fn map_colours(&mut self, element: &mut Element) {
        for (name, value) in &mut element.attributes {
            if !COLOUR_ATTRIBUTES.contains(&name.as_str()) {
                continue;
            }
            let Some(rgb) = colour::parse(value) else {
                continue;
            };
            let from = colour::hex(rgb);
            match colour::nearest_token(rgb) {
                Some(token) => {
                    *self.colours.entry((from, token.clone())).or_insert(0) += 1;
                    *value = token;
                }
                None => {
                    self.kept.insert(from);
                }
            }
        }
        for node in &mut element.children {
            if let Node::Element(child) = node {
                self.map_colours(child);
            }
        }
    }

    fn note_kept_features(&mut self, root: &Element) {
        let mut found = BTreeSet::new();
        collect_names(root, &mut found);
        let features: Vec<&str> = [
            "linearGradient",
            "radialGradient",
            "filter",
            "mask",
            "pattern",
            "clipPath",
        ]
        .into_iter()
        .filter(|name| found.contains(*name))
        .collect();
        if !features.is_empty() {
            self.warn(&format!(
                "Kept as drawn, not mapped to the theme: {}. A gradient's stops are mapped where a token is close; check it in light and dark.",
                features.join(", ")
            ));
        }
        if !self.kept.is_empty() {
            let count = self.kept.len();
            self.warn(&format!("{count} colour{} had no close theme token and stays as drawn; it will not follow the light and dark themes.", if count == 1 { "" } else { "s" }));
        }
    }
}

enum Verdict {
    Keep,
    Unwrap,
    Drop(&'static str, Option<&'static str>),
}

/// Where a `url()` may point.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Loads {
    /// A definition of the same drawing, `url(#arrow)`.
    Nothing,
    /// This site too, `url(/uploads/a.png)`.
    FromThisSite,
}

/// A value that cannot reach outside the drawing or run anything, however it is spelled: the browser decodes character
/// references in an SVG attribute, and CSS escapes in a presentation value, before it reads either.
fn safe_value(value: &str) -> bool {
    safe_css_value(value, Loads::Nothing)
}

pub(crate) fn safe_css_value(value: &str, loads: Loads) -> bool {
    // A drawing holds thousands of values, nearly all of them numbers and colours. Everything refused below needs one of
    // these characters, or a character reference or an escape that spells one.
    if !value.contains(['&', '\\', ':', '(', '@', '<']) {
        return true;
    }
    if decode(value).contains('\\') {
        return false;
    }
    let read = as_an_address(value);
    read.match_indices([':', '(', '@', '<']).all(|(at, mark)| {
        let (before, from) = read.split_at(at);
        match mark {
            ":" => !before.ends_with("javascript") && !before.ends_with("data"),
            "@" => !from.starts_with("@import"),
            "<" => !from.starts_with("<script"),
            _ if before.ends_with("url") => {
                let address = from[1..].trim_start_matches(['"', '\'']);
                address.starts_with('#')
                    || loads == Loads::FromThisSite
                        && address.starts_with('/')
                        && !address.starts_with("//")
            }
            _ => !before.ends_with("expression"),
        }
    })
}

/// CSS that loads nothing it may not, without the functions and rules that take an address as a string.
pub(crate) fn safe_css(css: &str, loads: Loads) -> bool {
    let read = as_an_address(css);
    // A character reference `decode` does not know would be read by the browser and not here.
    safe_css_value(css, loads)
        && !read.contains(['<', '&'])
        && ![
            "image-set(",
            "cross-fade(",
            "image(",
            "src(",
            "@font-face",
            "@namespace",
            "-moz-binding",
            "behavior:",
        ]
        .iter()
        .any(|rule| read.contains(rule))
}

/// Whether an animation may change the attribute `name`: never an address or an event handler.
pub(crate) fn animatable(name: &str) -> bool {
    let name = as_an_address(name);
    !name.starts_with("on") && !name.ends_with("href")
}

fn collect_references(element: &Element, out: &mut HashSet<String>) {
    for (name, value) in &element.attributes {
        let mut rest = value.as_str();
        while let Some(start) = rest.find("url(#") {
            let after = &rest[start + 5..];
            let end = after.find([')', '"', '\'']).unwrap_or(after.len());
            out.insert(after[..end].to_owned());
            rest = &after[end..];
        }
        if name == "href"
            && let Some(id) = value.strip_prefix('#')
        {
            out.insert(id.to_owned());
        }
        if matches!(name.as_str(), "aria-labelledby" | "aria-describedby") {
            out.extend(value.split_whitespace().map(str::to_owned));
        }
    }
    for child in element.child_elements() {
        collect_references(child, out);
    }
}

fn collect_names(element: &Element, out: &mut BTreeSet<String>) {
    out.insert(element.name.clone());
    for child in element.child_elements() {
        collect_names(child, out);
    }
}

/// Defaults, a root that sizes itself from its `viewBox`, and numbers cut to three decimals.
fn tidy(root: &mut Element) {
    if root.attribute("viewBox").is_some() {
        root.remove_attribute("width");
        root.remove_attribute("height");
    } else if let Some((w, h)) = drawn_size(root) {
        root.set_attribute(
            "viewBox",
            format!("0 0 {} {}", trim_number(w), trim_number(h)),
        );
        root.remove_attribute("width");
        root.remove_attribute("height");
    }
    if root.attribute("xmlns").is_none() {
        root.set_attribute("xmlns", "http://www.w3.org/2000/svg".to_owned());
    }
    tidy_element(root);
}

/// The width and height a drawing declares, when both are plain numbers.
fn drawn_size(root: &Element) -> Option<(f64, f64)> {
    let first = |name: &str| names::numbers(root.attribute(name)?).first().copied();
    Some((first("width")?, first("height")?))
}

const DEFAULTS: [(&str, &str); 6] = [
    ("fill-opacity", "1"),
    ("stroke-opacity", "1"),
    ("opacity", "1"),
    ("stop-opacity", "1"),
    ("fill-rule", "nonzero"),
    ("stroke-miterlimit", "4"),
];

fn tidy_element(element: &mut Element) {
    element.attributes.retain(|(name, value)| {
        !DEFAULTS
            .iter()
            .any(|(default_name, default)| name == default_name && value == default)
    });
    for (name, value) in &mut element.attributes {
        if matches!(
            name.as_str(),
            "d" | "points" | "transform" | "viewBox" | "gradientTransform" | "patternTransform"
        ) {
            *value = round_numbers(value);
        }
    }
    for node in &mut element.children {
        if let Node::Element(child) = node {
            tidy_element(child);
        }
    }
}

fn trim_number(value: f64) -> String {
    let text = format!("{value:.3}");
    text.trim_end_matches('0').trim_end_matches('.').to_owned()
}

/// Cuts every number in `text` to three decimals, leaving the letters, signs and separators as they are.
fn round_numbers(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.char_indices().peekable();
    while let Some((start, ch)) = chars.next() {
        if !(ch.is_ascii_digit() || ch == '.') {
            out.push(ch);
            continue;
        }
        let mut end = start + 1;
        let mut dots = usize::from(ch == '.');
        while let Some(&(at, next)) = chars.peek() {
            if next.is_ascii_digit() || (next == '.' && dots == 0) {
                dots += usize::from(next == '.');
                end = at + 1;
                chars.next();
            } else {
                break;
            }
        }
        let token = &text[start..end];
        let exponent = text[end..].starts_with(['e', 'E']);
        match token.parse::<f64>() {
            Ok(value) if !exponent && token.contains('.') => out.push_str(&trim_number(value)),
            _ => out.push_str(token),
        }
    }
    out
}

/// Semantic ids and the references to them. Returns what changed, the parts a post can address, and the node labels.
fn rename(root: &mut Element) -> (Vec<IdChange>, Vec<Target>, Vec<String>) {
    let (plan, labels) = names::plan(root);
    let mut changes = Vec::new();
    let mut targets = Vec::new();
    let mut mapping = std::collections::HashMap::new();
    let mut index = 0;
    names::walk_mut(root, &mut index, &mut |position, element| {
        let old = element.attribute("id").map(str::to_owned);
        let Some(naming) = plan.get(&position) else {
            let addressable = position > 0
                && !matches!(element.name.as_str(), "title" | "desc")
                && names::definition_prefix(&element.name).is_none()
                && element.name != "defs";
            if let (Some(old), true) = (old, addressable) {
                targets.push(Target {
                    id: old,
                    kind: Kind::Part,
                });
            }
            return;
        };
        if old.as_deref() != Some(naming.id.as_str()) {
            if let Some(old) = old {
                mapping.insert(old.clone(), naming.id.clone());
                changes.push(IdChange {
                    from: old,
                    to: naming.id.clone(),
                });
            }
            element.set_attribute("id", naming.id.clone());
        }
        if let Some(kind) = naming.kind {
            targets.push(Target {
                id: naming.id.clone(),
                kind,
            });
        }
    });
    if !mapping.is_empty() {
        rewrite_references(root, &mapping);
    }
    (changes, targets, labels)
}

fn rewrite_references(element: &mut Element, mapping: &std::collections::HashMap<String, String>) {
    for (name, value) in &mut element.attributes {
        if name == "href" {
            if let Some(new) = value.strip_prefix('#').and_then(|id| mapping.get(id)) {
                *value = format!("#{new}");
            }
        } else if value.contains("url(#") {
            let mut out = String::new();
            let mut rest = value.as_str();
            while let Some(start) = rest.find("url(#") {
                out.push_str(&rest[..start + 5]);
                let after = &rest[start + 5..];
                let end = after.find([')', '"', '\'']).unwrap_or(after.len());
                let id = &after[..end];
                out.push_str(mapping.get(id).map_or(id, String::as_str));
                rest = &after[end..];
            }
            out.push_str(rest);
            *value = out;
        }
    }
    for node in &mut element.children {
        if let Node::Element(child) = node {
            rewrite_references(child, mapping);
        }
    }
}

/// `role="img"`, the name and description when given, and a proposed name when the drawing has none.
fn describe(
    root: &mut Element,
    options: &Options,
    labels: &[String],
) -> (Option<String>, Option<String>, Option<String>) {
    let existing = |root: &Element, name: &str| {
        root.child_elements()
            .find(|child| child.name == name)
            .map(Element::text)
            .filter(|text| !text.is_empty())
    };
    let mut title = existing(root, "title");
    let mut desc = existing(root, "desc");
    root.set_attribute("role", "img".to_owned());
    let insert = |root: &mut Element, name: &str, id: &str, text: &str| {
        root.children
            .retain(|node| !matches!(node, Node::Element(child) if child.name == name));
        let mut element = Element::new(name);
        element.set_attribute("id", id.to_owned());
        element
            .children
            .push(Node::Text(xml::escape_text(text.trim())));
        root.children.insert(0, Node::Element(element));
    };
    if let Some(text) = options
        .desc
        .as_deref()
        .filter(|text| !text.trim().is_empty())
    {
        insert(root, "desc", "svg-desc", text);
        desc = Some(text.trim().to_owned());
    }
    if let Some(text) = options
        .title
        .as_deref()
        .filter(|text| !text.trim().is_empty())
    {
        insert(root, "title", "svg-title", text);
        title = Some(text.trim().to_owned());
    }
    let mut labelled = Vec::new();
    if let Some(title_element) = root.child_elements().find(|child| child.name == "title") {
        labelled.push(
            title_element
                .attribute("id")
                .unwrap_or("svg-title")
                .to_owned(),
        );
    }
    if let Some(desc_element) = root.child_elements().find(|child| child.name == "desc") {
        labelled.push(
            desc_element
                .attribute("id")
                .unwrap_or("svg-desc")
                .to_owned(),
        );
    }
    root.remove_attribute("aria-labelledby");
    if !labelled.is_empty() {
        for node in &mut root.children {
            if let Node::Element(child) = node
                && matches!(child.name.as_str(), "title" | "desc")
                && child.attribute("id").is_none()
            {
                child.set_attribute("id", format!("svg-{}", child.name));
            }
        }
        root.set_attribute("aria-labelledby", labelled.join(" "));
    }
    let proposed = (title.is_none() && !labels.is_empty()).then(|| proposed_title(labels));
    (title, desc, proposed)
}

fn proposed_title(labels: &[String]) -> String {
    let shown: Vec<&str> = labels.iter().take(6).map(String::as_str).collect();
    let more = labels.len().saturating_sub(shown.len());
    let list = match shown.as_slice() {
        [one] => (*one).to_owned(),
        [init @ .., last] => format!("{} and {last}", init.join(", ")),
        [] => String::new(),
    };
    if more > 0 {
        format!("Diagram of {list} and {more} more")
    } else {
        format!("Diagram of {list}")
    }
}

#[cfg(test)]
mod publish_tests;
#[cfg(test)]
mod tests;
