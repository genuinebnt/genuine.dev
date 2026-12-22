//! The owner's per-tool and per-model kill switches against a real Postgres: a switched-off tool refuses at the call (in
//! the owner's runs and in visitors'), the choice survives a restart, and turning it back on restores it.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use agent_runtime::switches::ToolSwitches;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings, Roster};
use genuine_dev::infra::agent::kill_switches::Kind;
use serde_json::json;
use uuid::Uuid;

use support::fresh_database;

const TOOL: &str = "glossary.add";

async fn refusal(roster: &Roster, tool: &str) -> String {
    refusal_in(roster, tool, 1).await
}

async fn refusal_in(roster: &Roster, tool: &str, run: u128) -> String {
    let tool = roster
        .tools
        .iter()
        .find(|candidate| candidate.descriptor().name.as_str() == tool)
        .expect("the tool is in the roster");
    let context = ToolContext::detached(
        RunId(Uuid::from_u128(run)),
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

#[tokio::test]
async fn a_tool_on_for_half_the_runs_refuses_the_same_half_every_time_and_the_share_is_kept() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let switches = domains.kill_switches();
    let run = |n: u128| RunId(Uuid::from_u128(n));

    switches
        .set_share(&pool, Kind::Tool, TOOL, 50)
        .await
        .expect("share");
    let refused: Vec<u128> = (0..200)
        .filter(|n| switches.is_off_for(run(*n), TOOL))
        .collect();
    assert!(
        (70..=130).contains(&refused.len()),
        "about half of 200 runs, got {}",
        refused.len()
    );
    assert!(
        refused.iter().all(|n| switches.is_off_for(run(*n), TOOL)),
        "a run gets the same answer every time"
    );
    let (turned_away, let_in) = (
        refused[0],
        (0..200)
            .find(|n| !refused.contains(n))
            .expect("one is let in"),
    );
    let roster = owner_roster(&domains, &pool);
    assert!(
        refusal_in(&roster, TOOL, turned_away)
            .await
            .contains("switched off")
    );
    assert!(
        !refusal_in(&roster, TOOL, let_in)
            .await
            .contains("switched off")
    );
    assert!(!switches.is_off(TOOL), "it is not off for everyone");

    let restarted = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    restarted.restore_switches(&pool).await;
    assert_eq!(
        restarted.kill_switches().shares().tools.get(TOOL),
        Some(&50)
    );

    switches
        .set_share(&pool, Kind::Tool, TOOL, 100)
        .await
        .expect("all");
    assert!((0..200).all(|n| !switches.is_off_for(run(n), TOOL)));
    assert!(switches.shares().tools.is_empty());
}

#[tokio::test]
async fn a_model_on_for_a_share_of_runs_is_left_out_of_the_rest() {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let switches = domains.kill_switches();

    switches
        .set_share(&pool, Kind::Route, "deep", 25)
        .await
        .expect("share");

    let left_out = (0..400u128)
        .filter(|key| switches.routes_off_for(*key).contains("deep"))
        .count();
    assert!(
        (250..=350).contains(&left_out),
        "about three in four, got {left_out}"
    );
    assert!(
        switches.routes_off().is_empty(),
        "the model is not off for everyone"
    );
}
