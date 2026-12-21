//! A switched-off tool refuses at the call, and turning it back on restores it without rebuilding anything.

#![allow(clippy::expect_used)]

use std::collections::BTreeSet;
use std::sync::{Arc, RwLock};

use agent_core::{CallId, EffectClass, RunId, Site, ToolErrorClass};
use agent_ports::{Tool, ToolContext, ToolOutput};
use agent_runtime::switches::{ToolSwitches, switchable};
use agent_testkit::{FnTool, descriptor};
use serde_json::{Value, json};
use uuid::Uuid;

#[derive(Default)]
struct Off(RwLock<BTreeSet<String>>);

impl Off {
    fn set(&self, tool: &str, off: bool) {
        let mut names = self.0.write().expect("lock");
        if off {
            names.insert(tool.to_owned());
        } else {
            names.remove(tool);
        }
    }
}

impl ToolSwitches for Off {
    fn is_off(&self, tool: &str) -> bool {
        self.0.read().expect("lock").contains(tool)
    }
}

fn context() -> ToolContext {
    ToolContext::detached(
        RunId(Uuid::from_u128(1)),
        CallId::new("c1").expect("id"),
        String::new(),
    )
}

fn tool(name: &str) -> Arc<dyn Tool> {
    Arc::new(FnTool::new(
        descriptor(name, EffectClass::Read, Site::Server),
        |_| Ok(ToolOutput::content(Value::String("ran".to_owned()))),
    ))
}

#[tokio::test]
async fn a_tool_that_is_switched_off_refuses_and_one_that_is_not_runs() {
    let off = Arc::new(Off::default());
    let tools = switchable(
        vec![tool("notes.add"), tool("notes.list")],
        &(off.clone() as _),
    );
    off.set("notes.add", true);

    let refused = tools[0]
        .call(context(), json!({}))
        .await
        .expect_err("refused");
    assert_eq!(refused.class, ToolErrorClass::Unavailable);
    assert!(refused.message.contains("notes.add"));
    assert_eq!(
        tools[1]
            .call(context(), json!({}))
            .await
            .expect("ran")
            .content,
        json!("ran")
    );
}

#[tokio::test]
async fn a_switch_takes_hold_in_tools_already_handed_out_and_turning_it_on_restores_them() {
    let off = Arc::new(Off::default());
    let tools = switchable(vec![tool("notes.add")], &(off.clone() as _));
    assert!(tools[0].call(context(), json!({})).await.is_ok());

    off.set("notes.add", true);
    assert!(tools[0].call(context(), json!({})).await.is_err());

    off.set("notes.add", false);
    assert!(tools[0].call(context(), json!({})).await.is_ok());
}

#[tokio::test]
async fn the_owner_is_never_asked_to_approve_a_call_that_cannot_run() {
    let off = Arc::new(Off::default());
    let tools = switchable(vec![tool("notes.add")], &(off.clone() as _));
    assert!(tools[0].preflight(&json!({})).await.is_ok());

    off.set("notes.add", true);
    let refused = tools[0].preflight(&json!({})).await.expect_err("refused");
    assert_eq!(refused.class, ToolErrorClass::InvalidInput);
}
