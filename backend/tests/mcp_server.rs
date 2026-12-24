//! The MCP server (docs/AGENT-PLAN.md §36) against a real Postgres: a token works only while it is live and only for its scope,
//! and a client's suggestion is kept for the owner and changes nothing.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_ports::BoxFuture;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::mcp_server;
use genuine_dev::infra::agent::mcp_tokens::{self, Scope};
use genuine_dev::infra::agent::proposals;
use serde_json::{Value, json};

use support::fresh_database;

/// One document, `wal`, and a list with it in; a write is a failure, because the server must never write.
struct Desk;

impl AdminDispatch for Desk {
    fn get(&self, uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            if uri == "/api/admin/docs" {
                return Ok((
                    200,
                    json!([{ "slug": "wal", "title": "Write-ahead logs", "status": "draft" }]),
                ));
            }
            if uri.starts_with("/api/admin/insights?surface=") {
                let surface = uri.rsplit('=').next().unwrap_or("");
                // The same card on both surfaces, to show a client sees it once.
                let mut cards = vec![
                    json!({ "key": "backup", "headline": "No backup this week", "severity": "warn", "body": "The last good backup is 9 days old." }),
                ];
                if surface == "articles" {
                    cards.push(json!({ "key": "alt", "headline": "3 images lack alt text", "severity": "note", "body": "Screen readers skip them." }));
                }
                return Ok((200, json!({ "insights": cards })));
            }
            if uri == "/api/admin/docs/nope/open" {
                return Ok((404, json!({})));
            }
            Ok((
                200,
                json!({ "slug": "wal", "title": "Write-ahead logs", "status": "draft", "body_markdown": "A log comes first." }),
            ))
        })
    }

    fn write(
        &self,
        _: WriteVerb,
        uri: String,
        _: Option<Value>,
        _: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move { Err(format!("the MCP server must not write: {uri}")) })
    }
}

fn request(id: u32, method: &str, params: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params })
}

fn call(tool: &str, arguments: Value) -> Value {
    request(
        1,
        "tools/call",
        json!({ "name": tool, "arguments": arguments }),
    )
}

async fn answer(pool: &sqlx::PgPool, scope: Scope, message: Value) -> Value {
    mcp_server::handle(pool, &Desk, scope, &message)
        .await
        .expect("an answer")
}

