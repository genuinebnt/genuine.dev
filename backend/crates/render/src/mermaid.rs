//! `:::mermaid` drawn on the server, so a page carries the finished drawing and a reader's browser loads nothing for it.
//!
//! The colours are the page's variables, so one drawing serves every theme. The editor's WASM build leaves the drawing out (the
//! `charts` feature): there Mermaid itself draws the chart that is being written.

use std::sync::LazyLock;

use merman::render::{SvgEnvironment, SvgRequest};
use merman::svg::SvgRenderOptions;
use merman::{
    MermaidEngine, OperationControl, ParseOptions, RenderOutput, RenderRequest, Renderer,
    SourcePresentationConfig,
};

use crate::html;
use crate::svg::{self, figure};

/// Stands in for the page's variables while a chart is drawn: the drawing code reads and mixes colours, which a variable is not.
const COLOURS: [(&str, &str); 6] = [
    (BG, "var(--bg)"),
    (PANEL, "var(--panel)"),
    (RAISE, "var(--raise)"),
    (LINE, "var(--line)"),
    (FG, "var(--fg)"),
    (MUTED, "var(--mut)"),
];
const BG: &str = "#fe0101";
const PANEL: &str = "#fe0202";
const RAISE: &str = "#fe0303";
const LINE: &str = "#fe0404";
const FG: &str = "#fe0505";
const MUTED: &str = "#fe0606";
/// The page's `--mono` as the drawing code names it, in an attribute and in a style sheet.
const FONT: &str = "JetBrains Mono, monospace";
const FONT_AS_WRITTEN: [&str; 2] = [
    "&quot;JetBrains Mono&quot;, monospace",
    "JetBrains Mono,monospace",
];
/// Every sign of the font is this wide, in parts of its size.
const SIGN_WIDTH: f64 = 0.6;
/// From here on come the scripts and pictures the font does not have.
const FIRST_FOREIGN_SIGN: char = '\u{2e80}';
const TEXT_PX: f64 = 13.0;
/// Put between the signs of `!=` while the chart is laid out, or a label breaks its line between them.
const JOINER: char = '\u{2060}';

/// The column of a phone, and the smallest text it shows, as `.fig-strip` draws it. A row of boxes wider than that is drawn from
/// top to bottom as well.
const PHONE_COLUMN: f64 = 360.0;
const READABLE_PX: f64 = 11.0;

static WIDE: LazyLock<Renderer> =
    LazyLock::new(|| renderer(serde_json::json!({ "mirrorActors": false }), 16.0));
/// Sequence charts for a narrow column: the lifelines stand close, and what is said between them is broken into lines.
static NARROW: LazyLock<Renderer> = LazyLock::new(|| {
    let close = serde_json::json!({
        "mirrorActors": false, "wrap": true, "width": 110, "height": 44, "actorMargin": 20, "messageMargin": 28,
        "diagramMarginX": 4, "diagramMarginY": 12,
        "actorFontSize": TEXT_PX, "messageFontSize": TEXT_PX, "noteFontSize": TEXT_PX
    });
    renderer(close, TEXT_PX)
});

/// `sequence_text` is the size of the words in a sequence chart, which take Mermaid's general one; other charts have the theme's.
fn renderer(sequence: serde_json::Value, sequence_text: f64) -> Renderer {
    let theme = serde_json::json!({
        "fontFamily": FONT, "fontSize": format!("{TEXT_PX}px"), "background": BG,
        "primaryColor": PANEL, "primaryBorderColor": LINE, "primaryTextColor": FG,
        "secondaryColor": RAISE, "secondaryBorderColor": LINE, "secondaryTextColor": FG,
        "tertiaryColor": RAISE, "tertiaryBorderColor": LINE, "tertiaryTextColor": FG,
        "mainBkg": PANEL, "nodeBorder": LINE, "nodeTextColor": FG,
        "lineColor": MUTED, "textColor": FG, "titleColor": FG, "edgeLabelBackground": BG,
        "clusterBkg": RAISE, "clusterBorder": LINE,
        "actorBkg": PANEL, "actorBorder": LINE, "actorTextColor": FG, "actorLineColor": LINE,
        "activationBkgColor": RAISE, "activationBorderColor": LINE, "sequenceNumberColor": BG,
        "signalColor": MUTED, "signalTextColor": MUTED,
        "labelBoxBkgColor": RAISE, "labelBoxBorderColor": LINE, "labelTextColor": FG, "loopTextColor": MUTED,
        "noteBkgColor": RAISE, "noteBorderColor": LINE, "noteTextColor": FG
    });
    let config = serde_json::json!({
        "theme": "base",
        "fontFamily": FONT,
        "fontSize": sequence_text,
        "htmlLabels": false,
        "flowchart": { "curve": "basis", "padding": 12, "nodeSpacing": 46, "rankSpacing": 52, "htmlLabels": false },
        "sequence": sequence,
        "themeVariables": theme,
    });
    Renderer::new()
        .with_presentation_engine(
            MermaidEngine::new().with_site_config(SourcePresentationConfig::from_value(config)),
        )
        .with_parse_options(ParseOptions::strict())
}

