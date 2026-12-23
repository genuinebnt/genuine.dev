//! What each of the assistant's agents proposed, had accepted and cost (docs/AGENT-PLAN.md §35, §47), against a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_threads.rs`.

mod support;

use genuine_dev::app::ports::AiUsage;
use genuine_dev::domain::AiFeature;
use genuine_dev::infra::ai_outcomes::{self, AgentOutcomes};
use genuine_dev::infra::ai_usage::{Call, Outcome};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn proposal(pool: &PgPool, agent: Option<&str>, state: &str, decided_days_ago: i32) {
    let run = Uuid::now_v7();
    sqlx::query(
        "insert into agent_runs (id, audience, agent, state) values ($1, 'admin', $2, 'finished')",
    )
    .bind(run)
    .bind(agent)
    .execute(pool)
    .await
    .expect("a run");
    sqlx::query(
        "insert into agent_proposals (id, run_id, source, kind, slug, payload, state, decided_at)
         values ($1, $2, 'chat', 'replace_text', 'wal', '{}', $3, now() - make_interval(days => $4))",
    )
    .bind(Uuid::now_v7())
    .bind(run)
    .bind(state)
    .bind(decided_days_ago)
    .execute(pool)
    .await
    .expect("a proposal");
}

async fn call(pool: &PgPool, agent: Option<&str>, cost_usd: f64) {
    let usage = AiUsage {
        cost_usd: Some(cost_usd),
        ..AiUsage::default()
    };
    let mut request = Call::owners(pool, AiFeature::Agent, "Answer in a conversation");
    if let Some(agent) = agent {
        request = request.by_agent(agent);
    }
    request
        .sent("gemini", "a-model")
        .ended(Outcome::Ok, &usage, &[])
        .await;
}

#[tokio::test(flavor = "multi_thread")]
async fn an_agents_cost_is_set_beside_what_was_accepted_from_it_and_the_month_before() {
    let pool = fresh_database().await;
    proposal(&pool, None, "accepted", 1).await;
    proposal(&pool, Some("assistant"), "rejected", 2).await;
    proposal(&pool, Some("assistant"), "accepted", 40).await;
    proposal(&pool, Some("editor"), "accepted", 3).await;
    // Decided only in the window before: nothing to judge now.
    proposal(&pool, Some("retired"), "accepted", 45).await;
    call(&pool, Some("assistant"), 3.0).await;
    sqlx::query("update ai_calls set created_at = now() - interval '40 days'")
        .execute(&pool)
        .await
        .expect("aged");
    call(&pool, Some("assistant"), 0.25).await;
    call(&pool, Some("assistant"), 0.25).await;
    call(&pool, None, 9.0).await;

    let agents = ai_outcomes::by_agent(&pool, 30, "assistant")
        .await
        .expect("the table");

    assert_eq!(
        agents,
        [
            AgentOutcomes {
                agent: "assistant".to_owned(),
                accepted: 1,
                rejected: 1,
                cost_usd: Some(0.5),
                accepted_before: 1,
                cost_before_usd: Some(3.0),
            },
            AgentOutcomes {
                agent: "editor".to_owned(),
                accepted: 1,
                rejected: 0,
                cost_usd: None,
                accepted_before: 0,
                cost_before_usd: None,
            },
        ]
    );
}
