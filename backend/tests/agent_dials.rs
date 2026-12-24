//! What the assistant may do alone (docs/AGENT-PLAN.md §59, §67 M286), against a real Postgres.

mod support;

use agent_core::{CallId, EffectClass, Event, RunId, ToolCall, ToolDescriptor, ToolName, Usage};
use agent_ports::{RunStore, StepRecord};
use genuine_dev::infra::agent::dials::{self, Dial, MAY_BE_DONE, Standing};
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings, Roster};
use genuine_dev::infra::agent::run_index::{self, Audience};
use genuine_dev::infra::agent::{run_store, threads};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

async fn desk() -> (PgPool, AgentDomains) {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    (pool, domains)
}

fn owners(pool: &PgPool, domains: &AgentDomains) -> Roster {
    domains
        .owner_roster(pool, domains.owner_port(String::new()), None, false)
        .expect("the owner's roster")
}

fn name(tool: &str) -> ToolName {
    ToolName::new(tool).expect("a tool name")
}

#[tokio::test]
async fn everything_starts_at_ask_me_and_every_row_is_a_change_that_asks() {
    let (pool, domains) = desk().await;
    let roster = owners(&pool, &domains);

    let rows = dials::rows(&pool, Uuid::now_v7(), &roster.descriptors())
        .await
        .expect("rows");

    assert_eq!(rows.len(), MAY_BE_DONE.len(), "a tool is gone");
    assert!(rows.iter().all(|row| row.dial == Dial::Ask && !row.changed));
    for (tool, _) in MAY_BE_DONE {
        let descriptor = roster
            .descriptors()
            .into_iter()
            .find(|one| one.name.as_str() == *tool)
            .expect("the tool");
        assert_eq!(descriptor.effect, EffectClass::Propose, "{tool}");
        assert!(descriptor.requires_owner, "{tool}");
    }
}

#[tokio::test]
async fn a_choice_holds_for_its_owner_and_its_tool_until_that_tool_changes() {
    let (pool, domains) = desk().await;
    let roster = owners(&pool, &domains);
    let tools = roster.descriptors();
    let owner = Uuid::now_v7();
    for (tool, dial) in [
        ("ideas.add", Dial::Do),
        ("docs.move_block", Dial::Suggest),
        ("docs.duplicate", Dial::Do),
        ("docs.duplicate", Dial::Ask),
    ] {
        assert!(
            dials::choose(&pool, owner, &tools, tool, dial)
                .await
                .expect("kept")
        );
    }

    let standing = dials::standing(&pool, owner, &tools)
        .await
        .expect("standing");
    assert_eq!(
        standing,
        Standing {
            done: [name("ideas.add")].into(),
            suggested: [name("docs.move_block")].into(),
        }
    );
    let stranger = dials::standing(&pool, Uuid::now_v7(), &tools)
        .await
        .expect("standing");
    assert_eq!(stranger, Standing::default());

    // The same tool with other input: what was allowed is not what it does now.
    let mut changed: Vec<ToolDescriptor> = tools.iter().map(|tool| (*tool).clone()).collect();
    for tool in &mut changed {
        tool.input_schema =
            json!({ "type": "object", "properties": { "publish": { "type": "boolean" } } });
    }
    let changed: Vec<&ToolDescriptor> = changed.iter().collect();
    let standing = dials::standing(&pool, owner, &changed)
        .await
        .expect("standing");
    assert!(standing.done.is_empty(), "a changed tool asks again");
    assert_eq!(standing.suggested, [name("docs.move_block")].into());
    let rows = dials::rows(&pool, owner, &changed).await.expect("rows");
    assert!(
        rows.iter()
            .any(|row| row.tool == "ideas.add" && row.changed)
    );
}

#[tokio::test]
async fn nothing_that_reaches_a_reader_can_be_chosen() {
    let (pool, domains) = desk().await;
    let roster = owners(&pool, &domains);
    for tool in [
        "docs.set_status",
        "docs.delete",
        "redirects.set",
        "memory.remember",
    ] {
        let kept = dials::choose(&pool, Uuid::now_v7(), &roster.descriptors(), tool, Dial::Do)
            .await
            .expect("answered");
        assert!(!kept, "{tool}");
    }
}

/// A turn whose run asked for `calls` of `ideas.add`, each answered as given.
async fn asked(pool: &PgPool, answers: &[bool], outside_text: bool) {
    let run = Uuid::now_v7();
    let thread = threads::create(&stores(pool), "Rings")
        .await
        .expect("a conversation");
    threads::begin_turn(&stores(pool), thread, run, "Any ideas?")
        .await
        .expect("begin");
    sqlx::query("update agent_thread_turns set outside_text = $2 where run_id = $1")
        .bind(run)
        .bind(outside_text)
        .execute(pool)
        .await
        .expect("marked");
    run_index::register(pool, run, Audience::Admin, Some(Uuid::now_v7()), None)
        .await
        .expect("run");
    let store = run_store(pool.clone());
    let calls: Vec<ToolCall> = (0..answers.len())
        .map(|at| ToolCall {
            id: CallId::new(format!("c{at}")).expect("id"),
            tool: name("ideas.add"),
            args: json!({ "title": "Rings" }),
        })
        .collect();
    let ids: Vec<CallId> = calls.iter().map(|call| call.id.clone()).collect();
    let mut events = vec![Event::ModelFinished {
        now_ms: 1,
        usage: Usage::default(),
        calls,
        attempts: 0,
        unmade_change: false,
    }];
    events.extend(
        ids.into_iter()
            .zip(answers)
            .map(|(call, approve)| Event::OwnerDecision {
                now_ms: 2,
                call,
                approve: *approve,
                edited: None,
            }),
    );
    for (seq, event) in (0u64..).zip(events) {
        let record = StepRecord::from_event(seq, &event).expect("a record");
        store.append(RunId(run), record).await.expect("step");
    }
}

#[tokio::test]
async fn the_owner_reads_what_would_have_been_made_without_asking() {
    let pool = fresh_database().await;
    asked(&pool, &[true, false], false).await;
    asked(&pool, &[true], true).await;

    let lately = dials::lately(&pool, "ideas.add").await.expect("counted");

    assert_eq!((lately.asked, lately.refused, lately.still_ask), (3, 1, 1));
    assert_eq!(lately.without_asking.len(), 2);
    assert_eq!(lately.without_asking[0].question, "Any ideas?");
    assert_eq!(
        dials::lately(&pool, "ideas.update")
            .await
            .expect("counted")
            .asked,
        0
    );
}
