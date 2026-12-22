//! A tool the owner switched off refuses its calls at once, wherever the run is (docs/AGENT-PLAN.md §36, kill switches).
//!
//! [`switchable`] wraps a host's tools so each call asks the host's [`ToolSwitches`] first. The answer is read at call time,
//! so a switch takes hold in runs that are already going, not only in the next one.

use std::sync::Arc;

use agent_core::hash::fnv1a;
use agent_core::{RunId, ToolDescriptor, ToolErrorClass};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::Value;

/// Which tools are switched off right now.
pub trait ToolSwitches: Send + Sync {
    /// Whether calls to `tool` are refused, whoever asks.
    fn is_off(&self, tool: &str) -> bool;

    /// Whether calls to `tool` are refused in `run`: off for everyone, or not in the share of runs a gradual rollout has
    /// reached. The default has no rollout.
    fn is_off_for(&self, _run: RunId, tool: &str) -> bool {
        self.is_off(tool)
    }
}

/// Whether the run (or any other thing identified by `key`) is among the `percent` of them that `name` is on for. The same
/// key and name always give the same answer, so a tool does not appear and disappear within one run, and the runs that get a
/// tool at 10 % are among those that get it at 25 %.
pub fn in_rollout(key: u128, name: &str, percent: u8) -> bool {
    if percent >= 100 {
        return true;
    }
    let mut bytes = key.to_be_bytes().to_vec();
    bytes.extend_from_slice(name.as_bytes());
    // FNV-1a keeps the pattern of its input in the low bits; one round of mixing spreads it before the remainder is taken.
    let mut mixed = fnv1a(&bytes);
    mixed ^= mixed >> 33;
    mixed = mixed.wrapping_mul(0xff51_afd7_ed55_8ccd);
    mixed ^= mixed >> 33;
    mixed % 100 < u64::from(percent)
}

/// Wraps every tool in `tools` so it refuses its calls while `switches` says it is off.
pub fn switchable(
    tools: Vec<Arc<dyn Tool>>,
    switches: &Arc<dyn ToolSwitches>,
) -> Vec<Arc<dyn Tool>> {
    tools
        .into_iter()
        .map(|inner| -> Arc<dyn Tool> {
            Arc::new(Switchable {
                inner,
                switches: switches.clone(),
            })
        })
        .collect()
}

struct Switchable {
    inner: Arc<dyn Tool>,
    switches: Arc<dyn ToolSwitches>,
}

impl Switchable {
    fn refusal(&self, class: ToolErrorClass, run: Option<RunId>) -> Option<ToolError> {
        let name = self.inner.descriptor().name.as_str();
        let off = match run {
            Some(run) => self.switches.is_off_for(run, name),
            // No run to place in a rollout: only a switch that is off for everyone refuses.
            None => self.switches.is_off(name),
        };
        off.then(|| ToolError {
            class,
            message: format!(
                "`{name}` is switched off right now, so it cannot be used. Carry on without it."
            ),
        })
    }
}

impl Tool for Switchable {
    fn descriptor(&self) -> &ToolDescriptor {
        self.inner.descriptor()
    }

    // An owner is never asked to approve a call that cannot run.
    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            match self.refusal(ToolErrorClass::InvalidInput, None) {
                Some(refused) => Err(refused),
                None => self.inner.preflight(args).await,
            }
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            match self.refusal(ToolErrorClass::Unavailable, Some(context.run)) {
                Some(refused) => Err(refused),
                None => self.inner.call(context, args).await,
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rollout_reaches_about_its_share_of_runs_and_only_grows() {
        let reached = |percent| {
            (0..10_000u128)
                .filter(|run| in_rollout(*run, "docs.write", percent))
                .count()
        };
        for percent in [10u8, 25, 50] {
            let share = reached(percent) as f64 / 100.0;
            assert!(
                (share - f64::from(percent)).abs() < 2.0,
                "{percent} % reached {share} %"
            );
        }
        assert!(
            (0..2_000u128)
                .filter(|run| in_rollout(*run, "docs.write", 10))
                .all(|run| in_rollout(run, "docs.write", 25))
        );
        assert!((0..100u128).all(|run| in_rollout(run, "x", 100)));
        assert!(!(0..100u128).any(|run| in_rollout(run, "x", 0)));
    }
}
