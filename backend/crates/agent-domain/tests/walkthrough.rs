//! A new domain with no code: the notes contract, loaded from JSON, run end to end through the runtime.

#![allow(clippy::expect_used)]

use std::sync::{Arc, Mutex};

use agent_core::{
    CallId, Config, DetectorConfig, EffectClass, Policy, RunId, RunState, ToolCall, ToolName, Usage,
};
use agent_domain::{
    AudienceCaps, Dispatch, DomainContract, HostBindings, HostScope, Request, Response, Verb,
};
use agent_pack::PackSet;
use agent_ports::{BoxFuture, ModelResponse};
use agent_runtime::Finished;
use agent_runtime::{Runtime, Tools};
use agent_spec::Tier;
use agent_testkit::{
    FakeClock, InMemoryRunStore, RecordingSink, ScriptedAdmission, ScriptedInbox, ScriptedModel,
};
use serde_json::{Value, json};
use uuid::Uuid;

const CONTRACT: &str = include_str!("../contracts/notes.domain.json");

/// The host's side: a router that knows two notes endpoints and remembers what it was asked to store.
struct Notes(Mutex<Vec<Request>>);

impl Dispatch for Notes {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async move {
            let body = match (request.verb, request.path.as_str()) {
                (Verb::Read, "/notes") => json!({ "hits": ["groceries"] }),
                (Verb::Read, "/notes/groceries") => json!({ "text": "milk, eggs, , bread" }),
                (Verb::Write, "/notes/proposals") => json!({ "stored": true }),
                _ => {
                    return Ok(Response {
                        status: 404,
                        body: Value::String("no such endpoint".into()),
                    });
                }
            };
            self.0.lock().expect("lock").push(request);
            Ok(Response { status: 200, body })
        })
    }
}

fn call(id: &str, tool: &str, args: Value) -> ToolCall {
    ToolCall {
        id: CallId::new(id).expect("id"),
        tool: ToolName::new(tool).expect("tool"),
        args,
    }
}

fn say(calls: Vec<ToolCall>, text: &str) -> Result<ModelResponse, agent_ports::ModelError> {
    Ok(ModelResponse {
        text: text.into(),
        calls,
        usage: Usage::default(),
    })
}

fn host(dispatch: Arc<Notes>) -> HostBindings {
    let caps = |max_tier, max_effect| AudienceCaps {
        max_tier,
        max_effect,
        limits: agent_core::Limits::default(),
        quota: agent_domain::Quota::default(),
    };
    let audiences = [
        ("admin".to_owned(), caps(Tier::T1, EffectClass::External)),
        ("guest".to_owned(), caps(Tier::T0, EffectClass::Read)),
    ]
    .into();
    let mut host = HostBindings::new(dispatch, audiences);
    host.reads = vec![agent_domain::PathGrant::under("/notes", ["admin", "guest"])];
    host.writes = vec![agent_domain::PathGrant::exact(
        "/notes/proposals",
        ["admin"],
    )];
    host.max_effect = EffectClass::External;
    host.allowed_origins = vec!["https://api.crossref.org".into()];
    host.memory_scopes = [(
        "global".to_owned(),
        HostScope {
            read: ["admin".to_owned()].into(),
            propose: ["admin".to_owned()].into(),
        },
    )]
    .into();
    host.provided = ["notes_store".to_owned()].into();
    let both: std::collections::BTreeSet<String> = ["admin".to_owned(), "guest".to_owned()].into();
    host.placeholders = [("owner".to_owned(), both.clone())].into();
    host.routes = [
        ("balanced".to_owned(), both.clone()),
        ("small".to_owned(), both),
    ]
    .into();
    host
}

