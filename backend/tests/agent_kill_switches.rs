//! The owner's per-tool and per-model kill switches against a real Postgres: a switched-off tool refuses at the call (in
//! the owner's runs and in visitors'), the choice survives a restart, and turning it back on restores it.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings, Roster};
use serde_json::json;
use uuid::Uuid;

use support::fresh_database;

const TOOL: &str = "glossary.add";

async fn refusal(roster: &Roster, tool: &str) -> String {
    let tool = roster
        .tools
        .iter()
        .find(|candidate| candidate.descriptor().name.as_str() == tool)
        .expect("the tool is in the roster");
    let context = ToolContext::detached(
        RunId(Uuid::from_u128(1)),
        CallId::new("c1").expect("id"),
        String::new(),
    );
    // With the tool on, the call goes on to the app's router, which is not attached here, and fails for that reason.
    tool.call(context, json!({}))
        .await
        .err()
        .map(|error| error.message)
        .unwrap_or_default()
}

fn owner_roster(domains: &AgentDomains, pool: &sqlx::PgPool) -> Roster {
    domains
        .owner_roster(pool, domains.owner_port("token".to_owned()), None, false)
        .expect("the owner's roster builds")
}

#[tokio::test]
async fn a_switched_off_tool_refuses_in_a_roster_built_before_and_after_and_the_choice_is_kept() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let before = owner_roster(&domains, &pool);
    assert!(!refusal(&before, TOOL).await.contains("switched off"));

    domains
        .kill_switches()
        .set_tool(&pool, TOOL, true)
        .await
        .expect("off");
    assert!(
        refusal(&before, TOOL).await.contains("switched off"),
        "a roster already handed out is refused too"
    );
    assert!(
        refusal(&owner_roster(&domains, &pool), TOOL)
            .await
            .contains("switched off")
    );
    assert!(
        !refusal(&owner_roster(&domains, &pool), "ideas.add")
            .await
            .contains("switched off"),
        "other tools are untouched"
    );

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_switches(&pool).await;
    assert!(restarted.kill_switches().tools_off().contains(TOOL));

    restarted
        .kill_switches()
        .set_tool(&pool, TOOL, false)
        .await
        .expect("on");
    assert!(
        !refusal(&owner_roster(&restarted, &pool), TOOL)
            .await
            .contains("switched off")
    );
}

#[tokio::test]
async fn a_switched_off_model_is_kept_and_listed_for_the_next_run_to_skip() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    domains
        .kill_switches()
        .set_route(&pool, "deep", true)
        .await
        .expect("off");

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_switches(&pool).await;
    assert!(restarted.kill_switches().routes_off().contains("deep"));
    assert!(
        restarted.declares_tool(TOOL) && !restarted.declares_tool("nothing.here"),
        "a switch is only for a tool a contract declares"
    );
}
