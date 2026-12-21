//! The checks of the Agent specs editor (docs/redesign board A11, plan §36): what a draft spec would run into before
//! anything is turned on. They are code, not a model's opinion, and they only read: a spec is resolved against the
//! installed packs and the host's caps exactly as `compile` does, with one line per rule instead of the first error.

use std::collections::BTreeSet;

use agent_spec::AgentSpec;
use serde::Serialize;

use crate::{HostCaps, PackSet, compile};

/// How one check came out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckState {
    /// Fine.
    Pass,
    /// The spec cannot be used as it stands.
    Fail,
    /// Worth knowing; nothing is wrong.
    Note,
}

/// One line of the "Spec checks" card.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SpecCheck {
    /// How it came out.
    pub state: CheckState,
    /// What was checked, or what is wrong.
    pub text: String,
}

/// What the editor shows for a draft.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SpecReport {
    /// The spec as read, when the text was one.
    pub spec: Option<AgentSpec>,
    /// Every check, in the order the card lists them.
    pub checks: Vec<SpecCheck>,
    /// Whether no check failed.
    pub ok: bool,
}

fn line(state: CheckState, text: impl Into<String>) -> SpecCheck {
    SpecCheck {
        state,
        text: text.into(),
    }
}

fn pass_or(failure: Option<String>, passed: &str) -> SpecCheck {
    match failure {
        Some(text) => line(CheckState::Fail, text),
        None => line(CheckState::Pass, passed),
    }
}

/// The newest stored version of a spec's name.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stored {
    /// Its version.
    pub version: u32,
    /// Whether the draft is that version's own text, so there is nothing new to save yet.
    pub same_text: bool,
}

/// Checks the draft in `text`. `taken` holds the names of the agents already running, `latest` the newest stored version of
/// the draft's name.
pub fn check(
    text: &str,
    packs: &PackSet,
    caps: &HostCaps,
    taken: &BTreeSet<String>,
    latest: impl Fn(&str) -> Option<Stored>,
) -> SpecReport {
    let spec = match AgentSpec::from_toml(text) {
        Ok(spec) => spec,
        Err(error) => {
            return SpecReport {
                spec: None,
                checks: vec![line(CheckState::Fail, error.to_string())],
                ok: false,
            };
        }
    };
    let mut checks = vec![line(CheckState::Pass, "Reads as a spec")];

    checks.push(pass_or(
        taken.contains(&spec.name).then(|| {
            format!(
                "`{}` is the name of an agent that already runs; pick another",
                spec.name
            )
        }),
        "The name is free",
    ));

    let missing_packs: Vec<&str> = spec
        .packs
        .iter()
        .filter(|name| packs.get(name).is_none())
        .map(String::as_str)
        .collect();
    checks.push(pass_or(
        (!missing_packs.is_empty())
            .then(|| format!("Pack not installed: {}", missing_packs.join(", "))),
        "Packs are all installed",
    ));

    let unknown_tools: Vec<String> = spec
        .tools_extra
        .iter()
        .filter(|extra| packs.tools().all(|tool| &tool.name != *extra))
        .map(ToString::to_string)
        .collect();
    checks.push(pass_or(
        (!unknown_tools.is_empty())
            .then(|| format!("No pack offers: {}", unknown_tools.join(", "))),
        "Tools are all in a pack",
    ));

    checks.push(pass_or(
        (spec.tier_ceiling > caps.max_tier).then(|| {
            format!(
                "Asks for tier {:?}, above the host's {:?}; raising it is a host setting, not a spec's",
                spec.tier_ceiling, caps.max_tier
            )
        }),
        "Ceiling is not above the host's",
    ));

    let limits = spec.limits.over(caps.limits);
    let over: Vec<&str> = [
        ("steps", limits.max_steps > caps.limits.max_steps),
        ("wall time", limits.max_wall_ms > caps.limits.max_wall_ms),
        ("tokens", limits.max_tokens > caps.limits.max_tokens),
        ("cost", limits.max_cost_micros > caps.limits.max_cost_micros),
    ]
    .into_iter()
    .filter_map(|(name, above)| above.then_some(name))
    .collect();
    checks.push(pass_or(
        (!over.is_empty())
            .then(|| format!("Asks for more than the host allows: {}", over.join(", "))),
        "Limits are within the host's",
    ));

    let stored = latest(&spec.name);
    checks.push(match stored {
        Some(stored) if stored.same_text && spec.version == stored.version => line(
            CheckState::Note,
            format!("This is version {} as stored", stored.version),
        ),
        Some(stored) if spec.version <= stored.version => line(
            CheckState::Fail,
            format!(
                "Version {} is already stored; this change needs version {}",
                stored.version,
                stored.version + 1
            ),
        ),
        _ => line(CheckState::Pass, "The version is new"),
    });

    // The rules above name each problem; compile is the one the host actually enforces, so a rule added there and not here
    // still stops the spec.
    if checks.iter().all(|check| check.state != CheckState::Fail)
        && let Err(error) = compile(&spec, packs, caps)
    {
        checks.push(line(CheckState::Fail, error.to_string()));
    }

    checks.push(line(
        CheckState::Note,
        format!("No eval cases are stored for version {}", spec.version),
    ));
    let ok = checks.iter().all(|check| check.state != CheckState::Fail);
    SpecReport {
        spec: Some(spec),
        checks,
        ok,
    }
}

