//! What browsers report about the pages they opened, against a real Postgres: what is kept, what is refused, what the figures and
//! the log of Analytics → Speed make of it, and what is forgotten. Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use genuine_dev::api::AppState;
use genuine_dev::api::auth::encode_jwt;
use genuine_dev::domain::page_speed::{Part, Parts, Step, StepKind};
use genuine_dev::infra::ai_usage::report::Range;
use genuine_dev::infra::page_speed::report::{Asked, LogAsked, Narrow, Shown, log, report};
use genuine_dev::infra::page_speed::{NewVisit, forget_old, record};
use serde_json::json;
use sqlx::PgPool;
use support::fresh_database;
use tower::ServiceExt;
use uuid::Uuid;

fn visit(path: &str, network: f32, server: f32) -> NewVisit {
    NewVisit {
        path: path.to_owned(),
        first: false,
        by_owner: false,
        phone: false,
        country: Some("IN".to_owned()),
        parts: Parts {
            network,
            server,
            ..Parts::default()
        },
        trips: 1,
        trip_ms: Some(network),
        press_ms: Some(40.0),
        frames_kept: None,
        shift: Some(0.0),
        steps: vec![Step(StepKind::Page, 0.0, network)],
    }
}

/// Moves every visit there is so far back in time.
async fn aged(pool: &PgPool, days: i32) {
    sqlx::query("update page_speed set occurred_at = occurred_at - make_interval(days => $1)")
        .bind(days)
        .execute(pool)
        .await
        .expect("age");
}

fn asked(range: Range, narrow: Narrow) -> Asked {
    Asked {
        range,
        narrow,
        zone: "Asia/Kolkata".to_owned(),
    }
}

fn whole_log(narrow: Narrow) -> LogAsked {
    LogAsked {
        asked: asked(Range::Week, narrow),
        shown: Shown::All,
        held_up_by: None,
        before: None,
    }
}

#[tokio::test]
async fn the_figures_say_how_it_felt_what_held_it_up_and_where() {
    let pool = fresh_database().await;
    for _ in 0..8 {
        record(&pool, &visit("/writing/raft", 150.0, 5.0))
            .await
            .expect("kept");
    }
    let mut far = visit("/writing/queues", 900.0, 5.0);
    far.country = Some("BR".to_owned());
    record(&pool, &far).await.expect("kept");
    let mut own = visit("/admin/health", 150.0, 600.0);
    own.by_owner = true;
    record(&pool, &own).await.expect("kept");

    let everyone = report(&pool, &asked(Range::Week, Narrow::default()))
        .await
        .expect("report");
    assert_eq!(
        (
            everyone.opened.everyone,
            everyone.opened.owner,
            everyone.opened.readers
        ),
        (10, 1, 9)
    );
    assert_eq!(
        (everyone.felt.fast, everyone.felt.fine, everyone.felt.slow),
        (8, 1, 1)
    );
    let blamed: Vec<Part> = everyone.felt.held_up.iter().map(|held| held.part).collect();
    assert_eq!(blamed, [Part::Network, Part::Server]);
    assert_eq!(everyone.rows.page[0].name, "Site health");
    assert_eq!(everyone.trips[0].country, "BR");
    assert_eq!(everyone.bars.len(), 7);
    assert_eq!(everyone.bars.last().map(|bar| bar.visits), Some(10));
    assert_eq!(everyone.tiles.network.previous, None);

    let readers = Narrow {
        by_owner: Some(false),
        ..Narrow::default()
    };
    let readers = report(&pool, &asked(Range::Week, readers))
        .await
        .expect("report");
    assert_eq!(readers.felt.fast + readers.felt.fine + readers.felt.slow, 9);
    assert_eq!(readers.opened.owner, 1, "the counts beside the filter stay");
}

