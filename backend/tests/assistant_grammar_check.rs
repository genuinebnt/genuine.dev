//! `grammar.check`, the assistant's read-only use of the writing checker, against a real Postgres (the owner's dictionary
//! lives there).

mod support;

use std::sync::Arc;

use agent_core::{
    CallId, Config, DetectorConfig, Message, Policy, Role, RunId, RunState, ToolCall, ToolName,
    Usage,
};
use agent_ports::{ModelResponse, ToolContext};
use agent_runtime::{Runtime, Tools};
use agent_testkit::{
    FakeClock, InMemoryRunStore, RecordingSink, ScriptedAdmission, ScriptedInbox, ScriptedModel,
};
use genuine_dev::infra::agent::assistant::RESERVED_VERBS;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings};
use genuine_dev::infra::agent::grammar_pack;
use genuine_dev::infra::grammar_settings::PgGrammarSettings;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn check(pool: &PgPool, text: &str) -> Result<Value, agent_ports::ToolError> {
    let tool = grammar_pack::read_tools(pool).expect("tools").remove(0);
    assert!(!tool.descriptor().requires_owner);
    tool.call(
        ToolContext::detached(
            RunId(Uuid::now_v7()),
            CallId::new("c1").expect("id"),
            "k".into(),
        ),
        json!({ "text": text }),
    )
    .await
    .map(|output| output.content)
}

#[tokio::test]
async fn an_issue_is_quoted_and_the_owners_dictionary_silences_it() {
    let pool = fresh_database().await;
    let text = "The renderer uses a zorbleflux to draw the page.";

    let before = check(&pool, text).await.expect("checked");
    PgGrammarSettings::new(pool.clone())
        .add_word("zorbleflux", None)
        .await
        .expect("added");
    let after = check(&pool, text).await.expect("checked");

    let quotes: Vec<&str> = before["issues"]
        .as_array()
        .expect("issues")
        .iter()
        .filter_map(|issue| issue["quote"].as_str())
        .collect();
    assert!(quotes.contains(&"zorbleflux"), "{quotes:?}");
    assert_eq!(after["total"], 0);
}

#[tokio::test]
async fn an_empty_or_huge_passage_is_refused_instead_of_checked() {
    let pool = fresh_database().await;

    assert!(check(&pool, "   ").await.is_err());
    assert!(check(&pool, &"word ".repeat(5_000)).await.is_err());
}

/// The owner's assistant, built from the real contracts (the same roster a chat run gets), driven by a scripted model.
/// A run the model starts by calling `grammar.check` reaches the checker with the owner's dictionary and gets the issues
/// back, which is the live run §61 asks for with the model's answers written down in advance.
#[tokio::test]
async fn a_run_where_the_model_calls_grammar_check_gets_the_issues_and_answers_from_them() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts read");
    let roster = domains
        .owner_roster(&pool, domains.owner_port("token".to_owned()), None, false)
        .expect("roster");
    let tools = Tools::new(roster.tools, RESERVED_VERBS).expect("tools register");
    roster
        .packs
        .check_against(tools.registry())
        .expect("packs match");
    let compiled = roster.agent;
    let config = Config {
        role: compiled.role.clone(),
        limits: compiled.limits,
        policy: Policy::new().with_role(compiled.role.clone(), compiled.role_policy.clone()),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let passage = "The renderer uses a zorbleflux to draw the page. It have two passes.";
    let asks = ModelResponse {
        text: String::new(),
        calls: vec![ToolCall {
            id: CallId::new("c1").expect("id"),
            tool: ToolName::new(grammar_pack::CHECK).expect("tool"),
            args: json!({ "text": passage }),
        }],
        usage: Usage::default(),
    };
    let answers = ModelResponse {
        text: "Two things to fix: `zorbleflux` and “It have”.".to_owned(),
        calls: vec![],
        usage: Usage::default(),
    };
    let runtime = Runtime {
        model: ScriptedModel::new([Ok(asks), Ok(answers)]),
        store: Arc::new(InMemoryRunStore::new()),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };

    let finished = runtime
        .start(
            RunId(Uuid::now_v7()),
            vec![Message::text(
                Role::User,
                "Proofread this paragraph for me.",
            )],
            &config,
            &mut ScriptedInbox::then_silent([]),
            &mut RecordingSink::default(),
        )
        .await
        .expect("the run is driven");

    assert_eq!(finished.run.state, RunState::Done);
    let second_request = format!("{:?}", runtime.model.requests()[1]);
    assert!(
        second_request.contains("zorbleflux"),
        "the issue never reached the model: {second_request}"
    );
    assert!(!second_request.contains("denied"), "{second_request}");
}
