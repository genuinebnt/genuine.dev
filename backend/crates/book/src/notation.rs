//! Written notations the site draws in the reader's browser: Mermaid charts and LaTeX formulas.

use std::sync::LazyLock;

use math_core::{LatexToMathML, MathCoreConfig, MathDisplay};
use merman::{
    MermaidEngine, OperationControl, ParseOptions, RenderOutput, RenderRequest, Renderer,
    SourcePresentationConfig, SvgRequest,
};

use crate::drawing::{self, PAPER, Picture, resolve};
use crate::xml::escape_attribute;

static MERMAID: LazyLock<Renderer> = LazyLock::new(|| {
    let ink = resolve("var(--fg)");
    let quiet = resolve("var(--dim)");
    let line = resolve("var(--line)");
    let surface = resolve("var(--raise)");
    let accent = resolve("var(--acc)");
    let mono = resolve("var(--mono)");
    // Sized for a phone's column: what the site scrolls sideways has to fit a page here.
    let config = serde_json::json!({
        "theme": "base",
        "fontFamily": mono,
        "htmlLabels": false,
        "flowchart": { "curve": "basis", "padding": 12, "nodeSpacing": 28, "rankSpacing": 40, "wrappingWidth": 150, "htmlLabels": false },
        "sequence": {
            "mirrorActors": false, "wrap": true, "width": 120, "height": 44, "actorMargin": 34, "messageMargin": 30,
            "actorFontSize": 13, "messageFontSize": 12, "noteFontSize": 12, "diagramMarginX": 4, "diagramMarginY": 4
        },
        "xyChart": { "width": 460, "height": 300 },
        "themeVariables": {
            "fontFamily": mono, "fontSize": "13px", "background": PAPER,
            "primaryColor": surface, "primaryBorderColor": line, "primaryTextColor": ink,
            "secondaryColor": surface, "secondaryBorderColor": line, "secondaryTextColor": ink,
            "tertiaryColor": surface, "tertiaryBorderColor": line, "tertiaryTextColor": ink,
            "mainBkg": surface, "nodeBorder": line, "nodeTextColor": ink,
            "lineColor": quiet, "textColor": ink, "titleColor": ink, "edgeLabelBackground": PAPER,
            "clusterBkg": PAPER, "clusterBorder": line,
            "actorBkg": surface, "actorBorder": accent, "actorTextColor": ink, "actorLineColor": line,
            "signalColor": quiet, "signalTextColor": ink,
            "labelBoxBkgColor": surface, "labelBoxBorderColor": line, "labelTextColor": ink, "loopTextColor": quiet,
            "noteBkgColor": surface, "noteBorderColor": line, "noteTextColor": ink
        }
    });
    Renderer::new()
        .with_presentation_engine(
            MermaidEngine::new().with_site_config(SourcePresentationConfig::from_value(config)),
        )
        .with_parse_options(ParseOptions::strict())
});

/// A phone's column, near enough: a flowchart wider than this is drawn from top to bottom instead.
const COLUMN: f32 = 440.0;

/// Draws a Mermaid chart; `None` for one it cannot draw.
pub(crate) fn mermaid(source: &str) -> Option<Picture> {
    let drawn = mermaid_picture(source)?;
    if drawn.width <= COLUMN {
        return Some(drawn);
    }
    let stacked = stacked_flowchart(source).and_then(|source| mermaid_picture(&source));
    Some(
        stacked
            .filter(|stacked| stacked.width < drawn.width)
            .unwrap_or(drawn),
    )
}

fn mermaid_picture(source: &str) -> Option<Picture> {
    let request = RenderRequest::svg(source, OperationControl::new(), SvgRequest::default());
    match MERMAID.render(request) {
        Ok(RenderOutput::Svg(Some(chart))) => drawing::from_source(chart.svg()),
        Ok(_) => None,
        Err(error) => {
            tracing::warn!(%error, "a Mermaid chart could not be drawn for a book");
            None
        }
    }
}

/// The flowchart with its direction turned from across to down (`stackedFlowchart` in `mermaidSource.ts`).
fn stacked_flowchart(source: &str) -> Option<String> {
    let mut turned = false;
    let lines: Vec<String> = source
        .lines()
        .map(|line| {
            let mut words = line.split_whitespace();
            let opens = words
                .next()
                .is_some_and(|w| w == "graph" || w.starts_with("flowchart"));
            match words.next() {
                Some(direction @ ("LR" | "RL")) if opens && !turned => {
                    turned = true;
                    line.replacen(direction, "TB", 1)
                }
                _ => line.to_owned(),
            }
        })
        .collect();
    turned.then(|| lines.join("\n"))
}

