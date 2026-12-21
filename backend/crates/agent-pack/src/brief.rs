//! The change brief of plan §58.2: one format for every code change the assistant asks a developer to make.
//!
//! The checks are code, never a model's opinion, so a brief that reaches the owner has already passed them. Nothing here
//! builds, pushes or opens anything: `prepare` only renders the text the owner hands over.

use serde::{Deserialize, Serialize};

/// What kind of code change is asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BriefKind {
    /// A new assistant tool.
    Tool,
    /// A new or changed field in the wire contract.
    WireField,
    /// A new directive primitive.
    Directive,
    /// A new setting.
    Setting,
    /// A new screen; it needs a board first.
    Screen,
    /// A new insight detector.
    Detector,
    /// Code that belongs to a domain pack.
    DomainPackCode,
}

impl BriefKind {
    fn label(self) -> &'static str {
        match self {
            Self::Tool => "tool",
            Self::WireField => "wire-field",
            Self::Directive => "directive",
            Self::Setting => "setting",
            Self::Screen => "screen",
            Self::Detector => "detector",
            Self::DomainPackCode => "domain-pack",
        }
    }
}

/// How a wire change moves the contract version.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Bump {
    /// Existing callers break.
    Major,
    /// Existing callers keep working.
    Minor,
}

/// A brief as the owner or the assistant fills it in.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ChangeBrief {
    /// The kind of change; missing until chosen.
    pub kind: Option<BriefKind>,
    /// What is added, such as `series.reorder`.
    pub name: String,
    /// One sentence on why it exists.
    pub purpose: String,
    /// The contract in plain text: inputs, outputs, tier, caps.
    pub contract: String,
    /// For a tool: `read`, `propose` or `external`.
    pub effect: String,
    /// For a wire field: how it moves the contract version.
    pub bump: Option<Bump>,
    /// For a screen: the board in `docs/redesign` it follows.
    pub board: String,
    /// The tests it must pass, each one a named scenario.
    pub tests: Vec<String>,
    /// What it must never touch.
    pub safety: String,
}

/// One check of a brief.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BriefCheck {
    /// Stable id the screen keys on.
    pub id: &'static str,
    /// Whether it passed.
    pub ok: bool,
    /// The sentence shown beside it.
    pub message: String,
}

/// The checks and whether the brief may be prepared.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BriefReport {
    /// Every check, in the order they are shown.
    pub checks: Vec<BriefCheck>,
    /// True when every check passed.
    pub ready: bool,
}

/// What a brief becomes when prepared: copy-ready text for a hand-over.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Prepared {
    /// The brief as Markdown.
    pub markdown: String,
    /// A branch name for the developer to start from.
    pub branch: String,
    /// A title for a GitHub issue.
    pub issue_title: String,
}

/// Verbs the assistant may never be given (plan §58.1): it only prepares, the owner does these.
const RESERVED_VERBS: [&str; 5] = ["publish", "schedule", "delete", "send", "deploy"];
const EFFECTS: [&str; 3] = ["read", "propose", "external"];
const PURPOSE_LIMIT: usize = 200;

/// Runs every check; the list is the same length for every kind so the screen does not jump.
pub fn check(brief: &ChangeBrief) -> BriefReport {
    let kind = brief.kind;
    let mut checks = vec![
        check_kind_and_purpose(brief),
        check_text("name", &brief.name, "It has a name.", "Give it a name."),
        check_text(
            "contract",
            &brief.contract,
            "The contract is written down.",
            "Write the contract: inputs, outputs and limits.",
        ),
        check_tests(&brief.tests),
        check_text(
            "safety",
            &brief.safety,
            "Safety notes say what it must never touch.",
            "Say what it must never touch.",
        ),
        check_reserved_verb(&brief.name),
    ];
    if kind == Some(BriefKind::Tool) {
        checks.push(check_effect(&brief.effect));
    }
    if kind == Some(BriefKind::WireField) {
        checks.push(BriefCheck {
            id: "bump",
            ok: brief.bump.is_some(),
            message: if brief.bump.is_some() {
                "It says whether the contract version moves by a major or a minor step.".into()
            } else {
                "Say whether this is a major or a minor bump of the contract version.".into()
            },
        });
    }
    if kind == Some(BriefKind::Screen) {
        let named = !brief.board.trim().is_empty();
        checks.push(BriefCheck {
            id: "board",
            ok: named,
            message: if named {
                "The screen follows a board.".into()
            } else {
                "This brief adds a screen. A screen needs a board first, so it cannot be prepared yet.".into()
            },
        });
    }
    let ready = checks.iter().all(|c| c.ok);
    BriefReport { checks, ready }
}

