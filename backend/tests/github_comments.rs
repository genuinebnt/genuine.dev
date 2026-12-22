//! A reader signs in and comments, through the real routes and database, with a stand-in for
//! GitHub. The stand-in keeps what was written and remembers which token wrote it.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::sync::{Arc, Mutex};

use aws_lc_rs::encoding::AsDer;
use aws_lc_rs::rsa::{KeyPair, KeySize};
use axum::Router;
use axum::body::{Body, to_bytes};
use axum::extract::State;
use axum::http::{HeaderMap, Request, StatusCode, header};
use axum::routing::{get, post};
use base64::Engine;
use genuine_dev::api::AppState;
use genuine_dev::api::discussions::Comments;
use genuine_dev::app::ports::SiteSettingsRepository;
use genuine_dev::infra::github_app::{AppUpdate, Github, load_app, save_app};
use serde_json::{Value, json};
use support::fresh_database;
use tower::ServiceExt;
use uuid::Uuid;

#[derive(Default)]
struct FakeGithub {
    threads_opened: u32,
    /// `(token, body)` of every comment written.
    written: Vec<(String, String)>,
    /// Ids of the comments that were edited, deleted or reacted to.
    changed: Vec<String>,
}

type Fake = Arc<Mutex<FakeGithub>>;

fn bearer(headers: &HeaderMap) -> String {
    headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .unwrap_or_default()
        .to_owned()
}

async fn graphql(
    State(fake): State<Fake>,
    headers: HeaderMap,
    axum::Json(request): axum::Json<Value>,
) -> axum::Json<Value> {
    let query = request["query"].as_str().unwrap_or_default();
    let token = bearer(&headers);
    let mut fake = fake.lock().unwrap();
    let data = if query.contains("discussionCategories") {
        json!({ "repository": { "id": "R_1", "hasDiscussionsEnabled": true,
            "discussionCategories": { "nodes": [{ "id": "C_1", "name": "Comments" }] } } })
    } else if query.contains("createDiscussion") {
        assert_eq!(token, "site-token", "only the App opens threads");
        fake.threads_opened += 1;
        json!({ "createDiscussion": { "discussion": { "id": "D_1", "url": "https://github.test/d/1" } } })
    } else if query.contains("addDiscussionComment") {
        let body = request["variables"]["body"].as_str().unwrap().to_owned();
        fake.written.push((token, body));
        json!({ "addDiscussionComment": { "comment": { "id": "DC_1" } } })
    } else if query.contains("nameWithOwner") {
        let repository = if request["variables"]["id"] == "DC_elsewhere" {
            "stranger/comments"
        } else {
            "owner/comments"
        };
        json!({ "node": { "discussion": { "repository": { "nameWithOwner": repository } } } })
    } else if query.contains("updateDiscussionComment")
        || query.contains("deleteDiscussionComment")
        || query.contains("addReaction")
    {
        fake.changed
            .push(request["variables"]["id"].as_str().unwrap().to_owned());
        json!({})
    } else {
        let nodes: Vec<Value> = fake
            .written
            .iter()
            .map(|(_, body)| {
                json!({ "id": "DC_1", "body": body, "createdAt": "2026-12-22T10:00:00Z",
                    "url": "https://github.test/d/1#c1", "isMinimized": false, "deletedAt": null,
                    "viewerCanUpdate": true, "viewerCanDelete": true, "upvoteCount": 0,
                    "author": { "login": "ana", "url": "https://github.test/ana" },
                    "reactionGroups": [], "replies": { "nodes": [] } })
            })
            .collect();
        json!({ "node": { "id": "D_1", "url": "https://github.test/d/1", "locked": false,
            "comments": { "totalCount": nodes.len(), "nodes": nodes } } })
    };
    axum::Json(json!({ "data": data }))
}

async fn start_fake_github(fake: Fake) -> String {
    let app = Router::new()
        .route(
            "/repos/owner/comments/installation",
            get(|| async { axum::Json(json!({ "id": 7 })) }),
        )
        .route(
            "/app/installations/7/access_tokens",
            post(|| async { axum::Json(json!({ "token": "site-token" })) }),
        )
        .route(
            "/login/oauth/access_token",
            post(|| async {
                axum::Json(json!({ "access_token": "reader-token", "expires_in": 28800, "refresh_token": "r1" }))
            }),
        )
        .route(
            "/user",
            get(|| async {
                axum::Json(json!({ "login": "ana", "html_url": "https://github.test/ana" }))
            }),
        )
        .route("/graphql", post(graphql))
        .with_state(fake);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    url
}

