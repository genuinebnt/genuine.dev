//! Series templates: ready-made part outlines that start a series as correctly ordered drafts.

use serde::Serialize;

/// One part of a template: the series label readers see and the draft's starting outline.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct TemplatePart {
    pub label: &'static str,
    pub title: &'static str,
    #[serde(skip)]
    pub outline: &'static str,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct SeriesTemplate {
    pub key: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    pub parts: &'static [TemplatePart],
}

const fn part(label: &'static str, title: &'static str, outline: &'static str) -> TemplatePart {
    TemplatePart {
        label,
        title,
        outline,
    }
}

pub const SERIES_TEMPLATES: &[SeriesTemplate] = &[
    SeriesTemplate {
        key: "tutorial-5",
        name: "Tutorial in 5 parts",
        description: "A build-along: motivation, setup, the core, the hard part, and what comes next.",
        parts: &[
            part(
                "Why",
                "Why build this",
                "## The problem\n\n_What goes wrong today, in one concrete example._\n\n## What we will build\n\n_The finished result, and what the reader needs first._\n",
            ),
            part(
                "Setup",
                "Set up the project",
                "## Prerequisites\n\n_Tools and versions._\n\n## First run\n\n_The smallest thing that runs._\n",
            ),
            part(
                "Core",
                "Build the core",
                "## The design\n\n_The one idea everything hangs on._\n\n## Implementation\n\n_Step by step, with the code._\n",
            ),
            part(
                "Hard part",
                "Handle the hard part",
                "## Where it breaks\n\n_The case the first version gets wrong._\n\n## The fix\n\n_What changes, and why it works._\n",
            ),
            part(
                "Next",
                "Wrap up and next steps",
                "## What we built\n\n_A short recap._\n\n## Where to go next\n\n_Extensions and further reading._\n",
            ),
        ],
    },
    SeriesTemplate {
        key: "deep-dive-3",
        name: "Deep dive in 3 parts",
        description: "One subject taken apart: the idea, the mechanism, and the trade-offs in practice.",
        parts: &[
            part(
                "Idea",
                "The idea",
                "## The question\n\n_What this answers._\n\n## The short version\n\n_The answer in a paragraph._\n",
            ),
            part(
                "Mechanism",
                "How it works",
                "## Step by step\n\n_The mechanism, with a worked example._\n\n## Invariants\n\n_What always holds._\n",
            ),
            part(
                "In practice",
                "Trade-offs in practice",
                "## Where it wins\n\n_Evidence._\n\n## Where it loses\n\n_Evidence._\n\n## When to use it\n\n_A rule of thumb._\n",
            ),
        ],
    },
    SeriesTemplate {
        key: "project-log",
        name: "Project log",
        description: "A build diary: the plan, the first milestone, and the lessons so far.",
        parts: &[
            part(
                "Plan",
                "The plan",
                "## Goal\n\n_What done looks like._\n\n## Constraints\n\n_Time, tools, scope._\n",
            ),
            part(
                "Milestone 1",
                "First milestone",
                "## What shipped\n\n_The change._\n\n## What surprised me\n\n_The part that was not in the plan._\n",
            ),
            part(
                "Lessons",
                "Lessons so far",
                "## What worked\n\n_Keep doing._\n\n## What I would change\n\n_Do differently._\n",
            ),
        ],
    },
];

pub fn template_by_key(key: &str) -> Option<&'static SeriesTemplate> {
    SERIES_TEMPLATES.iter().find(|template| template.key == key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_template_has_unique_key_and_distinct_labelled_parts() {
        for template in SERIES_TEMPLATES {
            assert!(!template.parts.is_empty(), "{} has no parts", template.key);
            let mut labels: Vec<_> = template.parts.iter().map(|p| p.label).collect();
            labels.sort_unstable();
            labels.dedup();
            assert_eq!(
                labels.len(),
                template.parts.len(),
                "{} repeats a label",
                template.key
            );
        }
        let mut keys: Vec<_> = SERIES_TEMPLATES.iter().map(|t| t.key).collect();
        keys.sort_unstable();
        keys.dedup();
        assert_eq!(keys.len(), SERIES_TEMPLATES.len());
    }
}