fn check_kind_and_purpose(brief: &ChangeBrief) -> BriefCheck {
    let purpose = brief.purpose.trim();
    let message = if brief.kind.is_none() {
        "Pick the kind of change."
    } else if purpose.is_empty() {
        "Say in one sentence what it is for."
    } else if purpose.chars().count() > PURPOSE_LIMIT {
        "The purpose is longer than one sentence; shorten it."
    } else {
        "Kind and purpose are present."
    };
    BriefCheck {
        id: "kind-purpose",
        ok: brief.kind.is_some() && !purpose.is_empty() && purpose.chars().count() <= PURPOSE_LIMIT,
        message: message.into(),
    }
}

fn check_text(id: &'static str, text: &str, pass: &str, fail: &str) -> BriefCheck {
    let ok = !text.trim().is_empty();
    BriefCheck {
        id,
        ok,
        message: if ok { pass } else { fail }.into(),
    }
}

fn check_tests(tests: &[String]) -> BriefCheck {
    let named = tests.iter().filter(|t| !t.trim().is_empty()).count();
    BriefCheck {
        id: "tests",
        ok: named > 0,
        message: if named > 0 {
            format!(
                "{named} named test{} it must pass.",
                if named == 1 { "" } else { "s" }
            )
        } else {
            "Name at least one test it must pass, with the case and the expected result.".into()
        },
    }
}

fn check_reserved_verb(name: &str) -> BriefCheck {
    let hit = name
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .find_map(|word| {
            RESERVED_VERBS
                .iter()
                .find(|verb| word.starts_with(**verb))
                .copied()
        });
    BriefCheck {
        id: "reserved-verb",
        ok: hit.is_none(),
        message: match hit {
            Some(verb) => format!(
                "The assistant may never {verb}; it prepares and you do it. Rename it or drop it."
            ),
            None => "No reserved verb (publish, schedule, delete, send, deploy).".into(),
        },
    }
}

fn check_effect(effect: &str) -> BriefCheck {
    let ok = EFFECTS.contains(&effect.trim().to_lowercase().as_str());
    BriefCheck {
        id: "effect",
        ok,
        message: if ok {
            "Its effect is read, propose or external.".into()
        } else {
            "A tool's effect must be read, propose or external.".into()
        },
    }
}

/// Renders a brief for hand-over. Only a ready brief should be prepared; the caller checks first.
pub fn prepare(brief: &ChangeBrief) -> Prepared {
    let kind = brief.kind.map_or("change", BriefKind::label);
    let name = brief.name.trim();
    let mut markdown = format!(
        "# Change brief: {kind} `{name}`\n\n**Purpose.** {}\n\n",
        brief.purpose.trim()
    );
    markdown.push_str(&format!("## Contract\n\n{}\n", brief.contract.trim()));
    if !brief.effect.trim().is_empty() {
        markdown.push_str(&format!(
            "\nEffect: {}\n",
            brief.effect.trim().to_lowercase()
        ));
    }
    if let Some(bump) = brief.bump {
        let word = if bump == Bump::Major {
            "major"
        } else {
            "minor"
        };
        markdown.push_str(&format!("\nContract version bump: {word}\n"));
    }
    if !brief.board.trim().is_empty() {
        markdown.push_str(&format!("\nBoard: `{}`\n", brief.board.trim()));
    }
    markdown.push_str("\n## Tests it must pass\n\n");
    for test in brief.tests.iter().filter(|t| !t.trim().is_empty()) {
        markdown.push_str(&format!("- {}\n", test.trim()));
    }
    markdown.push_str(&format!("\n## Safety notes\n\n{}\n", brief.safety.trim()));
    Prepared {
        markdown,
        branch: format!("brief/{kind}-{}", slugify(name)),
        issue_title: format!("Add {kind} {name}"),
    }
}