/// The block for the page, or why Mermaid's text could not be drawn.
pub(crate) fn figure(source: &str) -> Result<String, String> {
    let key = figure::fingerprint(source);
    let wide = Chart::draw(&WIDE, source, &format!("chart-{key:x}"))?;
    let tall = (!wide.fits_a_phone())
        .then(|| narrow(source, &format!("chart-{key:x}-tall")))
        .flatten();
    let runs = direction(source);
    let strips = match tall {
        Some(tall) => wide.strip("flow-wide", runs) + &tall.strip("flow-tall", runs.map(|_| "TB")),
        None => wide.strip("flow-only", runs),
    };
    Ok(format!(
        r#"<div class="mermaid-wrap flow">{strips}{}</div>"#,
        html::OPEN_FIGURE
    ))
}

/// The chart laid out for a phone; `None` for one that has no such layout.
fn narrow(source: &str, id: &str) -> Option<Chart> {
    if let Some(stacked) = stacked_flowchart(source) {
        // Turned and still too wide, it would scroll and be long as well: a row that scrolls reads better.
        return Chart::draw(&WIDE, &stacked, id)
            .ok()
            .filter(Chart::fits_a_phone);
    }
    is_sequence(source)
        .then(|| Chart::draw(&NARROW, source, id).ok())
        .flatten()
}

struct Chart {
    svg: String,
    size: Option<figure::Measure>,
}

impl Chart {
    /// `id` begins the name of every arrowhead: a page takes the first element with a name.
    fn draw(renderer: &Renderer, source: &str, id: &str) -> Result<Self, String> {
        let page_font = SvgEnvironment::deterministic().with_line_width_measurer(|text, style| {
            text.chars().all(|sign| sign < FIRST_FOREIGN_SIGN).then(|| {
                let signs = text.chars().filter(|sign| *sign != JOINER).count();
                signs as f64 * SIGN_WIDTH * style.font_size
            })
        });
        let options = SvgRenderOptions {
            diagram_id: Some(id.to_owned()),
            ..Default::default()
        };
        let request = SvgRequest::from_environment(page_font).with_options(options);
        let source = source.replace("!=", &format!("!{JOINER}="));
        let drawn = renderer
            .render(RenderRequest::svg(
                &source,
                OperationControl::new(),
                request,
            ))
            .map_err(|error| error.to_string())?;
        let RenderOutput::Svg(Some(chart)) = drawn else {
            return Err("there is no diagram in it".to_owned());
        };
        let safe =
            svg::publishable(&in_page_colours(chart.svg())).map_err(|error| error.to_string())?;
        let svg = html::without_blank_lines(&without_unused_symbols(&safe.svg));
        Ok(Self {
            size: figure::measure(&svg),
            svg,
        })
    }

    fn fits_a_phone(&self) -> bool {
        self.size
            .is_none_or(|size| size.width_to_read_at(READABLE_PX) <= PHONE_COLUMN)
    }

