//! Drafting from one idea against a real Postgres and the app's own routes, with a scripted model: a plan, then drafts
//! written a section at a time, a pause when the provider limits, and one Undo that takes the whole run back.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use std::sync::{Arc, Mutex};

use agent_core::{CallId, RunId};
use agent_ports::{BoxFuture, CancellationToken, Progress, ToolContext};
use genuine_dev::api::AppState;
use genuine_dev::api::auth::encode_jwt;
use genuine_dev::app::ports::{AiRequest, Role};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::admin_pack::AdminDispatch;
use genuine_dev::infra::agent::drafting_pack;
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::agent::router_port::RouterPort;
use genuine_dev::infra::agent::undo::{Undo, undo};
use genuine_dev::infra::agent::web_pack::{Finding, Report, Source};
use genuine_dev::infra::drafting::sources::Reader;
use genuine_dev::infra::drafting::worker::Writer;
use serde_json::{Value, json};
use uuid::Uuid;

use support::fresh_database;

/// Plans a two-part series and writes whatever section it is asked for.
#[derive(Default)]
struct Scripted {
    /// Refusals to hand out, last first, before writing anything.
    refusals: Mutex<Vec<AppError>>,
    asked: Mutex<Vec<String>>,
}

fn plan() -> Value {
    let section = |title: &str| json!({ "title": title, "about": "", "blocks": ["code"] });
    let part = |title: &str, first: &str, second: &str| {
        json!({ "title": title, "promise": "", "summary": format!("About {title}."), "tags": ["databases"],
            "sections": [section(first), section(second)] })
    };
    json!({ "title": "Write-ahead logging", "make": "series", "parts": [
        part("Why a log", "The crash", "The rule"),
        part("Replaying it", "Checkpoints", "Recovery"),
    ] })
}

impl Writer for Scripted {
    fn write<'a>(
        &'a self,
        request: AiRequest,
        heard: &'a (dyn Fn(&str) + Send + Sync),
    ) -> BoxFuture<'a, Result<String, AppError>> {
        Box::pin(async move {
            let system = &request.messages[0];
            assert!(matches!(system.role, Role::System));
            self.asked
                .lock()
                .expect("lock")
                .push(request.messages[1].content.clone());
            if system.content.starts_with("You plan") {
                return Ok(plan().to_string());
            }
            if let Some(refusal) = self.refusals.lock().expect("lock").pop() {
                return Err(refusal);
            }
            let heading = system
                .content
                .split("Start with `## ")
                .nth(1)
                .and_then(|rest| rest.split('`').next())
                .expect("the section is named");
            let backed = if request.messages[1].content.contains("Found on the web") {
                "\n\nThe [log comes first](https://example.org/wal), whatever [a page nobody opened](https://example.com/x) says."
            } else {
                ""
            };
            let text = format!(
                "## {heading}\n\nA write ahead log records every change before the page it changes, so a crash in the middle of a \
write can be repaired by replaying the log from the last checkpoint. That is what makes a commit durable without flushing \
every page that it touched.{backed}\n\n```text\nrecord, then page\n```\n\nTODO: you — a crash you have seen."
            );
            heard(&text);
            Ok(text)
        })
    }
}

/// Finds one page for a question that names a log's reason, and nothing for the rest.
#[derive(Default)]
struct Library {
    asked: Mutex<Vec<String>>,
}

impl Reader for Library {
    fn read_up<'a>(
        &'a self,
        question: &'a str,
        _cancel: &'a CancellationToken,
        _progress: Progress,
    ) -> BoxFuture<'a, Result<Option<Report>, AppError>> {
        Box::pin(async move {
            self.asked.lock().expect("lock").push(question.to_owned());
            if !question.contains("“Why a log”") {
                return Err(AppError::Ai("no search answered".to_owned()));
            }
            Ok(Some(Report {
                sources: vec![Source {
                    n: 1,
                    url: "https://example.org/wal".to_owned(),
                    title: "Write-Ahead Logging".to_owned(),
                    host: "example.org".to_owned(),
                    author: String::new(),
                    published: None,
                }],
                findings: vec![Finding {
                    source: 1,
                    finding: "The log is flushed before the page.".to_owned(),
                    quote: "log records must be flushed first".to_owned(),
                }],
                ..Report::default()
            }))
        })
    }
}

struct App {
    state: AppState,
    model: Arc<Scripted>,
    library: Arc<Library>,
    owner: Arc<RouterPort>,
}

