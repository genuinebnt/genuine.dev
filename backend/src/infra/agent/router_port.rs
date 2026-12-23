//! The assistant's way into the app's own routes: the request goes through the same router the browser uses, with the
//! rights of the audience that asked and no more (docs/AGENT-PLAN.md §60 decision 2, §66 rule 18).
//!
//! The owner's runs carry the owner's token, so an admin route answers (or refuses) exactly as it does for the admin
//! pages. A guest's runs carry nothing, so they reach what a visitor reaches. A port serves one audience and refuses a
//! request made for another, so a guest tool can never be sent down the owner's port by a mistake in wiring.

use std::sync::{Arc, OnceLock};

use agent_domain::{Dispatch, Request, Response, Target, Verb};
use agent_ports::BoxFuture;
use axum::Router;
use axum::body::Body;
use axum::http::{Method, header};
use serde_json::Value;

use super::admin_pack::{AdminDispatch, WriteVerb};

/// Set on a request the assistant sends for the owner, so the audit log can say who made the change.
pub const ASSISTANT_RUN_HEADER: &str = "x-assistant-run";

/// The most of one response the assistant reads before cutting it down.
const MAX_BODY: usize = 1024 * 1024;

/// The app's router, which exists only once the server has built it, after the contracts were first read. Every port made
/// before then asks this when it sends.
#[derive(Clone, Default)]
pub struct LateRouter(Arc<OnceLock<Router>>);

impl LateRouter {
    /// Hands over the router. The first one stays; a second call is a wiring mistake and says so.
    pub fn attach(&self, router: Router) -> Result<(), &'static str> {
        self.0
            .set(router)
            .map_err(|_| "the agent routes were attached twice")
    }

    fn get(&self) -> Result<Router, String> {
        self.0
            .get()
            .cloned()
            .ok_or_else(|| "the app is still starting".to_owned())
    }
}

/// Sends requests through the router for one audience.
pub struct RouterPort {
    router: LateRouter,
    audience: &'static str,
    /// The bearer token of the owner whose run this is; `None` for a visitor.
    token: Option<String>,
}

impl RouterPort {
    /// The port of one owner's run.
    pub fn owner(router: LateRouter, token: String) -> Self {
        Self {
            router,
            audience: "admin",
            token: Some(token),
        }
    }

    /// The port every visitor's run shares: no credentials at all.
    pub fn visitor(router: LateRouter) -> Self {
        Self {
            router,
            audience: "guest",
            token: None,
        }
    }

    async fn call(
        &self,
        method: Method,
        uri: &str,
        body: Option<&Value>,
        assistant_run: Option<&str>,
    ) -> Result<(u16, Value), String> {
        use tower::ServiceExt;
        let router = self.router.get()?;
        let mut request = axum::http::Request::builder().method(method).uri(uri);
        if let Some(token) = &self.token {
            request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        if let Some(run) = assistant_run {
            request = request.header(ASSISTANT_RUN_HEADER, run);
        }
        let request = match body {
            Some(json) => request
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json.to_string())),
            None => request.body(Body::empty()),
        }
        .map_err(|error| error.to_string())?;
        // The router's error type is `Infallible`: a failing handler is a response, not an error.
        let Ok(response) = router.oneshot(request).await;
        let status = response.status().as_u16();
        let bytes = axum::body::to_bytes(response.into_body(), MAX_BODY)
            .await
            .map_err(|_| "the response was too large to read".to_owned())?;
        let body = serde_json::from_slice(&bytes)
            .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()));
        Ok((status, body))
    }
}

impl AdminDispatch for RouterPort {
    fn get(&self, uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            if self.token.is_none() {
                return Err("the admin pages are not available to this audience".to_owned());
            }
            self.call(Method::GET, &uri, None, None).await
        })
    }

    fn write(
        &self,
        verb: WriteVerb,
        uri: String,
        body: Option<Value>,
        run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            if self.token.is_none() {
                return Err("the admin pages are not available to this audience".to_owned());
            }
            let method = match verb {
                WriteVerb::Post => Method::POST,
                WriteVerb::Put => Method::PUT,
                WriteVerb::Delete => Method::DELETE,
            };
            self.call(method, &uri, body.as_ref(), Some(&run)).await
        })
    }
}