static MATH: LazyLock<Option<LatexToMathML>> = LazyLock::new(|| {
    let config = MathCoreConfig {
        xml_namespace: true,
        ..MathCoreConfig::default()
    };
    LatexToMathML::new(config, Vec::new()).ok()
});

/// More signs than this do not fit across a phone's page.
const FORMULA_MAX: usize = 26;

/// A LaTeX formula as MathML with its source as the spoken alternative; `None` for one it cannot read. No reader breaks a
/// formula across lines, so a long one is written as several, each starting at a sign it may be broken before.
pub(crate) fn math(latex: &str, display: bool) -> Option<String> {
    let whole = mathml(latex, display)?;
    if signs(&whole) <= FORMULA_MAX {
        return Some(whole);
    }
    let parts = breakable(latex);
    if parts.len() == 1 {
        return Some(whole);
    }
    let written: Option<Vec<String>> = parts
        .iter()
        .enumerate()
        // The empty group keeps the room around an operator that starts a line.
        .map(|(index, part)| {
            mathml(
                &format!("{}{part}", if index == 0 { "" } else { "{} " }),
                false,
            )
        })
        .collect();
    Some(written.map_or(whole, |parts| parts.join(" ")))
}

fn mathml(latex: &str, display: bool) -> Option<String> {
    let mode = if display {
        MathDisplay::Block
    } else {
        MathDisplay::Inline
    };
    let mathml = MATH
        .as_ref()?
        .convert_with_local_state(latex, mode)
        .inspect_err(|error| tracing::warn!(?error, "a formula could not be read for a book"))
        .ok()?
        .mathml
        // Names HTML knows; an XML file has to write the characters themselves.
        .replace("&ApplyFunction;", "\u{2061}")
        .replace("&InvisibleTimes;", "\u{2062}")
        // The book format allows these two only on tables; the style sheet says the same.
        .replace(
            "<mrow displaystyle=\"true\" scriptlevel=\"0\"",
            "<mrow class=\"set-out\"",
        )
        .replace("<mfrac displaystyle=\"true\"", "<mfrac class=\"set-out\"");
    let said = escape_attribute(latex.trim_start_matches("{} "));
    Some(mathml.replacen("<math", &format!("<math alttext=\"{said}\""), 1))
}

fn signs(mathml: &str) -> usize {
    let mut in_tag = false;
    mathml
        .chars()
        .filter(|ch| {
            in_tag = (in_tag || *ch == '<') && *ch != '>';
            !in_tag && *ch != '>' && !ch.is_whitespace()
        })
        .count()
}

/// Relations and operators a formula may go on to the next line before.
const BREAKS_BEFORE: &[&str] = &[
    "iff",
    "implies",
    "Rightarrow",
    "Leftrightarrow",
    "to",
    "rightarrow",
    "le",
    "leq",
    "ge",
    "geq",
    "ne",
    "neq",
    "approx",
    "equiv",
    "sim",
    "propto",
    "ll",
    "gg",
    "in",
    "land",
    "wedge",
    "lor",
    "vee",
    "cdot",
    "times",
    "div",
    "pm",
    "cup",
    "cap",
];

/// The formula cut before each operator that is not inside a group. One laid out in rows is left whole.
fn breakable(latex: &str) -> Vec<&str> {
    if latex.contains("\\begin") || latex.contains("\\\\") || latex.contains('&') {
        return vec![latex];
    }
    let mut parts = Vec::new();
    let (mut start, mut depth) = (0_usize, 0_usize);
    let mut before = None;
    let mut chars = latex.char_indices().peekable();
    while let Some((at, ch)) = chars.next() {
        let mut breaks = false;
        match ch {
            '{' => depth += 1,
            '}' => depth = depth.saturating_sub(1),
            '\\' => {
                let name = latex[at + 1..]
                    .split(|ch: char| !ch.is_ascii_alphabetic())
                    .next()
                    .unwrap_or_default();
                for _ in 0..name.len().max(1) {
                    chars.next();
                }
                match name {
                    "left" => depth += 1,
                    "right" => depth = depth.saturating_sub(1),
                    _ => breaks = BREAKS_BEFORE.contains(&name),
                }
            }
            // A sign after another operator, an opening bracket or a script mark belongs to what follows it.
            '=' | '<' | '>' | '+' | '-' => {
                breaks = before.is_some_and(|ch: char| !"=<>+-(^_[,".contains(ch))
            }
            _ => {}
        }
        if breaks && depth == 0 && !latex[start..at].trim().is_empty() {
            parts.push(&latex[start..at]);
            start = at;
        }
        if !ch.is_whitespace() {
            before = Some(ch);
        }
    }
    parts.push(&latex[start..]);
    parts
}

