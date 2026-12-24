//! Arrowheads that take the colour of their line.
//!
//! An author draws one `<marker>` whose shape is `stroke="context-stroke"` and uses it on lines of every colour. Safari, and so
//! every browser on an iPhone, does not know `context-stroke` and draws nothing: the lines lose their heads. So what is published
//! has a marker for each colour, with that colour written in it.

use std::collections::{BTreeSet, HashMap};

use super::geometry::property;
use super::xml::{Element, Node};

const PLACES: [&str; 3] = ["marker-start", "marker-mid", "marker-end"];
const PAINTS: [(&str, &str); 2] = [("stroke", "context-stroke"), ("fill", "context-fill")];

/// The paint of a line, as far as the drawing says it: a line painted by a stylesheet has none here.
#[derive(Debug, Clone, Default, PartialEq)]
struct Paint {
    stroke: Option<String>,
    fill: Option<String>,
}

impl Paint {
    fn of(element: &Element, inherited: &Paint) -> Self {
        let own = |name: &str, inherited: &Option<String>| match property(element, name) {
            Some("inherit") | None => inherited.clone(),
            Some(value) => Some(value.to_owned()),
        };
        Self {
            stroke: own("stroke", &inherited.stroke),
            fill: own("fill", &inherited.fill),
        }
    }

    fn named(&self, context: &str) -> Option<&String> {
        match context {
            "context-stroke" => self.stroke.as_ref(),
            "context-fill" => self.fill.as_ref(),
            _ => None,
        }
    }
}

/// A marker that borrows its colour, and the one made of it for each paint it is used with.
struct Head {
    drawn: Element,
    /// The first keeps the author's id.
    made: Vec<(Paint, String)>,
}

/// Gives every marker of `root` that borrows the colour of its line a copy for each colour, and points the lines at them.
pub(super) fn take_their_colours(root: &mut Element) {
    let mut heads = HashMap::new();
    let mut ids = BTreeSet::new();
    find(root, &mut heads, &mut ids);
    if heads.is_empty() {
        return;
    }
    point_lines(root, &Paint::default(), &mut heads, &mut ids);
    put_in_place(root, &heads);
}

fn find(element: &Element, heads: &mut HashMap<String, Head>, ids: &mut BTreeSet<String>) {
    if let Some(id) = element.attribute("id") {
        ids.insert(id.to_owned());
        if element.name == "marker" && borrows(element) {
            heads.entry(id.to_owned()).or_insert_with(|| Head {
                drawn: element.clone(),
                made: Vec::new(),
            });
        }
    }
    for child in element.child_elements() {
        find(child, heads, ids);
    }
}

fn borrows(element: &Element) -> bool {
    PAINTS
        .iter()
        .any(|(name, _)| property(element, name).is_some_and(is_borrowed))
        || element.child_elements().any(borrows)
}

fn is_borrowed(value: &str) -> bool {
    PAINTS.iter().any(|(_, context)| *context == value)
}

fn point_lines(
    element: &mut Element,
    inherited: &Paint,
    heads: &mut HashMap<String, Head>,
    ids: &mut BTreeSet<String>,
) {
    if element.name == "marker" {
        return;
    }
    let paint = Paint::of(element, inherited);
    for place in PLACES {
        let Some(id) = element.attribute(place).and_then(referenced) else {
            continue;
        };
        let Some(head) = heads.get_mut(id) else {
            continue;
        };
        let made = head.made.iter().find(|(known, _)| *known == paint);
        let name = match made {
            Some((_, name)) => name.clone(),
            None => {
                let name = if head.made.is_empty() {
                    id.to_owned()
                } else {
                    unused(id, ids)
                };
                head.made.push((paint.clone(), name.clone()));
                name
            }
        };
        element.set_attribute(place, format!("url(#{name})"));
    }
    for node in &mut element.children {
        if let Node::Element(child) = node {
            point_lines(child, &paint, heads, ids);
        }
    }
}

fn referenced(value: &str) -> Option<&str> {
    let address = value.trim().strip_prefix("url(")?.strip_suffix(')')?;
    address.trim_matches(['"', '\'', ' ']).strip_prefix('#')
}