/// A private key made for this run; the stand-in does not check signatures.
fn private_key() -> String {
    let der = KeyPair::generate(KeySize::Rsa2048)
        .unwrap()
        .as_der()
        .unwrap();
    let body = base64::engine::general_purpose::STANDARD.encode(der.as_ref());
    let lines: Vec<&str> = body
        .as_bytes()
        .chunks(64)
        .map(|chunk| std::str::from_utf8(chunk).unwrap())
        .collect();
    format!(
        "-----BEGIN PRIVATE KEY-----\n{}\n-----END PRIVATE KEY-----\n",
        lines.join("\n")
    )
}

struct Site {
    state: AppState,
    fake: Fake,
}

impl Site {
    async fn new() -> Self {
        let pool = fresh_database().await;
        sqlx::query(
            "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
             values ($1, 'queues', 'post', 'Queues', 'body', '<p>body</p>', 'published', now())",
        )
        .bind(Uuid::now_v7())
        .execute(&pool)
        .await
        .unwrap();
        let fake = Fake::default();
        let url = start_fake_github(fake.clone()).await;
        let mut state = AppState::new(pool);
        state.comments = Arc::new(Comments::new(Github::new(url.clone(), url).unwrap()));
        Self { state, fake }
    }

    async fn set_up_comments(&self) {
        let settings = self.state.site_settings.as_ref();
        settings
            .put(
                "site_profile",
                &json!({ "brand": "genuine", "discussions_repo": "owner/comments" }),
            )
            .await
            .unwrap();
        let app = load_app(settings)
            .await
            .unwrap()
            .apply(AppUpdate {
                client_id: "Iv1abc".to_owned(),
                client_secret: Some("shh".to_owned()),
                private_key: Some(private_key()),
            })
            .unwrap();
        save_app(settings, &app).await.unwrap();
    }

    async fn call(
        &self,
        method: &str,
        path: &str,
        cookie: Option<&str>,
        body: Option<Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(cookie) = cookie {
            request = request.header(header::COOKIE, cookie);
        }
        if body.is_some() {
            request = request.header(header::CONTENT_TYPE, "application/json");
        }
        let request = request
            .body(body.map_or_else(Body::empty, |json| Body::from(json.to_string())))
            .unwrap();
        let response = genuine_dev::api::router()
            .with_state(self.state.clone())
            .oneshot(request)
            .await
            .unwrap();
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = to_bytes(response.into_body(), 1 << 20).await.unwrap();
        (
            status,
            headers,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }

    /// Signs in as GitHub would send the reader back, and returns the reader's cookie and where
    /// they land.
    async fn sign_in(&self, return_to: &str) -> (String, String) {
        let (status, headers, _) = self
            .call(
                "GET",
                &format!("/api/discussions/sign-in?return={return_to}"),
                None,
                None,
            )
            .await;
        assert_eq!(status, StatusCode::SEE_OTHER);
        let state = location(&headers)
            .split("state=")
            .nth(1)
            .unwrap()
            .to_owned();
        let state_cookie = cookie_pair(&headers, "gh_state");
        let (status, headers, _) = self
            .call(
                "GET",
                &format!("/api/discussions/callback?code=abc&state={state}"),
                Some(&state_cookie),
                None,
            )
            .await;
        assert_eq!(status, StatusCode::SEE_OTHER);
        (cookie_pair(&headers, "gh_reader"), location(&headers))
    }
}

fn location(headers: &HeaderMap) -> String {
    headers[header::LOCATION].to_str().unwrap().to_owned()
}

fn set_cookie_line(headers: &HeaderMap, name: &str) -> String {
    headers
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|value| value.to_str().unwrap())
        .find(|line| line.starts_with(&format!("{name}=")))
        .unwrap_or_else(|| panic!("no {name} cookie"))
        .to_owned()
}

fn cookie_pair(headers: &HeaderMap, name: &str) -> String {
    set_cookie_line(headers, name)
        .split(';')
        .next()
        .unwrap()
        .to_owned()
}

const VIEW: &str = "/api/discussions/posts/queues";
const WRITE: &str = "/api/discussions/posts/queues/comments";