fn tool_names(answer: &Value) -> Vec<&str> {
    answer["result"]["tools"]
        .as_array()
        .expect("tools")
        .iter()
        .filter_map(|tool| tool["name"].as_str())
        .collect()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_token_works_until_it_is_revoked_or_expires_and_only_its_hash_is_kept() {
    let pool = fresh_database().await;
    let (info, token) = mcp_tokens::make(&pool, "Claude Desktop", Scope::Propose, 30)
        .await
        .unwrap();

    assert_eq!(
        mcp_tokens::authenticate(&pool, &token).await.unwrap(),
        Some(Scope::Propose)
    );
    assert_eq!(
        mcp_tokens::authenticate(&pool, "mcp_wrong").await.unwrap(),
        None
    );
    let stored: String = sqlx::query_scalar("select token_hash from mcp_tokens")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(!stored.contains(&token));

    sqlx::query("update mcp_tokens set expires_at = now() - interval '1 minute'")
        .execute(&pool)
        .await
        .unwrap();
    assert_eq!(
        mcp_tokens::authenticate(&pool, &token).await.unwrap(),
        None,
        "expired"
    );

    sqlx::query("update mcp_tokens set expires_at = now() + interval '1 day'")
        .execute(&pool)
        .await
        .unwrap();
    assert!(mcp_tokens::revoke(&pool, info.id).await.unwrap());
    assert_eq!(
        mcp_tokens::authenticate(&pool, &token).await.unwrap(),
        None,
        "revoked"
    );
    assert!(
        !mcp_tokens::revoke(&pool, info.id).await.unwrap(),
        "already revoked"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn a_read_token_is_offered_no_way_to_propose_and_cannot_call_it() {
    let pool = fresh_database().await;

    let read = answer(&pool, Scope::Read, request(1, "tools/list", json!({}))).await;
    let propose = answer(&pool, Scope::Propose, request(1, "tools/list", json!({}))).await;
    let refused = answer(
        &pool,
        Scope::Read,
        call(
            "propose_replace_text",
            json!({ "slug": "wal", "quote": "A log", "replacement": "The log" }),
        ),
    )
    .await;

    assert_eq!(tool_names(&read), ["search_documents", "read_document"]);
    assert_eq!(
        tool_names(&propose),
        ["search_documents", "read_document", "propose_replace_text"]
    );
    assert!(refused["error"].is_object());
    let waiting: i64 = sqlx::query_scalar("select count(*) from agent_proposals")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(waiting, 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_suggestion_is_kept_for_the_owner_as_coming_from_outside_and_changes_nothing() {
    let pool = fresh_database().await;

    let found = answer(
        &pool,
        Scope::Propose,
        call("search_documents", json!({ "query": "write" })),
    )
    .await;
    let read = answer(
        &pool,
        Scope::Propose,
        call("read_document", json!({ "slug": "wal" })),
    )
    .await;
    let kept = answer(
        &pool,
        Scope::Propose,
        call("propose_replace_text", json!({ "slug": "wal", "quote": "A log comes first.", "replacement": "The log comes first.", "why": "reads better" })),
    )
    .await;
    let missing = answer(
        &pool,
        Scope::Propose,
        call(
            "propose_replace_text",
            json!({ "slug": "wal", "quote": "not in it", "replacement": "x" }),
        ),
    )
    .await;

    assert!(
        found["result"]["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("wal — Write-ahead logs")
    );
    assert!(
        read["result"]["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("A log comes first.")
    );
    assert_eq!(kept["result"]["isError"], false);
    assert_eq!(
        missing["result"]["isError"], true,
        "a passage that is not there is said so, not stored"
    );
    let waiting = proposals::pending(&pool).await.unwrap();
    assert_eq!(waiting.len(), 1);
    assert_eq!(waiting[0].source, "mcp");
    assert_eq!(waiting[0].payload["why"], "reads better");
}

#[tokio::test(flavor = "multi_thread")]
async fn the_handshake_is_answered_and_a_notification_is_not() {
    let pool = fresh_database().await;

    let hello = answer(
        &pool,
        Scope::Read,
        request(1, "initialize", json!({ "protocolVersion": "2025-03-26" })),
    )
    .await;
    let note = mcp_server::handle(
        &pool,
        &Desk,
        Scope::Read,
        &json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
    )
    .await;

    assert_eq!(hello["result"]["protocolVersion"], "2025-03-26");
    assert!(hello["result"]["capabilities"]["tools"].is_object());
    assert!(note.is_none());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_client_can_list_and_read_documents_and_the_insights_as_resources_and_nothing_else() {
    let pool = fresh_database().await;

    let listed = answer(&pool, Scope::Read, request(1, "resources/list", json!({}))).await;
    let uris: Vec<&str> = listed["result"]["resources"]
        .as_array()
        .expect("resources")
        .iter()
        .filter_map(|resource| resource["uri"].as_str())
        .collect();
    let doc = answer(
        &pool,
        Scope::Read,
        request(2, "resources/read", json!({ "uri": "genuine://docs/wal" })),
    )
    .await;
    let insights = answer(
        &pool,
        Scope::Read,
        request(3, "resources/read", json!({ "uri": "genuine://insights" })),
    )
    .await;
    let missing = answer(
        &pool,
        Scope::Read,
        request(4, "resources/read", json!({ "uri": "genuine://docs/nope" })),
    )
    .await;
    let outside = answer(
        &pool,
        Scope::Read,
        request(5, "resources/read", json!({ "uri": "file:///etc/passwd" })),
    )
    .await;
    let traversal = answer(
        &pool,
        Scope::Read,
        request(
            6,
            "resources/read",
            json!({ "uri": "genuine://docs/../admin" }),
        ),
    )
    .await;

    assert_eq!(uris, ["genuine://insights", "genuine://docs/wal"]);
    assert!(
        doc["result"]["contents"][0]["text"]
            .as_str()
            .unwrap()
            .contains("A log comes first.")
    );
    let text = insights["result"]["contents"][0]["text"].as_str().unwrap();
    assert_eq!(
        text.matches("No backup this week").count(),
        1,
        "once, not once per surface"
    );
    assert!(text.contains("3 images lack alt text"));
    for refused in [&missing, &outside, &traversal] {
        assert_eq!(refused["error"]["code"], -32002);
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_prompt_tells_a_read_only_client_to_report_and_a_proposing_one_to_leave_suggestions() {
    let pool = fresh_database().await;
    let get = |scope, name: &str| {
        let message = request(
            1,
            "prompts/get",
            json!({ "name": name, "arguments": { "slug": "wal" } }),
        );
        let pool = pool.clone();
        async move { answer(&pool, scope, message).await }
    };

    let read = get(Scope::Read, "review_draft").await;
    let propose = get(Scope::Propose, "review_draft").await;
    let unknown = get(Scope::Propose, "delete_everything").await;
    let bad_address = answer(
        &pool,
        Scope::Propose,
        request(
            2,
            "prompts/get",
            json!({ "name": "review_draft", "arguments": { "slug": "../x" } }),
        ),
    )
    .await;

    let words = |answer: &Value| {
        answer["result"]["messages"][0]["content"]["text"]
            .as_str()
            .unwrap()
            .to_owned()
    };
    assert!(words(&read).contains("can only read"));
    assert!(!words(&read).contains("propose_replace_text"));
    assert!(words(&propose).contains("propose_replace_text"));
    assert!(unknown["error"].is_object());
    assert!(bad_address["error"].is_object());
}