#[cfg(test)]
mod tests {
    use agent_core::{EffectClass, Limits};
    use agent_spec::Tier;

    use super::*;
    use crate::PackManifest;

    const EDITOR: &str = r#"
name = "editor"
version = 1
description = "Reads and proposes edits"
tools = [
  { name = "editor.get_draft", tier = "T0", effect = "read" },
  { name = "editor.propose_edit", tier = "T1", effect = "propose" },
]
"#;

    fn spec(extra: &str) -> String {
        format!(
            "name = \"tidy\"\nversion = 3\nrole = \"tidy\"\nroute = {{ primary = \"fast\" }}\npacks = [\"editor\"]\ntier_ceiling = \"T1\"\nstop = [\"budget\", \"owner_cancel\"]\n{extra}"
        )
    }

    fn packs() -> PackSet {
        let manifest = PackManifest::from_toml(EDITOR).expect("manifest");
        PackSet::compose(vec![manifest], &BTreeSet::new()).expect("composed")
    }

    fn caps() -> HostCaps {
        HostCaps {
            max_tier: Tier::T2,
            max_effect: EffectClass::External,
            limits: Limits::default(),
        }
    }

    fn run(text: &str, taken: &[&str], latest: Option<u32>) -> SpecReport {
        let taken = taken.iter().map(|name| (*name).to_owned()).collect();
        check(text, &packs(), &caps(), &taken, |_| {
            latest.map(|version| Stored {
                version,
                same_text: false,
            })
        })
    }

    fn failures(report: &SpecReport) -> Vec<&str> {
        report
            .checks
            .iter()
            .filter(|check| check.state == CheckState::Fail)
            .map(|check| check.text.as_str())
            .collect()
    }

    #[test]
    fn a_spec_inside_every_limit_passes_and_only_notes_that_it_has_no_evals() {
        let report = run(&spec(""), &[], Some(2));
        assert!(report.ok, "{:?}", report.checks);
        assert_eq!(
            report.checks.last().map(|c| c.state),
            Some(CheckState::Note)
        );
    }

    #[test]
    fn text_that_is_not_a_spec_stops_at_the_parse_error() {
        let report = run("name = ", &[], None);
        assert!(!report.ok);
        assert!(report.spec.is_none());
        assert_eq!(report.checks.len(), 1);
    }

    #[test]
    fn each_problem_is_named_on_its_own_line() {
        let text = spec("tools_extra = [\"editor.nope\"]\n")
            .replace("[\"editor\"]", "[\"editor\", \"ghost\"]");
        let report = run(&text, &["tidy"], Some(3));
        let failed = failures(&report);
        assert_eq!(failed.len(), 4, "{failed:?}");
        assert!(failed.iter().any(|text| text.contains("already runs")));
        assert!(failed.iter().any(|text| text.contains("ghost")));
        assert!(failed.iter().any(|text| text.contains("editor.nope")));
        assert!(failed.iter().any(|text| text.contains("version 4")));
    }

    #[test]
    fn a_draft_that_is_the_stored_text_is_a_note_not_a_failure() {
        let taken = BTreeSet::new();
        let report = check(&spec(""), &packs(), &caps(), &taken, |_| {
            Some(Stored {
                version: 3,
                same_text: true,
            })
        });
        assert!(report.ok, "{:?}", report.checks);
        assert!(report.checks.iter().any(|c| c.text.contains("as stored")));
    }

    #[test]
    fn a_ceiling_above_the_hosts_is_refused_with_where_to_raise_it() {
        let report = run(&spec("").replace("\"T1\"", "\"T3\""), &[], None);
        assert!(failures(&report)[0].contains("host setting"));
    }

    #[test]
    fn limits_above_the_hosts_are_refused() {
        let report = run(&spec("limits = { steps = 999999 }\n"), &[], None);
        assert!(failures(&report)[0].contains("steps"));
    }
}
