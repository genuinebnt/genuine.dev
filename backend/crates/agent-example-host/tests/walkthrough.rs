//! How a second app uses the harness: compose, compile, run. Public API only.

// An integration test file is not `cfg(test)` to clippy, so its helpers need the allowance the test functions get.
#![allow(clippy::expect_used)]

use std::sync::Arc;

use agent_core::{Config, DetectorConfig, Policy, RunId, RunState};
use agent_core::{Message, Role, ToolCall, Usage};
use agent_example_host::{
    PROMPT_PLACEHOLDERS, PROMPT_SEGMENTS, RESERVED_VERBS, SKILL_TEXT, agent_spec, host_caps,
    pack_manifest, provided_capabilities, tools,
};
use agent_pack::{PackSet, compile};
use agent_ports::{ModelResponse, Tool};
use agent_runtime::catalogue::{PromptCatalogue, SkillCatalogue};
use agent_runtime::{Runtime, Tools};
use agent_testkit::{
    FakeClock, InMemoryRunStore, InMemorySource, RecordingSink, ScriptedAdmission, ScriptedInbox,
    ScriptedModel,
};
use serde_json::json;
use uuid::Uuid;

fn call(id: &str, tool: &str, args: serde_json::Value) -> ToolCall {
    ToolCall {
        id: agent_core::CallId::new(id).expect("id"),
        tool: agent_core::ToolName::new(tool).expect("tool"),
        args,
    }
}

fn answer(text: &str, calls: Vec<ToolCall>) -> Result<ModelResponse, agent_ports::ModelError> {
    Ok(ModelResponse {
        text: text.into(),
        calls,
        usage: Usage::default(),
    })
}

#[tokio::test]
async fn a_notes_agent_searches_reads_and_proposes_an_edit() {
    // 1. The host registers its tools; the registry refuses reserved verbs and duplicates.
    let (list, proposals) = tools();
    let tools: Tools = Tools::new(list, RESERVED_VERBS).expect("tools register");

    // 2. Packs are composed against what the host provides and checked against its registry.
    let packs = PackSet::compose(
        vec![pack_manifest().expect("manifest")],
        &provided_capabilities(),
    )
    .expect("composes");
    packs
        .check_against(tools.registry())
        .expect("matches registry");

    // 3. The spec is compiled against the host's caps into a role policy.
    let compiled = compile(&agent_spec().expect("spec"), &packs, &host_caps()).expect("compiles");
    let config = Config {
        role: compiled.role.clone(),
        limits: compiled.limits,
        policy: Policy::new().with_role(compiled.role.clone(), compiled.role_policy.clone()),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };

    // 4. The runtime runs it with a scripted model.
    let model = ScriptedModel::new([
        answer(
            "",
            vec![call("c1", "notes.search", json!({"q": "groceries"}))],
        ),
        answer(
            "",
            vec![call("c2", "notes.read", json!({"id": "groceries"}))],
        ),
        answer(
            "",
            vec![call(
                "c3",
                "notes.propose_edit",
                json!({"id": "groceries", "text": "milk, eggs, bread"}),
            )],
        ),
        answer("I removed the empty item.", vec![]),
    ]);
    let runtime = Runtime {
        model,
        store: Arc::new(InMemoryRunStore::new()),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };
    let finished = runtime
        .start(
            RunId(Uuid::nil()),
            vec![Message::text(Role::User, "tidy my grocery note")],
            &config,
            &mut ScriptedInbox::then_silent([]),
            &mut RecordingSink::default(),
        )
        .await
        .expect("drives");

    assert_eq!(finished.run.state, RunState::Done);
    let proposals = proposals.lock().expect("lock");
    assert_eq!(proposals.len(), 1);
    assert_eq!(proposals[0]["text"], "milk, eggs, bread");
}

#[test]
fn the_host_cannot_register_a_tool_that_publishes() {
    let publish: Arc<dyn Tool> = Arc::new(agent_testkit::FnTool::new(
        agent_testkit::descriptor(
            "publish_note",
            agent_core::EffectClass::External,
            agent_core::Site::Server,
        ),
        |_| Ok(agent_ports::ToolOutput::content(json!({}))),
    ));
    assert!(Tools::new(vec![publish], RESERVED_VERBS).is_err());
}

#[tokio::test]
async fn the_notes_app_registers_a_skill_and_prompt_segments_through_the_sources() {
    let (list, _proposals) = tools();
    let tools: Tools = Tools::new(list, RESERVED_VERBS).expect("tools register");
    let registered: std::collections::BTreeSet<String> = tools
        .registry()
        .iter()
        .map(|tool| tool.name.as_str().to_owned())
        .collect();

    let skills = SkillCatalogue::load(
        &InMemorySource::with([("tidy-notes", SKILL_TEXT)]),
        &registered,
    )
    .await
    .expect("the skill names only tools the host registered");
    assert_eq!(skills.listing().len(), 1);

    let placeholders: std::collections::BTreeSet<&str> =
        PROMPT_PLACEHOLDERS.iter().copied().collect();
    let prompts = PromptCatalogue::load(
        &InMemorySource::with(PROMPT_SEGMENTS.iter().copied()),
        &placeholders,
    )
    .await
    .expect("segments load");
    let text = prompts
        .compose(
            &["terse", "base"],
            &std::collections::BTreeMap::from([("owner", "Sam")]),
        )
        .expect("composes");
    assert_eq!(
        text,
        "You tidy notes for Sam. You can read and propose; you cannot delete.\n\nAnswer in one sentence."
    );
}
