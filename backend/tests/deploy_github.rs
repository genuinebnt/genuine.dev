//! The deploy token the owner saves in Settings → Deploy, and what pressing Deploy sends to GitHub.
//!
//! Uses `TEST_DATABASE_SERVER_URL` when set, otherwise starts a `pgvector` container like `repo_integration.rs`.

use std::sync::{Arc, Mutex};

use axum::http::{HeaderMap, StatusCode, Uri};
use genuine_dev::infra::deploy_dispatch::{self, DispatchError, GithubDeployTrigger};

mod support;

use support::fresh_database;

const TOKEN: &str = "github_pat_0123456789abcdefghij";

#[derive(Default)]
struct Received {
    path: String,
    authorization: String,
    body: String,
}

/// A stand-in for api.github.com that answers every request with `status` and remembers the last one.
async fn fake_github(status: StatusCode) -> (String, Arc<Mutex<Received>>) {
    let received = Arc::new(Mutex::new(Received::default()));
    let seen = received.clone();
    let app = axum::Router::new().fallback(move |uri: Uri, headers: HeaderMap, body: String| {
        let seen = seen.clone();
        async move {
            *seen.lock().unwrap() = Received {
                path: uri.path().to_owned(),
                authorization: headers["authorization"].to_str().unwrap().to_owned(),
                body,
            };
            status
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    (format!("http://{address}"), received)
}

#[tokio::test(flavor = "multi_thread")]
async fn a_saved_token_is_sealed_shown_by_its_last_four_characters_and_removable() {
    let pool = fresh_database().await;
    assert_eq!(deploy_dispatch::token_hint(&pool).await.unwrap(), None);

    deploy_dispatch::save_token(&pool, &format!("  {TOKEN}\n"))
        .await
        .unwrap();

    assert_eq!(
        deploy_dispatch::token_hint(&pool).await.unwrap().as_deref(),
        Some("ghij")
    );
    let stored: String = sqlx::query_scalar("select value::text from site_settings where key = $1")
        .bind(deploy_dispatch::SETTINGS_KEY)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(!stored.contains(TOKEN), "the token is stored in the clear");

    deploy_dispatch::remove_token(&pool).await.unwrap();
    assert_eq!(deploy_dispatch::token_hint(&pool).await.unwrap(), None);
    assert!(
        deploy_dispatch::saved_trigger(&pool, "o/r")
            .await
            .unwrap()
            .is_none()
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn refuses_to_save_something_that_cannot_be_a_token() {
    let pool = fresh_database().await;
    for bad in ["", "   ", "short", "two words that are long enough"] {
        assert!(
            deploy_dispatch::save_token(&pool, bad).await.is_err(),
            "{bad:?} was accepted"
        );
    }
    assert_eq!(deploy_dispatch::token_hint(&pool).await.unwrap(), None);
}

#[tokio::test(flavor = "multi_thread")]
async fn deploying_runs_the_ci_workflow_on_master_with_the_saved_token() {
    let pool = fresh_database().await;
    deploy_dispatch::save_token(&pool, TOKEN).await.unwrap();
    let (api, received) = fake_github(StatusCode::NO_CONTENT).await;

    let trigger = deploy_dispatch::saved_trigger(&pool, "owner/name")
        .await
        .unwrap()
        .expect("a trigger once a token is saved");
    trigger.at(&api).run_ci_and_deploy().await.unwrap();

    let received = received.lock().unwrap();
    assert_eq!(
        received.path,
        "/repos/owner/name/actions/workflows/ci.yml/dispatches"
    );
    assert_eq!(received.authorization, format!("Bearer {TOKEN}"));
    assert_eq!(received.body, r#"{"ref":"master"}"#);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_token_github_rejects_is_reported_with_its_status() {
    let (api, _) = fake_github(StatusCode::FORBIDDEN).await;
    let trigger = GithubDeployTrigger::new("owner/name", TOKEN).unwrap();

    let refused = trigger.at(&api).run_ci_and_deploy().await;

    assert!(matches!(refused, Err(DispatchError::Refused(403))));
}
