//! LaTeX formulas, which the site draws in the reader's browser.

use std::sync::LazyLock;

use math_core::{LatexToMathML, MathCoreConfig, MathDisplay};

use crate::xml::escape_attribute;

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_broken_formula_is_left_to_the_caller() {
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
