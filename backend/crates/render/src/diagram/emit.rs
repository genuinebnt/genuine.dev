//! Draws a layout as an SVG in the site's tokens: nodes and edges are groups with ids a post can animate, and every colour is a
//! theme variable, so the picture follows the light and dark themes.

use super::Spec;
use super::layout::{LABEL_LINE, Layout, PlacedEdge, label_size};
use super::verify::label_box;

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn number(value: f64) -> String {
    let text = format!("{:.1}", (value * 10.0).round() / 10.0);
    text.trim_end_matches('0').trim_end_matches('.').to_owned()
}

/// The arrows from the bottom up: one that runs through the words of another is drawn under it, so its line stops at them.
fn bottom_up(edges: &[PlacedEdge]) -> Vec<&PlacedEdge> {
    let runs_through = |line: &PlacedEdge, words: &PlacedEdge| {
        !words.label.is_empty() && {
            let area = label_box(words);
            line.curve.iter().any(|&point| area.contains(point))
        }
    };
    let mut left: Vec<&PlacedEdge> = edges.iter().collect();
    let mut order = Vec::with_capacity(edges.len());
    while !left.is_empty() {
        let is_free = |at: &usize| {
            (0..left.len()).all(|other| other == *at || !runs_through(left[other], left[*at]))
        };
        // Two that run through each other's words have no right order.
        let next = (0..left.len()).find(is_free).unwrap_or(0);
        order.push(left.remove(next));
    }
    order
}

/// The words of a `<text>` that starts at `x`, a line under a line.
fn push_lines(out: &mut String, lines: &[String], x: &str) {
    if let [line] = lines {
        return out.push_str(&escape(line));
    }
    for (index, line) in lines.iter().enumerate() {
        // The first line keeps the text's own `dy`, which one here would replace.
        let step = if index == 0 {
            String::new()
        } else {
            format!(" dy=\"{}\"", number(LABEL_LINE))
        };
        out.push_str(&format!("<tspan x=\"{x}\"{step}>{}</tspan>", escape(line)));
    }
}

pub(super) fn svg(spec: &Spec, placed: &Layout) -> String {
    let title = spec
        .title
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty());
    let desc = spec
        .desc
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty());
    let mut labelled = Vec::new();
    if title.is_some() {
        labelled.push("svg-title");
    }
    if desc.is_some() {
        labelled.push("svg-desc");
    }
    let mut out = format!(
        "<svg viewBox=\"0 0 {} {}\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\"",
        placed.width, placed.height
    );
    if !labelled.is_empty() {
        out.push_str(&format!(" aria-labelledby=\"{}\"", labelled.join(" ")));
    }
    out.push_str(">\n");
    if let Some(title) = title {
        out.push_str(&format!(
            "  <title id=\"svg-title\">{}</title>\n",
            escape(title)
        ));
    }
    if let Some(desc) = desc {
        out.push_str(&format!(
            "  <desc id=\"svg-desc\">{}</desc>\n",
            escape(desc)
        ));
    }
    out.push_str("  <defs>\n    <marker id=\"arrow\" viewBox=\"0 0 10 10\" refX=\"9\" refY=\"5\" markerWidth=\"7\" markerHeight=\"7\" orient=\"auto-start-reverse\">\n      <path d=\"M0 1L9 5L0 9z\" fill=\"var(--dim)\"/>\n    </marker>\n  </defs>\n");
    for group in &placed.groups {
        let area = &group.area;
        out.push_str(&format!(
            "  <g id=\"{}\">\n    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"14\" fill=\"var(--fg)\" fill-opacity=\"0.03\" stroke=\"var(--line)\" stroke-width=\"1.4\"/>\n",
            group.id,
            number(area.left),
            number(area.top),
            number(area.right - area.left),
            number(area.bottom - area.top)
        ));
        out.push_str(&format!(
            "    <text x=\"{}\" y=\"{}\" text-anchor=\"middle\" dy=\".35em\" font-family=\"var(--mono)\" font-size=\"12\" fill=\"var(--mut)\">{}</text>\n  </g>\n",
            number(group.name_at.0),
            number(group.name_at.1),
            escape(&group.name)
        ));
    }
    for edge in bottom_up(&placed.edges) {
        out.push_str(&format!("  <g id=\"{}\">\n", edge.id));
        out.push_str(&format!(
            "    <path d=\"{}\" fill=\"none\" stroke=\"var(--dim)\" stroke-width=\"1.5\"{} marker-end=\"url(#arrow)\"/>\n",
            edge.path,
            if edge.dashed { " stroke-dasharray=\"5 4\"" } else { "" }
        ));
        if !edge.label.is_empty() {
            let (x, y) = (number(edge.label_at.0), edge.label_at.1);
            let top = y - (edge.label.len() - 1) as f64 * LABEL_LINE / 2.0;
            // The page's colour behind the words, so the line stops at them instead of running through.
            let (width, height) = label_size(&edge.label);
            out.push_str(&format!(
                "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"4\" fill=\"var(--bg)\"/>\n",
                number(edge.label_at.0 - width / 2.0 - 3.0),
                number(y - height / 2.0),
                number(width + 6.0),
                number(height)
            ));
            out.push_str(&format!(
                "    <text x=\"{x}\" y=\"{}\" text-anchor=\"middle\" dy=\".35em\" font-family=\"var(--mono)\" font-size=\"11\" fill=\"var(--mut)\">",
                number(top)
            ));
            push_lines(&mut out, &edge.label, &x);
            out.push_str("</text>\n");
        }
        out.push_str("  </g>\n");
    }
    for node in &placed.nodes {
        let x = number(node.x + node.width / 2.0);
        let top = node.y + (node.height - (node.label.len() - 1) as f64 * LABEL_LINE) / 2.0;
        out.push_str(&format!("  <g id=\"node-{}\">\n", node.id));
        out.push_str(&format!(
            "    <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"8\" fill=\"var(--panel)\" stroke=\"var(--{})\" stroke-width=\"1.5\"/>\n",
            number(node.x),
            number(node.y),
            number(node.width),
            number(node.height),
            node.tone.token()
        ));
        out.push_str(&format!(
            "    <text x=\"{x}\" y=\"{}\" text-anchor=\"middle\" dy=\".35em\" font-family=\"var(--mono)\" font-size=\"12\" fill=\"var(--fg)\">",
            number(top)
        ));
        push_lines(&mut out, &node.label, &x);
        out.push_str("</text>\n");
        out.push_str("  </g>\n");
    }
    out.push_str("</svg>");
    out
}
