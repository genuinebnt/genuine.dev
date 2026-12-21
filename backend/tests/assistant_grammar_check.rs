//! `grammar.check`, the assistant's read-only use of the writing checker, against a real Postgres (the owner's dictionary
//! lives there).

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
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