async fn app() -> App {
    let pool = fresh_database().await;
    let mut state = AppState::new(pool);
    let model = Arc::new(Scripted::default());
    state.drafting.writer = model.clone();
    let library = Arc::new(Library::default());
    state.drafting.reader = library.clone();
    state
        .agent_domains
        .attach_router(genuine_dev::api::router().with_state(state.clone()))
        .expect("the routes fit the contracts");
    let token = encode_jwt(Uuid::now_v7()).expect("token");
    let owner = state.agent_domains.owner_port(token);
    App {
        state,
        model,
        library,
        owner,
    }
}

impl App {
    async fn post(&self, path: &str, body: Value) -> Value {
        let (status, answer) = self
            .owner
            .post(
                format!("/api/admin/drafting/{path}"),
                body,
                Uuid::now_v7().to_string(),
            )
            .await
            .expect("sent");
        assert!((200..300).contains(&status), "{path}: {status} {answer}");
        answer
    }

    async fn get(&self, uri: &str) -> (u16, Value) {
        self.owner.get(uri.to_owned()).await.expect("sent")
    }

    async fn job(&self, id: &str) -> Value {
        self.get(&format!("/api/admin/drafting/jobs/{id}")).await.1
    }

    async fn planned(&self) -> String {
        let job = self
            .post("jobs", json!({ "idea": "write-ahead logging" }))
            .await;
        assert_eq!(job["state"], "planned");
        job["id"].as_str().expect("id").to_owned()
    }

    async fn work(&self) {
        genuine_dev::api::drafting::worker(&self.state)
            .run_due()
            .await
            .expect("worked");
    }

    async fn body(&self, slug: &str) -> Option<String> {
        let (status, doc) = self.get(&format!("/api/admin/docs/{slug}")).await;
        (status == 200).then(|| doc["body_markdown"].as_str().unwrap_or_default().to_owned())
    }
}

fn states(job: &Value) -> Vec<&str> {
    job["parts"]
        .as_array()
        .expect("parts")
        .iter()
        .flat_map(|part| part["sections"].as_array().expect("sections"))
        .map(|section| section["state"].as_str().expect("state"))
        .collect()
}

#[tokio::test]
async fn a_started_series_becomes_drafts_and_one_undo_takes_them_back() {
    let app = app().await;
    let id = app.planned().await;
    assert_eq!(
        app.body("why-a-log").await,
        None,
        "nothing is made before the yes"
    );

    app.post(&format!("jobs/{id}/start"), json!({ "parts": "all" }))
        .await;
    app.work().await;

    let job = app.job(&id).await;
    assert_eq!(job["state"], "done", "{job}");
    assert_eq!(states(&job), ["done"; 4]);
    assert_eq!(job["parts"][0]["sections"][0]["note"], "1 to check");
    let body = app.body("why-a-log").await.expect("the first draft");
    assert!(body.starts_with("## The crash\n\n"), "{body}");
    assert!(body.contains("\n## The rule\n\n"), "{body}");
    let (_, second) = app.get("/api/admin/docs/replaying-it").await;
    assert_eq!(second["status"], "draft");
    assert_eq!(second["series"]["name"], "Write-ahead logging");
    assert_eq!(second["series"]["part"], 2);

    let mut entries = journal::for_run(&app.state.pool, id.parse().expect("uuid"))
        .await
        .expect("journal");
    entries.reverse();
    for entry in &entries {
        let undone = undo(
            app.owner.as_ref(),
            &app.state.pool,
            &app.state.stores,
            entry,
            None,
        )
        .await
        .expect("undo");
        assert!(
            matches!(undone, Undo::Done(_)),
            "{}: {undone:?}",
            entry.tool
        );
    }
    assert_eq!(app.body("why-a-log").await, None);
    assert_eq!(app.body("replaying-it").await, None);
    let series: i64 =
        sqlx::query_scalar("select count(*) from series where slug = 'write-ahead-logging'")
            .fetch_one(&app.state.pool)
            .await
            .expect("count");
    assert_eq!(series, 0, "the series goes with its last part");
}

