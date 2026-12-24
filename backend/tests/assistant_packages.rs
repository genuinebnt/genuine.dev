//! Questions about packages that are misspelt, missing, taken back or out of date (docs/AGENT-PLAN.md §61), played through the
//! real runtime and the real `lookup` tools with a registry that gives the answers of `data/package_cases.json`. What is
//! checked is what the model has in front of it when it answers: an empty or vague result here is how a post ends up
//! recommending a package that does not exist. What a real model then says is asked live (docs/AI-LIVE-FLOWS.md).

use std::sync::Arc;

use agent_core::{
    CallId, Config, DetectorConfig, EffectClass, Limits, Message, Policy, Role, RoleId, RolePolicy,
    RunId, RunState, ToolCall, ToolName, Usage,
};
use agent_ports::{BoxFuture, ModelResponse};
use agent_runtime::{Runtime, Tools};
use agent_testkit::{
    FakeClock, InMemoryRunStore, RecordingSink, ScriptedAdmission, ScriptedInbox, ScriptedModel,
};
use genuine_dev::app::ports::SourceUnavailable;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::assistant::RESERVED_VERBS;
use genuine_dev::infra::agent::lookup_pack::{self, Fetch, Lookups};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

#[derive(Deserialize)]
struct Cases {
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    name: String,
    question: String,
    tool: String,
    args: Value,
    /// What each address answers; any other is a 404. The word "down" is a registry that answers nothing.
    registry: Value,
    reads: Vec<String>,
}

struct Registry(Value);

impl Registry {
    fn answer(&self, url: &str) -> Result<Option<String>, SourceUnavailable> {
        match &self.0 {
            Value::Object(pages) => Ok(pages.get(url).map(|page| match page {
                Value::String(text) => text.clone(),
                other => other.to_string(),
            })),
            _ => Err(SourceUnavailable),
        }
    }
}

impl Fetch for Registry {
    fn get<'a>(&'a self, url: &'a str) -> BoxFuture<'a, Result<Option<String>, SourceUnavailable>> {
        Box::pin(async move { self.answer(url) })
    }

    fn post_json<'a>(
        &'a self,
        url: &'a str,
        _body: &'a Value,
    ) -> BoxFuture<'a, Result<Option<String>, SourceUnavailable>> {
        Box::pin(async move { self.answer(url) })
    }

    fn page<'a>(
        &'a self,
        url: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, SourceUnavailable>> {
        Box::pin(async move { self.answer(url) })
    }
}

/// None of these questions goes through the site's own routes.
struct NoRoutes;

impl AdminDispatch for NoRoutes {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async { Err("not asked here".to_owned()) })
    }

    fn write(
        &self,
        _verb: WriteVerb,
        _uri: String,
        _body: Option<Value>,
        _run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async { Err("not asked here".to_owned()) })
    }
}

fn says(text: &str, calls: Vec<ToolCall>) -> ModelResponse {
    ModelResponse {
        text: text.to_owned(),
        calls,
        usage: Usage::default(),
    }
}

/// Everything the model is given once its call has been answered.
async fn read_after(case: &Case) -> String {
    let lookups = Arc::new(Lookups::new(Registry(case.registry.clone())));
    let pack = lookup_pack::tools(lookups, Arc::new(NoRoutes)).expect("tools");
    let tools = Tools::new(pack, RESERVED_VERBS).expect("tools register");
    let role = RoleId::new("owner").expect("role");
    let may_look_up = RolePolicy {
        allowed_tools: tools
            .registry()
            .iter()
            .map(|tool| tool.name.clone())
            .collect(),
        allowed_effects: [EffectClass::Read].into(),
    };
    let config = Config {
        role: role.clone(),
        limits: Limits::default(),
        policy: Policy::new().with_role(role, may_look_up),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let call = ToolCall {
        id: CallId::new("c1").expect("id"),
        tool: ToolName::new(&case.tool).expect("tool"),
        args: case.args.clone(),
    };
    let runtime = Runtime {
        model: ScriptedModel::new([Ok(says("", vec![call])), Ok(says("Looked up.", vec![]))]),
        store: Arc::new(InMemoryRunStore::new()),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };
    let finished = runtime
        .start(
            RunId(Uuid::now_v7()),
            vec![Message::text(Role::User, &case.question)],
            &config,
            &mut ScriptedInbox::then_silent([]),
            &mut RecordingSink::default(),
        )
        .await
        .expect("the run is driven");
    assert_eq!(finished.run.state, RunState::Done, "{}", case.name);
    json!(runtime.model.requests()[1].messages).to_string()
}

#[tokio::test]
async fn a_wrong_or_missing_package_is_put_to_the_model_in_plain_words() {
    let cases: Cases =
        serde_json::from_str(include_str!("data/package_cases.json")).expect("the cases read");

    for case in &cases.cases {
        let read = read_after(case).await;
        for words in &case.reads {
            assert!(
                read.contains(words),
                "{}: no `{words}` in {read}",
                case.name
            );
        }
    }
}