    /// `runs` tells the page which end of a drawing that scrolls to start at (`lib/figureStart.ts`).
    fn strip(&self, class: &str, runs: Option<&str>) -> String {
        let runs = runs.map_or_else(String::new, |runs| format!(r#" data-runs="{runs}""#));
        format!(
            r#"<div class="fig-strip {class}"{runs}{}>{}</div>"#,
            figure::size_style(self.size.as_slice()),
            self.svg
        )
    }
}

fn in_page_colours(svg: &str) -> String {
    let mut svg = svg.replace(JOINER, "");
    for (stand_in, variable) in COLOURS {
        svg = svg
            .replace(stand_in, variable)
            .replace(&stand_in.to_uppercase(), variable);
    }
    for written in FONT_AS_WRITTEN {
        svg = svg.replace(written, "var(--mono)");
    }
    // Some charts size their text in a style sheet, where `figure::measure` does not look.
    if svg.contains("<style") {
        svg = svg.replacen("<svg ", &format!(r#"<svg font-size="{TEXT_PX}px" "#), 1);
    }
    svg
}

/// Mermaid puts its pictures of a computer, a database and a clock in every sequence chart, used or not, and they are most of its size.
fn without_unused_symbols(svg: &str) -> String {
    const END: &str = "</symbol>";
    let mut kept = String::with_capacity(svg.len());
    let mut rest = svg;
    while let Some(start) = rest.find("<symbol") {
        let Some(length) = rest[start..].find(END) else {
            break;
        };
        let (before, from_symbol) = rest.split_at(start);
        let (symbol, after) = from_symbol.split_at(length + END.len());
        kept.push_str(before);
        let name = symbol
            .split_once(" id=\"")
            .and_then(|(_, id)| id.split('"').next());
        if name.is_some_and(|name| svg.contains(&format!("#{name}"))) {
            kept.push_str(symbol);
        }
        rest = after;
    }
    kept + rest
}

/// The first two words of the line that opens a flowchart, with the direction it runs in.
fn opening(line: &str) -> Option<&str> {
    let mut words = line.split_whitespace();
    let kind = words.next()?;
    (kind == "graph" || kind.starts_with("flowchart"))
        .then(|| words.next())
        .flatten()
        .map(|direction| direction.trim_end_matches(';'))
}

/// The direction a chart runs in; down is Mermaid's own default. A sequence chart has none: it starts at its left edge.
fn direction(source: &str) -> Option<&'static str> {
    if is_sequence(source) {
        return None;
    }
    let written = source.lines().find_map(|line| {
        opening(line).or_else(|| line.trim().strip_prefix("direction ").map(str::trim))
    });
    Some(match written {
        Some("LR") => "LR",
        Some("RL") => "RL",
        Some("BT") => "BT",
        _ => "TB",
    })
}

fn is_sequence(source: &str) -> bool {
    source
        .lines()
        .any(|line| line.trim_start().starts_with("sequenceDiagram"))
}

/// A flowchart that runs across, turned to run down. A group that sets a direction of its own keeps it.
fn stacked_flowchart(source: &str) -> Option<String> {
    let line = source.lines().find(|line| opening(line).is_some())?;
    let direction = opening(line).filter(|direction| matches!(*direction, "LR" | "RL"))?;
    let turned = line.replacen(&format!(" {direction}"), " TB", 1);
    Some(source.replacen(line, &turned, 1))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ACROSS: &str = "graph LR\n  A[one long name] --> B[two long name] --> C[three long name] --> D[four long name]";

    #[test]
    fn a_drawing_takes_its_colours_and_font_from_the_page() {
        for source in [
            "graph TD\n  A[Client] -->|asks| B[Gateway]\n  B --> A",
            "graph TD\n  A --> A",
            "sequenceDiagram\n  A->>B: hello\n  Note over A,B: a word",
            "stateDiagram-v2\n  [*] --> Idle",
        ] {
            let html = figure(source).expect("a chart");
            assert!(html.contains("var(--panel)"), "{html}");
            assert!(html.contains("var(--mono)"), "{html}");
            assert!(!html.to_lowercase().contains("#fe0"), "{html}");
        }
    }

    #[test]
    fn a_wide_row_of_boxes_runs_down_on_a_phone() {
        let html = figure(ACROSS).expect("a chart");
        assert!(html.contains(r#"class="fig-strip flow-wide" data-runs="LR""#));
        assert!(html.contains(r#"class="fig-strip flow-tall" data-runs="TB""#));
        let short = figure("graph LR\n  A --> B").expect("a chart");
        assert!(short.contains("flow-only") && !short.contains("flow-tall"));
    }

    #[test]
    fn two_layouts_of_a_chart_share_no_id() {
        let html = figure(ACROSS).expect("a chart");
        let mut ids: Vec<&str> = html
            .split(" id=\"")
            .skip(1)
            .filter_map(|rest| rest.split('"').next())
            .collect();
        let all = ids.len();
        ids.sort_unstable();
        ids.dedup();
        assert!(all > 2);
        assert_eq!(ids.len(), all);
    }

    #[test]
    fn a_label_does_not_break_inside_an_operator() {
        let html = figure("graph TD\n  A[\"B2: moved = k != 1\"] --> B").expect("a chart");
        assert!(html.contains("!= 1"), "{html}");
        assert!(!html.contains(JOINER));
    }

    #[test]
    fn a_note_in_a_narrow_chart_keeps_its_words_whole() {
        let html = figure("sequenceDiagram\n  participant A as Buffer pool\n  participant B as Data file\n  Note over A: first change since checkpoint\n  A->>B: one page of it")
            .expect("a chart");
        assert!(html.contains("flow-tall"), "{html}");
        assert!(!html.contains("checkpoin-"), "{html}");
    }

    #[test]
    fn only_the_symbols_in_use_are_kept() {
        let svg = r##"<svg><defs><symbol id="a"><g/></symbol><symbol id="b"><g/></symbol></defs><use href="#b"/></svg>"##;
        assert_eq!(
            without_unused_symbols(svg),
            r##"<svg><defs><symbol id="b"><g/></symbol></defs><use href="#b"/></svg>"##
        );
        let html = figure("sequenceDiagram\n  A->>B: hello").expect("a chart");
        assert!(!html.contains("<symbol"), "{html}");
    }

    #[test]
    fn text_that_is_no_chart_says_why() {
        assert!(figure("graph LR\n  A[[[ -->").is_err());
        assert!(figure("").is_err());
    }

    #[test]
    fn only_the_charts_own_direction_turns() {
        let grouped = "flowchart LR\n  subgraph one\n    direction LR\n    A --> B\n  end";
        assert_eq!(
            stacked_flowchart(grouped).as_deref(),
            Some("flowchart TB\n  subgraph one\n    direction LR\n    A --> B\n  end")
        );
        assert_eq!(stacked_flowchart("graph TD\n  A --> B"), None);
        assert_eq!(direction("stateDiagram-v2\n  direction LR"), Some("LR"));
    }
}
