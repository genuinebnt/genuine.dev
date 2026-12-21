//! A tool the owner switched off refuses its calls at once, wherever the run is (docs/AGENT-PLAN.md §36, kill switches).
//!
//! [`switchable`] wraps a host's tools so each call asks the host's [`ToolSwitches`] first. The answer is read at call time,
//! so a switch takes hold in runs that are already going, not only in the next one.

use std::sync::Arc;

use agent_core::{ToolDescriptor, ToolErrorClass};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::Value;

/// Which tools are switched off right now.
pub trait ToolSwitches: Send + Sync {
    /// Whether calls to `tool` are refused.
    fn is_off(&self, tool: &str) -> bool;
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
    fn refusal(&self, class: ToolErrorClass) -> Option<ToolError> {
        let name = self.inner.descriptor().name.as_str();
        self.switches.is_off(name).then(|| ToolError {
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
            match self.refusal(ToolErrorClass::InvalidInput) {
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
            match self.refusal(ToolErrorClass::Unavailable) {
                Some(refused) => Err(refused),
                None => self.inner.call(context, args).await,
            }
        })
    }
}
