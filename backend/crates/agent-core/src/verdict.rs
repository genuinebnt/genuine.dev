//! What a check of a proposal found (docs/AGENT-PLAN.md §16): plain data, so the run log, the stream and the card all say the
//! same thing.

use serde::{Deserialize, Serialize};

/// One thing wrong with a proposal.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Finding {
    /// Which rule it broke, in a few words (`unclosed code fence`, `not what was asked`).
    pub rule: String,
    /// What is wrong, in a sentence the model can act on and the owner can read.
    pub detail: String,
}

/// What a check made of a proposal.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    /// Nothing wrong was found, or there was nothing to check.
    Pass,
    /// The proposal has problems.
    Fail(Vec<Finding>),
}

/// How the answer to a call whose proposal the check turned back begins. A model reads it as the tool's error, and the router
/// looks for it to tell a rejected proposal from any other failed call.
pub const REJECTED_PREFIX: &str = "The check turned this proposal back:";

/// The answer a model is given when the check turned its proposal back: the findings, and what to do about them.
pub fn rejection_message(findings: &[Finding]) -> String {
    let mut text = REJECTED_PREFIX.to_owned();
    for finding in findings {
        text.push_str(&format!("\n- {}: {}", finding.rule, finding.detail));
    }
    text.push_str("\nFix these and propose again; nothing was shown to the owner.");
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rejection_names_every_finding_and_starts_with_the_prefix() {
        let text = rejection_message(&[
            Finding {
                rule: "unclosed code fence".into(),
                detail: "line 3 opens one that never closes".into(),
            },
            Finding {
                rule: "placeholder".into(),
                detail: "`TODO` is left in".into(),
            },
        ]);

        assert!(text.starts_with(REJECTED_PREFIX));
        assert!(text.contains("- unclosed code fence: line 3"));
        assert!(text.contains("- placeholder: `TODO`"));
    }
}