/// Text split at its `$…$` and `$$…$$` formulas, the way Pandoc tells a formula from a price.
pub(crate) enum Piece<'a> {
    Words(&'a str),
    Formula { latex: &'a str, display: bool },
}

pub(crate) fn split_math(text: &str) -> Vec<Piece<'_>> {
    let mut pieces = Vec::new();
    let mut words_from = 0;
    let mut at = 0;
    while let Some(found) = text[at..].find('$') {
        let start = at + found;
        let display = text[start..].starts_with("$$");
        let mark = if display { "$$" } else { "$" };
        let inside = &text[start + mark.len()..];
        let end = inside.find(mark).filter(|end| {
            let (formula, after) = (&inside[..*end], &inside[*end + 1..]);
            // One dollar sign is a price as often as a formula: "$5 and $10" is two of them.
            let hugged = !formula.starts_with(char::is_whitespace)
                && !formula.ends_with(char::is_whitespace);
            let single = hugged
                && !formula.contains('\n')
                && !after.starts_with(|ch: char| ch == '$' || ch.is_ascii_digit());
            *end > 0 && (display || single)
        });
        let Some(end) = end else {
            at = start + mark.len();
            continue;
        };
        if start > words_from {
            pieces.push(Piece::Words(&text[words_from..start]));
        }
        pieces.push(Piece::Formula {
            latex: inside[..end].trim(),
            display,
        });
        at = start + 2 * mark.len() + end;
        words_from = at;
    }
    if words_from < text.len() {
        pieces.push(Piece::Words(&text[words_from..]));
    }
    pieces
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wide_flowchart_is_drawn_from_top_to_bottom() {
        let across = "graph LR\n  A[one long name] --> B[two long name] --> C[three long name] --> D[four long name]";
        assert!(mermaid_picture(across).unwrap().width > COLUMN);
        assert!(mermaid(across).unwrap().width < COLUMN);
    }

    #[test]
    fn a_broken_chart_or_formula_is_left_to_the_caller() {
        assert!(mermaid("graph LR\n  A[[[ -->").is_none());
        assert!(math(r"\frac{1}{", true).is_none());
    }

    #[test]
    fn a_formula_carries_its_source_for_a_screen_reader() {
        let mathml = math("a < b", false).unwrap();
        assert!(mathml.contains("alttext=\"a &lt; b\""), "{mathml}");
        assert!(
            mathml.contains("http://www.w3.org/1998/Math/MathML"),
            "{mathml}"
        );
    }

    #[test]
    fn formulas_are_split_from_prose_and_prices_are_not() {
        let pieces = split_math("so $x^2$ and $$y$$, for $5");
        let shown: Vec<String> = pieces
            .iter()
            .map(|piece| match piece {
                Piece::Words(words) => format!("w:{words}"),
                Piece::Formula { latex, display } => format!("{display}:{latex}"),
            })
            .collect();
        assert_eq!(
            shown,
            ["w:so ", "false:x^2", "w: and ", "true:y", "w:, for $5"]
        );
        assert_eq!(split_math("It costs $5 now and $10 later.").len(), 1);
    }

    #[test]
    fn a_long_formula_can_go_on_to_the_next_line_before_an_operator() {
        assert_eq!(
            breakable(r"a_{i+1} = \frac{b+c}{d} + e^{-x} \land f"),
            [r"a_{i+1} ", r"= \frac{b+c}{d} ", r"+ e^{-x} ", r"\land f"]
        );
        let long = math(
            r"\text{visible}(t) \iff C_S(t.xmin) \land \neg(t.xmax \ne 0 \land C_S(t.xmax))",
            true,
        )
        .expect("a formula");
        assert!(long.matches("<math").count() > 2, "{long}");
        assert_eq!(
            math(r"\dfrac{a}{b}", false)
                .expect("a formula")
                .matches("set-out")
                .count(),
            1
        );
        assert_eq!(
            math("a + b = c", true)
                .expect("a formula")
                .matches("<math")
                .count(),
            1
        );
    }
}