#[tokio::test]
async fn until_the_app_is_set_up_the_page_is_told_there_are_no_comments() {
    let site = Site::new().await;

    let (status, _, view) = site.call("GET", VIEW, None, None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(view["enabled"], false);
}

#[tokio::test]
async fn a_reader_signs_in_comments_and_everyone_reads_it_as_safe_html() {
    let site = Site::new().await;
    site.set_up_comments().await;
    let (_, _, before) = site.call("GET", VIEW, None, None).await;
    assert_eq!(before["enabled"], true);
    assert_eq!(before["thread"], Value::Null);
    let words = json!({ "body": "Nice <script>alert(1)</script> **post**" });

    let (status, _, _) = site.call("POST", WRITE, None, Some(words.clone())).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (reader, landed) = site.sign_in("/writing/queues").await;
    assert!(landed.ends_with("/writing/queues#comments"), "{landed}");
    let (status, _, _) = site.call("POST", WRITE, Some(&reader), Some(words)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    {
        let fake = site.fake.lock().unwrap();
        assert_eq!(fake.threads_opened, 1);
        assert_eq!(fake.written[0].0, "reader-token", "written as the reader");
    }
    let counted: i64 = sqlx::query_scalar("select count(*) from comment_tally")
        .fetch_one(&site.state.pool)
        .await
        .unwrap();
    assert_eq!(counted, 1, "analytics counts the comment once");
    let (_, _, view) = site.call("GET", VIEW, None, None).await;
    let comment = &view["thread"]["comments"][0];
    let html = comment["html"].as_str().unwrap();
    assert!(
        html.contains("<strong>post</strong>") && !html.contains("<script>"),
        "{html}"
    );
    assert_eq!(comment["can_edit"], false);
    assert_eq!(comment.get("markdown"), None);
    let (_, _, own) = site.call("GET", VIEW, Some(&reader), None).await;
    assert_eq!(own["viewer"]["login"], "ana");
    assert_eq!(own["thread"]["comments"][0]["can_edit"], true);
}

#[tokio::test]
async fn the_sign_in_cookie_is_hidden_from_scripts_and_sent_only_to_comment_routes() {
    let site = Site::new().await;
    site.set_up_comments().await;
    let (reader, _) = site.sign_in("/writing/queues").await;
    let (_, headers, _) = site
        .call("POST", "/api/discussions/sign-out", Some(&reader), None)
        .await;

    let cleared = set_cookie_line(&headers, "gh_reader");

    assert!(cleared.contains("Max-Age=0") && cleared.contains("HttpOnly"));
    assert!(cleared.contains("Path=/api/discussions") && cleared.contains("SameSite=Lax"));
    assert!(!reader.contains("reader-token"), "the token must be sealed");
}

#[tokio::test]
async fn signing_in_cannot_be_used_to_leave_the_site_or_be_finished_by_a_stranger() {
    let site = Site::new().await;
    site.set_up_comments().await;

    let (_, landed) = site.sign_in("//evil.example/x").await;
    assert!(!landed.contains("evil.example"), "{landed}");

    let (status, _, _) = site
        .call(
            "GET",
            "/api/discussions/callback?code=abc&state=forged",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_signed_in_reader_cannot_reach_a_comment_in_another_repository() {
    let site = Site::new().await;
    site.set_up_comments().await;
    let (cookie, _) = site.sign_in("/writing/queues").await;
    let writes = |id: &str| {
        [
            (
                "PATCH",
                format!("/api/discussions/comments/{id}"),
                Some(json!({ "body": "changed" })),
            ),
            ("DELETE", format!("/api/discussions/comments/{id}"), None),
            (
                "PUT",
                "/api/discussions/reactions".to_owned(),
                Some(json!({ "comment_id": id, "kind": "HEART", "on": true })),
            ),
        ]
    };

    for (method, path, body) in writes("DC_elsewhere") {
        let (status, _, _) = site.call(method, &path, Some(&cookie), body).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{method} {path}");
    }
    assert!(site.fake.lock().unwrap().changed.is_empty());

    for (method, path, body) in writes("DC_1") {
        let (status, _, _) = site.call(method, &path, Some(&cookie), body).await;
        assert_eq!(status, StatusCode::NO_CONTENT, "{method} {path}");
    }
    assert_eq!(site.fake.lock().unwrap().changed, ["DC_1", "DC_1", "DC_1"]);
}