fn unused(id: &str, ids: &mut BTreeSet<String>) -> String {
    let name = (2..)
        .map(|number| format!("{id}-{number}"))
        .find(|name| !ids.contains(name))
        .expect("a number that is not taken");
    ids.insert(name.clone());
    name
}

fn put_in_place(element: &mut Element, heads: &HashMap<String, Head>) {
    let mut children = Vec::with_capacity(element.children.len());
    for node in std::mem::take(&mut element.children) {
        let Node::Element(mut child) = node else {
            children.push(node);
            continue;
        };
        let head = (child.name == "marker")
            .then(|| heads.get(child.attribute("id")?))
            .flatten()
            .filter(|head| !head.made.is_empty());
        if let Some(head) = head {
            children.extend(head.made.iter().map(|(paint, name)| {
                let mut made = head.drawn.clone();
                made.set_attribute("id", name.clone());
                paint_with(&mut made, paint);
                Node::Element(made)
            }));
        } else {
            put_in_place(&mut child, heads);
            children.push(Node::Element(child));
        }
    }
    element.children = children;
}

fn paint_with(element: &mut Element, paint: &Paint) {
    for (name, _) in PAINTS {
        let colour = property(element, name).and_then(|value| paint.named(value));
        if let Some(colour) = colour.cloned() {
            write_property(element, name, colour);
        }
    }
    for node in &mut element.children {
        if let Node::Element(child) = node {
            paint_with(child, paint);
        }
    }
}

/// Writes a paint where it was read: an inline style wins over an attribute, so a colour beside one would not be seen.
fn write_property(element: &mut Element, name: &str, colour: String) {
    let styled = element.attribute("style").map(|style| {
        style
            .split(';')
            .map(|declaration| match declaration.split_once(':') {
                Some((property, _)) if property.trim() == name => format!("{name}:{colour}"),
                _ => declaration.to_owned(),
            })
            .collect::<Vec<_>>()
            .join(";")
    });
    match styled {
        Some(style) if Some(style.as_str()) != element.attribute("style") => {
            element.set_attribute("style", style);
        }
        _ => element.set_attribute(name, colour),
    }
}

#[cfg(test)]
mod tests {
    use super::super::xml::{parse, write_as_drawn};
    use super::*;

    fn published(svg: &str) -> String {
        let mut root = parse(svg).expect("a drawing");
        take_their_colours(&mut root);
        write_as_drawn(&root).replace('\n', "")
    }

    #[test]
    fn a_head_used_on_lines_of_two_colours_becomes_two() {
        let svg = r##"<svg><defs><marker id="e"><path stroke="context-stroke"/></marker></defs><path stroke="red" marker-end="url(#e)"/><g stroke="blue"><line marker-start="url(#e)"/><line marker-end="url(#e)"/></g><line stroke="red" marker-end="url(#e)"/></svg>"##;
        assert_eq!(
            published(svg),
            r##"<svg><defs><marker id="e"><path stroke="red"/></marker><marker id="e-2"><path stroke="blue"/></marker></defs><path stroke="red" marker-end="url(#e)"/><g stroke="blue"><line marker-start="url(#e-2)"/><line marker-end="url(#e-2)"/></g><line stroke="red" marker-end="url(#e)"/></svg>"##
        );
    }

    #[test]
    fn a_new_id_is_one_the_drawing_does_not_have() {
        let svg = r##"<svg><marker id="e" style="opacity:1;stroke:context-stroke"/><g id="e-2"/><path stroke="red" marker-end="url(#e)"/><path style="stroke:blue" marker-end="url(#e)"/></svg>"##;
        let published = published(svg);
        assert!(
            published.contains(r#"<marker id="e" style="opacity:1;stroke:red"/>"#),
            "{published}"
        );
        assert!(
            published.contains(r#"<marker id="e-3" style="opacity:1;stroke:blue"/>"#),
            "{published}"
        );
    }

    #[test]
    fn a_head_with_a_colour_of_its_own_and_a_line_painted_by_a_stylesheet_stay_as_drawn() {
        for svg in [
            r##"<svg><marker id="e"><path fill="red"/></marker><path stroke="blue" marker-end="url(#e)"/></svg>"##,
            r##"<svg><marker id="e"><path stroke="context-stroke"/></marker><path class="k" marker-end="url(#e)"/></svg>"##,
        ] {
            assert_eq!(published(svg), svg);
        }
    }
}