impl Dispatch for RouterPort {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async move {
            if request.audience != self.audience {
                return Err(format!(
                    "this port serves the {} audience, not {}",
                    self.audience, request.audience
                ));
            }
            if request.target != Target::Host {
                return Err("only the app's own routes are reached through this port".to_owned());
            }
            let mut uri = format!("/api{}", request.path);
            if !request.query.is_empty() {
                let mut query = url::form_urlencoded::Serializer::new(String::new());
                for (key, value) in &request.query {
                    query.append_pair(key, value);
                }
                uri.push('?');
                uri.push_str(&query.finish());
            }
            let (method, body) = match request.verb {
                Verb::Read => (Method::GET, None),
                Verb::Write => (
                    Method::POST,
                    Some(
                        request
                            .body
                            .unwrap_or_else(|| Value::Object(Default::default())),
                    ),
                ),
            };
            let (status, body) = self.call(method, &uri, body.as_ref(), None).await?;
            Ok(Response { status, body })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::{HeaderMap, StatusCode};
    use axum::routing::{get, post};
    use serde_json::json;

    async fn whoami(headers: HeaderMap) -> (StatusCode, axum::Json<Value>) {
        match headers
            .get(header::AUTHORIZATION)
            .and_then(|h| h.to_str().ok())
        {
            Some("Bearer owner") => (StatusCode::OK, axum::Json(json!({ "who": "owner" }))),
            _ => (
                StatusCode::UNAUTHORIZED,
                axum::Json(json!({ "error": "sign in" })),
            ),
        }
    }

    async fn echo(axum::Json(body): axum::Json<Value>) -> axum::Json<Value> {
        axum::Json(body)
    }

    fn app() -> Router {
        Router::new()
            .route(
                "/api/open",
                get(|| async { axum::Json(json!({ "open": true })) }),
            )
            .route("/api/admin/me", get(whoami))
            .route("/api/proposals", post(echo))
    }

    fn read(audience: &str, path: &str) -> Request {
        Request {
            audience: audience.to_owned(),
            target: Target::Host,
            verb: Verb::Read,
            path: path.to_owned(),
            query: Vec::new(),
            body: None,
            once: None,
        }
    }

    fn attached() -> LateRouter {
        let late = LateRouter::default();
        late.attach(app()).expect("attached");
        late
    }

    #[tokio::test]
    async fn the_owner_port_carries_the_token_and_the_visitor_port_carries_nothing() {
        let late = attached();
        let owner = RouterPort::owner(late.clone(), "owner".to_owned());
        let visitor = RouterPort::visitor(late);
        let seen = owner.send(read("admin", "/admin/me")).await.expect("sent");
        assert_eq!(
            (seen.status, seen.body["who"].as_str()),
            (200, Some("owner"))
        );
        let refused = visitor
            .send(read("guest", "/admin/me"))
            .await
            .expect("sent");
        assert_eq!(refused.status, 401);
        let open = visitor.send(read("guest", "/open")).await.expect("sent");
        assert_eq!(open.body, json!({ "open": true }));
    }

    #[tokio::test]
    async fn a_port_refuses_a_request_made_for_the_other_audience() {
        let late = attached();
        let owner = RouterPort::owner(late.clone(), "owner".to_owned());
        let visitor = RouterPort::visitor(late);
        assert!(owner.send(read("guest", "/open")).await.is_err());
        assert!(visitor.send(read("admin", "/admin/me")).await.is_err());
        assert!(
            AdminDispatch::get(&visitor, "/api/admin/me".to_owned())
                .await
                .is_err()
        );
    }

    #[tokio::test]
    async fn a_write_posts_its_body_and_a_query_is_encoded() {
        let owner = RouterPort::owner(attached(), "owner".to_owned());
        let mut write = read("admin", "/proposals");
        write.verb = Verb::Write;
        write.body = Some(json!({ "text": "tidy" }));
        assert_eq!(
            owner.send(write).await.expect("sent").body,
            json!({ "text": "tidy" })
        );
        let mut query = read("admin", "/open");
        query.query = vec![("q".to_owned(), "a b&c=d".to_owned())];
        assert_eq!(owner.send(query).await.expect("sent").status, 200);
    }

    #[tokio::test]
    async fn only_the_apps_own_routes_are_reached_and_only_once_it_is_up() {
        let owner = RouterPort::owner(LateRouter::default(), "owner".to_owned());
        let starting = owner
            .send(read("admin", "/open"))
            .await
            .expect_err("not up yet");
        assert!(starting.contains("starting"));
        let owner = RouterPort::owner(attached(), "owner".to_owned());
        let mut outside = read("admin", "/open");
        outside.target = Target::Connector {
            domain: "notes".to_owned(),
            connector: "papers".to_owned(),
        };
        assert!(owner.send(outside).await.is_err());
    }
}