fn slugify(text: &str) -> String {
    let mut joined = String::new();
    for c in text.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            joined.push(c);
        } else if !joined.is_empty() && !joined.ends_with('-') {
            joined.push('-');
        }
    }
    joined.trim_end_matches('-').to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool_brief() -> ChangeBrief {
        ChangeBrief {
            kind: Some(BriefKind::Tool),
            name: "series.reorder".into(),
            purpose: "Let the assistant propose a new part order for a series.".into(),
            contract: "in: series id, ordered part ids; tier T1; cap 8 KB".into(),
            effect: "Propose".into(),
            bump: None,
            board: String::new(),
            tests: vec!["Unknown part id is refused".into()],
            safety: "Touches series order only.".into(),
        }
    }

    fn failed(brief: &ChangeBrief) -> Vec<&'static str> {
        check(brief)
            .checks
            .iter()
            .filter(|c| !c.ok)
            .map(|c| c.id)
            .collect()
    }

    #[test]
    fn a_complete_tool_brief_is_ready() {
        assert!(check(&tool_brief()).ready);
    }

    #[test]
    fn an_empty_brief_fails_every_shared_check() {
        let report = check(&ChangeBrief::default());
        assert!(!report.ready);
        assert_eq!(
            failed(&ChangeBrief::default()),
            ["kind-purpose", "name", "contract", "tests", "safety"]
        );
    }

    #[test]
    fn a_reserved_verb_in_the_name_is_refused() {
        let mut brief = tool_brief();
        brief.name = "posts.publish_now".into();
        assert_eq!(failed(&brief), ["reserved-verb"]);
        brief.name = "mail.send".into();
        assert_eq!(failed(&brief), ["reserved-verb"]);
    }

    #[test]
    fn a_word_that_starts_with_a_reserved_verb_is_refused() {
        let mut brief = tool_brief();
        brief.name = "series.sender_stats".into();
        assert_eq!(failed(&brief), ["reserved-verb"]);
    }

    #[test]
    fn a_tool_needs_an_allowed_effect() {
        let mut brief = tool_brief();
        brief.effect = "write".into();
        assert_eq!(failed(&brief), ["effect"]);
    }

    #[test]
    fn a_screen_without_a_board_cannot_be_prepared() {
        let mut brief = tool_brief();
        brief.kind = Some(BriefKind::Screen);
        assert_eq!(failed(&brief), ["board"]);
        brief.board = "docs/redesign/AgentScreens.dc.html".into();
        assert!(check(&brief).ready);
    }

    #[test]
    fn a_wire_field_must_say_how_the_version_moves() {
        let mut brief = tool_brief();
        brief.kind = Some(BriefKind::WireField);
        assert_eq!(failed(&brief), ["bump"]);
        brief.bump = Some(Bump::Minor);
        assert!(check(&brief).ready);
    }

    #[test]
    fn a_purpose_longer_than_a_sentence_is_refused() {
        let mut brief = tool_brief();
        brief.purpose = "word ".repeat(60);
        assert_eq!(failed(&brief), ["kind-purpose"]);
    }

    #[test]
    fn preparing_names_the_branch_and_the_issue_from_the_brief() {
        let prepared = prepare(&tool_brief());
        assert_eq!(prepared.branch, "brief/tool-series-reorder");
        assert_eq!(prepared.issue_title, "Add tool series.reorder");
        assert!(prepared.markdown.contains("- Unknown part id is refused"));
        assert!(prepared.markdown.contains("Effect: propose"));
    }
}