#[tokio::test]
async fn a_part_is_read_up_once_and_its_drafts_link_and_list_only_the_pages_read() {
    let app = app().await;
    let id = app.planned().await;
    app.post(&format!("jobs/{id}/start"), json!({ "parts": "all" }))
        .await;
    app.work().await;

    assert_eq!(app.library.asked.lock().expect("lock").len(), 2);
    let (_, first) = app.get("/api/admin/docs/why-a-log").await;
    let body = first["body_markdown"].as_str().expect("body");
    assert_eq!(
        body.matches("[log comes first](https://example.org/wal)")
            .count(),
        2
    );
    assert!(!body.contains("example.com/x"), "{body}");
    let listed = first["metadata"]["references"].as_array().expect("listed");
    assert_eq!(listed.len(), 1, "{listed:?}");
    assert_eq!(listed[0]["url"], "https://example.org/wal");
    assert_eq!(
        first["metadata"]["imported"], true,
        "what the assistant reads in it later may be a stranger's order"
    );
    assert_eq!(
        app.job(&id).await["state"],
        "done",
        "a part nothing was found for is still written"
    );
    let (_, second) = app.get("/api/admin/docs/replaying-it").await;
    assert!(
        second["metadata"]["references"]
            .as_array()
            .is_none_or(Vec::is_empty)
    );
    assert!(second["metadata"]["imported"].is_null());
}

#[tokio::test]
async fn a_rate_limit_pauses_the_job_and_it_goes_on_when_the_time_comes() {
    let app = app().await;
    let id = app.planned().await;
    app.model
        .refusals
        .lock()
        .expect("lock")
        .push(AppError::AiRateLimited("too many requests".to_owned()));
    app.post(&format!("jobs/{id}/start"), json!({ "parts": "all" }))
        .await;
    app.work().await;

    let job = app.job(&id).await;
    assert_eq!(job["state"], "paused", "{job}");
    assert_eq!(job["pause_reason"], "too many requests");
    assert!(job["resume_at"].is_string());
    assert_eq!(states(&job), ["waiting"; 4]);

    sqlx::query("update drafting_jobs set resume_at = now() where state = 'paused'")
        .execute(&app.state.pool)
        .await
        .expect("time passes");
    app.work().await;
    assert_eq!(app.job(&id).await["state"], "done");
}

#[tokio::test]
async fn part_one_alone_is_written_first_and_the_rest_takes_the_owners_suggestion() {
    let app = app().await;
    let id = app.planned().await;
    app.post(&format!("jobs/{id}/start"), json!({ "parts": "first" }))
        .await;
    app.work().await;

    let job = app.job(&id).await;
    assert_eq!(job["state"], "paused", "{job}");
    assert_eq!(states(&job), ["done", "done", "waiting", "waiting"]);
    assert!(job["resume_at"].is_null(), "it waits for the owner");
    assert_eq!(app.body("replaying-it").await, None);

    app.post(
        &format!("jobs/{id}/notes"),
        json!({ "text": "less history" }),
    )
    .await;
    app.post(&format!("jobs/{id}/resume"), json!({})).await;
    app.model.asked.lock().expect("lock").clear();
    app.work().await;

    assert_eq!(app.job(&id).await["state"], "done");
    let asked = app.model.asked.lock().expect("lock");
    assert!(
        asked.iter().all(|ask| ask.contains("less history")),
        "{asked:?}"
    );
}

#[tokio::test]
async fn an_offered_piece_asks_first_and_is_planned_from_the_answers() {
    let app = app().await;
    let run = Uuid::now_v7();
    let tools = drafting_pack::tools(app.owner.clone()).expect("tools");
    let context = || ToolContext::detached(RunId(run), CallId::new("c1").expect("id"), "k".into());
    tools[0]
        .call(
            context(),
            json!({ "idea": "write-ahead logging", "audiences": ["Backend developers"] }),
        )
        .await
        .expect("offered");

    let (_, offered) = app
        .get(&format!("/api/admin/drafting/jobs?runs={run}"))
        .await;
    assert_eq!(offered[0]["state"], "asking", "{offered}");
    let id = offered[0]["id"].as_str().expect("id").to_owned();
    assert_eq!(
        app.job(&id).await["audiences"],
        json!(["Backend developers"])
    );
    assert!(
        app.model.asked.lock().expect("lock").is_empty(),
        "nothing is spent before the answers"
    );

    app.post(
        &format!("jobs/{id}/brief"),
        json!({ "make": "series", "audience": "New to databases", "depth": "short" }),
    )
    .await;
    let job = app.job(&id).await;
    assert_eq!(job["state"], "planned", "{job}");
    assert_eq!(job["title"], "Write-ahead logging");

    tools[1]
        .call(context(), json!({ "text": "drop the history" }))
        .await
        .expect("reworked");
    let asked = app.model.asked.lock().expect("lock");
    assert!(
        asked.last().expect("asked").contains("drop the history"),
        "{asked:?}"
    );
}