/// Runs one of the contract's agents against a scripted model and returns how it ended and what reached the host.
async fn run(
    agent: &str,
    script: Vec<Result<ModelResponse, agent_ports::ModelError>>,
) -> (Finished, Vec<Request>) {
    let seen = Arc::new(Notes(Mutex::new(Vec::new())));
    let host = host(seen.clone());
    let domain = DomainContract::from_json(CONTRACT)
        .and_then(|contract| contract.assemble(&host))
        .expect("the contract is accepted");
    // Each audience has its own hub: only the tools built for the agent's audience are registered at all.
    let audience = domain
        .agents
        .iter()
        .find(|decl| decl.spec.name == agent)
        .expect("agent")
        .audience
        .clone();
    let tools = Tools::new(
        domain.tools_for(&audience).to_vec(),
        &["publish", "delete", "send", "deploy"],
    )
    .expect("registers");
    let packs =
        PackSet::compose(vec![domain.manifest_for(&audience)], &host.provided).expect("composes");
    packs.check_against(tools.registry()).expect("matches");
    let compiled = domain.compile(agent, &packs).expect("compiles").spec;
    let config = Config {
        role: compiled.role.clone(),
        limits: compiled.limits,
        policy: Policy::new().with_role(compiled.role.clone(), compiled.role_policy.clone()),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let runtime = Runtime {
        model: ScriptedModel::new(script),
        store: Arc::new(InMemoryRunStore::new()),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };
    let mut inbox = ScriptedInbox::then_silent([]);
    let mut sink = RecordingSink::default();
    let done = runtime
        .start(
            RunId(Uuid::from_u128(1)),
            vec![agent_core::Message::text(
                agent_core::Role::User,
                "tidy groceries",
            )],
            &config,
            &mut inbox,
            &mut sink,
        )
        .await
        .expect("runs");
    let sent = seen.0.lock().expect("lock").clone();
    (done, sent)
}

#[tokio::test]
async fn a_domain_added_as_json_runs_an_agent_that_reads_and_proposes() {
    let (done, sent) = run(
        "tidy",
        vec![
            say(
                vec![call("c1", "notes.search", json!({"q": "groceries"}))],
                "",
            ),
            say(
                vec![call("c2", "notes.read", json!({"id": "groceries"}))],
                "",
            ),
            say(
                vec![call(
                    "c3",
                    "notes.propose_edit",
                    json!({"id": "groceries", "text": "milk, eggs, bread"}),
                )],
                "",
            ),
            say(vec![], "Proposed a tidier note."),
        ],
    )
    .await;

    assert_eq!(done.run.state, RunState::Done);
    assert_eq!(sent.len(), 3);
    assert!(sent.iter().all(|request| request.audience == "admin"));
    assert_eq!(
        sent[0].query,
        vec![("q".to_owned(), "groceries".to_owned())]
    );
    assert_eq!(
        sent[2].body,
        Some(json!({"id": "groceries", "text": "milk, eggs, bread"}))
    );
}

#[tokio::test]
async fn a_guest_model_that_asks_for_an_admin_tool_is_refused_and_nothing_reaches_the_host() {
    let (done, sent) = run(
        "finder",
        vec![
            say(
                vec![call("c1", "notes.read", json!({"id": "groceries"}))],
                "",
            ),
            say(
                vec![call(
                    "c2",
                    "notes.propose_edit",
                    json!({"id": "groceries", "text": "x"}),
                )],
                "",
            ),
            say(
                vec![call("c3", "notes.search", json!({"q": "groceries"}))],
                "",
            ),
            say(vec![], "Found it."),
        ],
    )
    .await;

    assert_eq!(done.run.state, RunState::Done);
    // Only the search, the one tool the contract opens to guests, got through.
    assert_eq!(sent.len(), 1);
    assert_eq!(sent[0].path, "/notes");
    assert_eq!(sent[0].audience, "guest");
    let refused = done
        .messages
        .iter()
        .flat_map(|message| &message.parts)
        .filter(|part| matches!(part, agent_core::Part::ToolResult { is_error: true, .. }))
        .count();
    assert_eq!(refused, 2);
}
