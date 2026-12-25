//! The arguments a directive needs on its opening line, as rules the linter can check (AGENT-PLAN §34 W11).
//!
//! The renderer is forgiving: a callout with no tone is drawn as a warning and a `:::details` with no summary is called
//! "Details". Those fallbacks are the directive's documented defaults, so when an argument is missing the linter can fill it
//! in by rule, with exactly what the renderer would have used, and the page does not change. Where the renderer has no
//! default (a card's colour, the second tab) the problem is reported and left for the author.

use crate::directive::{Args, Block};

/// What is wrong with one directive's argument line.
#[derive(Debug, Clone, Copy)]
pub struct ArgumentRule {
    pub directive: &'static str,
    pub argument: &'static str,
    /// The words that follow the directive's name in the issue's title: "has no tone".
    pub problem: &'static str,
    /// What the renderer uses when the argument is absent, as it is written on the opening line; `None` when there is no
    /// default and only the author can choose.
    pub default: Option<&'static str>,
    missing: fn(&Block) -> bool,
    /// The argument line with the default added, from the line as written.
    fill: fn(&str, &str) -> String,
}

impl ArgumentRule {
    pub fn is_missing(&self, block: &Block) -> bool {
        (self.missing)(block)
    }

    /// The opening line's arguments with the default filled in, or `None` when there is no default to fill.
    pub fn filled(&self, arguments: &str) -> Option<String> {
        self.default.map(|default| (self.fill)(arguments, default))
    }
}

const TONES: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];

fn parsed(block: &Block) -> Args {
    Args::parse(&block.arg, block.line, &mut Vec::new())
}

fn prepend(arguments: &str, default: &str) -> String {
    if arguments.is_empty() {
        default.to_owned()
    } else {
        format!("{default} {arguments}")
    }
}

fn append(arguments: &str, default: &str) -> String {
    if arguments.is_empty() {
        default.to_owned()
    } else {
        format!("{arguments} {default}")
    }
}

fn replace(_: &str, default: &str) -> String {
    default.to_owned()
}

/// The rules, in the order their problems are reported for one directive.
pub const RULES: &[ArgumentRule] = &[
    ArgumentRule {
        directive: "callout",
        argument: "tone",
        problem: "has no tone",
        default: Some("warn"),
        missing: |block| {
            !parsed(block)
                .word(0)
                .is_some_and(|word| TONES.contains(&word))
        },
        fill: prepend,
    },
    ArgumentRule {
        directive: "aside",
        argument: "emoji",
        problem: "has no emoji",
        default: Some("🦀"),
        missing: |block| parsed(block).is_empty(),
        fill: replace,
    },
    ArgumentRule {
        directive: "aside",
        argument: "name",
        problem: "has no name",
        default: Some("\"Ferris' hot tip\""),
        missing: |block| parsed(block).len() == 1,
        fill: append,
    },
    ArgumentRule {
        directive: "details",
        argument: "summary",
        problem: "has no summary line",
        default: Some("\"Details\""),
        missing: |block| block.arg.trim().trim_matches('"').is_empty(),
        fill: replace,
    },
    ArgumentRule {
        directive: "card",
        argument: "colour",
        problem: "has no colour",
        default: None,
        missing: |block| parsed(block).word(0).is_none(),
        fill: prepend,
    },
    ArgumentRule {
        directive: "tab",
        argument: "label",
        problem: "has no label",
        default: None,
        missing: |block| block.arg.trim().trim_matches('"').is_empty(),
        fill: prepend,
    },
    ArgumentRule {
        directive: "tabs",
        argument: "second tab",
        problem: "has one tab",
        default: None,
        missing: |block| block.children_named("tab").count() == 1,
        fill: prepend,
    },
    ArgumentRule {
        directive: "toy",
        argument: "title",
        problem: "has no title",
        default: None,
        missing: |block| parsed(block).quoted(0).is_none_or(str::is_empty),
        fill: prepend,
    },
    ArgumentRule {
        directive: "steps",
        argument: "titles",
        problem: "has a step with no title",
        default: None,
        missing: |block| {
            block
                .children_named("step")
                .any(|step| step.arg.trim().trim_matches('"').is_empty())
        },
        fill: prepend,
    },
];

/// The rules `block` breaks, in order.
pub fn broken_by(block: &Block) -> impl Iterator<Item = &'static ArgumentRule> + '_ {
    let name = super::find(&block.name).map_or(block.name.as_str(), |spec| spec.name);
    RULES
        .iter()
        .filter(move |rule| rule.directive == name && rule.is_missing(block))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::{DIRECTIVES, find};
    use crate::directive;
    use crate::{MarkdownRenderer, NoLinkTargets, Renderer};

    fn first_block(markdown: &str) -> Block {
        let (nodes, _) = directive::parse(markdown);
        nodes
            .into_iter()
            .find_map(|node| match node {
                directive::Node::Directive(block) => Some(block),
                _ => None,
            })
            .expect("a directive")
    }

    #[test]
    fn every_rule_names_a_directive_the_catalogue_knows_or_a_child_of_one() {
        for rule in RULES {
            let known = find(rule.directive).is_some()
                || DIRECTIVES
                    .iter()
                    .any(|spec| spec.children.contains(&rule.directive));
            assert!(known, "no directive `{}`", rule.directive);
        }
    }

    #[test]
    fn a_default_is_what_the_renderer_uses_when_the_argument_is_absent() {
        let renderer = MarkdownRenderer::new();
        let html = |markdown: &str| renderer.render(markdown, &NoLinkTargets).html;
        assert!(html(":::callout \"Hi\"\nx\n:::").contains("callout-warn"));
        assert!(html(":::details\nx\n:::").contains("<summary>Details</summary>"));
        let aside = html(":::aside\nx\n:::");
        assert!(aside.contains("🦀") && aside.contains("Ferris' hot tip"));
    }

    #[test]
    fn a_callout_with_a_tone_or_a_default_title_is_not_missing_one() {
        assert_eq!(
            broken_by(&first_block(":::callout tip \"Hi\"\nx\n:::")).count(),
            0
        );
        let missing: Vec<_> = broken_by(&first_block(":::callout \"Hi\"\nx\n:::")).collect();
        assert_eq!(missing.len(), 1);
        assert_eq!(missing[0].filled("\"Hi\""), Some("warn \"Hi\"".to_owned()));
    }

    #[test]
    fn an_aside_gets_its_emoji_first_and_then_its_name() {
        let rule = |markdown: &str| {
            broken_by(&first_block(markdown))
                .next()
                .map(|rule| rule.argument)
        };
        assert_eq!(rule(":::aside\nx\n:::"), Some("emoji"));
        assert_eq!(rule(":::aside 🦀\nx\n:::"), Some("name"));
        assert_eq!(rule(":::aside 🦀 \"Ferris\"\nx\n:::"), None);
    }

    #[test]
    fn a_problem_with_no_default_is_not_filled() {
        let tabs = first_block(":::tabs\n:::tab One\n:::\n:::\n");
        let rule = broken_by(&tabs).next().expect("one tab is a problem");
        assert_eq!(rule.filled(""), None);
        assert_eq!(
            broken_by(&first_block(":::tabs\n:::tab A\n:::\n:::tab B\n:::\n:::\n")).count(),
            0
        );
    }
}