#[tokio::test]
async fn the_log_narrows_pages_and_keeps_the_steps() {
    let pool = fresh_database().await;
    for number in 0..30 {
        record(
            &pool,
            &visit(&format!("/writing/part-{number}"), 150.0, 5.0),
        )
        .await
        .expect("kept");
    }
    record(&pool, &visit("/writing/slow", 150.0, 900.0))
        .await
        .expect("kept");

    let newest = log(&pool, &whole_log(Narrow::default()))
        .await
        .expect("log");
    assert_eq!((newest.lines.len(), newest.more), (25, true));
    assert_eq!(newest.lines[0].path, "/writing/slow");
    assert_eq!(newest.lines[0].held_up_by, Part::Server);
    assert_eq!(
        newest.lines[0].steps.as_deref(),
        Some(&[Step(StepKind::Page, 0.0, 150.0)][..])
    );

    let older = LogAsked {
        before: newest.lines.last().map(|line| line.id),
        ..whole_log(Narrow::default())
    };
    let older = log(&pool, &older).await.expect("log");
    assert_eq!((older.lines.len(), older.more), (6, false));

    let held_up = LogAsked {
        held_up_by: Some(Part::Server),
        ..whole_log(Narrow::default())
    };
    assert_eq!(log(&pool, &held_up).await.expect("log").lines.len(), 1);
}

#[tokio::test]
async fn steps_go_after_a_month_and_the_visit_after_three() {
    let pool = fresh_database().await;
    record(&pool, &visit("/", 150.0, 5.0)).await.expect("kept");
    aged(&pool, 31).await;
    forget_old(&pool).await.expect("forget");
    let month = LogAsked {
        asked: asked(Range::Quarter, Narrow::default()),
        ..whole_log(Narrow::default())
    };
    let kept = log(&pool, &month).await.expect("log");
    assert_eq!(kept.lines.len(), 1);
    assert!(kept.lines[0].steps.is_none());

    aged(&pool, 60).await;
    forget_old(&pool).await.expect("forget");
    let left: i64 = sqlx::query_scalar("select count(*) from page_speed")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(left, 0);
}

/// Reports one page the way a browser does.
async fn reported(state: &AppState, page: &str, server: f32, cookie: Option<String>) -> StatusCode {
    let body = json!({
        "event": "speed",
        "path": page,
        "first": true,
        "parts": {"connecting": 0.0, "network": 150.0, "server": server, "database": 2.0, "code": 20.0, "drawing": 10.0},
        "trips": 1,
        "trip_ms": 150.0,
        "press_ms": null,
        "frames_kept": null,
        "shift": 0.0,
        "steps": [["page", 0.0, 150.0]],
    });
    let mut request = Request::post("/api/analytics/collect")
        .header(header::CONTENT_TYPE, "application/json")
        .header("cf-ipcountry", "IN")
        .header("sec-fetch-site", "same-origin");
    if let Some(cookie) = cookie {
        request = request.header(header::COOKIE, cookie);
    }
    genuine_dev::api::router()
        .with_state(state.clone())
        .oneshot(
            request
                .body(Body::from(body.to_string()))
                .expect("a request"),
        )
        .await
        .expect("an answer")
        .status()
}

#[tokio::test]
async fn a_report_is_kept_without_a_secret_address_or_made_up_numbers() {
    let pool = fresh_database().await;
    let state = AppState::new(pool.clone());
    let owner = Uuid::now_v7();
    sqlx::query("insert into users (id, username, password_hash) values ($1, 'owner', 'x')")
        .bind(owner)
        .execute(&pool)
        .await
        .expect("an owner");
    let cookie = format!("owner={}", encode_jwt(owner).expect("a token"));

    // The address of a private review link is all it takes to open it.
    for (page, server) in [
        ("/writing/raft?from=mail", 5.0),
        ("/r/0a1b2c", 5.0),
        ("/writing/raft", -5.0),
        ("https://elsewhere.example/", 5.0),
    ] {
        assert_eq!(
            reported(&state, page, server, None).await,
            StatusCode::NO_CONTENT
        );
    }
    reported(&state, "/admin", 5.0, Some(cookie)).await;

    let kept = log(&pool, &whole_log(Narrow::default()))
        .await
        .expect("log");
    let kept: Vec<_> = kept
        .lines
        .iter()
        .map(|line| (line.path.as_str(), line.country.as_str()))
        .collect();
    assert_eq!(kept, [("/admin", "IN"), ("/writing/raft", "IN")]);
    let own: i64 = sqlx::query_scalar("select count(*) from page_speed where by_owner")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(own, 1);
}
