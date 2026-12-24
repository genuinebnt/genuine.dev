//! The insights tables and the analytics queries against a real Postgres (migrations 0097 and 0107).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`. The detectors are pure and tested beside their code; what
//! only a database can prove is that every query runs and that a finding survives the round trip through the store.

mod support;

use std::sync::atomic::{AtomicUsize, Ordering};

use agent_insights::{Action, Ask, Fact, Finding, Plan, Severity, State, Subject};
use genuine_dev::app::ports::{AiRequest, AiUsage, ModelAnswer, TextModel};
use genuine_dev::error::AppError;
use genuine_dev::infra::insights::owner_clock::{self, KeptClock, OwnerClock};
use genuine_dev::infra::insights::phrase::phrase_with;
use genuine_dev::infra::insights::store::PgInsightStore;
use genuine_dev::infra::insights::{
    assistant, calendar, community, contradictions, gather_analytics, graph, operations,
};
use genuine_dev::infra::system_metrics::SystemMetrics;
use time::{Duration, OffsetDateTime};

use support::fresh_database;

fn finding(detector: &str, subject: Subject, surface: &str) -> Finding {
    Finding {
        detector: detector.to_owned(),
        subject,
        severity: Severity::Note,
        facts: vec![Fact::new("views", 12, "page_views")],
        headline: "headline".to_owned(),
        body: "body".to_owned(),
        action: Some(Action {
            label: "Open".to_owned(),
            href: "/admin".to_owned(),
        }),
        ask: Some(Ask {
            label: "Explain".to_owned(),
            prompt: "Explain it".to_owned(),
        }),
        surfaces: vec![surface.to_owned()],
        value: 0.5,
        confidence: 0.9,
        valid_until: None,
    }
}

#[tokio::test]
async fn a_finding_keeps_its_ask_and_is_listed_by_surface_and_subject() {
    let pool = fresh_database().await;
    let store = PgInsightStore::new(pool);
    let now = OffsetDateTime::now_utc();
    let plan = Plan {
        insert: vec![
            finding(
                "traffic_spike",
                Subject::new("day", "2026-12-18"),
                "analytics",
            ),
            finding("stale_draft", Subject::new("post", "raft"), "editor"),
        ],
        ..Plan::default()
    };
    store.apply(&plan, now).await.expect("apply");

    let on_analytics = store.live("analytics", None, now).await.expect("live");
    assert_eq!(on_analytics.len(), 1);
    assert_eq!(on_analytics[0].ask_prompt.as_deref(), Some("Explain it"));
    assert_eq!(on_analytics[0].subject_kind, "day");

    let post = Subject::new("post", "raft");
    let for_post = store.live("editor", Some(&post), now).await.expect("live");
    assert_eq!(for_post.len(), 1);
    let other = Subject::new("post", "paxos");
    assert!(
        store
            .live("editor", Some(&other), now)
            .await
            .expect("live")
            .is_empty()
    );
}

/// A model that breaks the number rule every time, and counts how often it was asked.
#[derive(Default)]
struct Inventing(AtomicUsize);

impl TextModel for Inventing {
    async fn complete(&self, _request: AiRequest) -> Result<ModelAnswer, AppError> {
        self.0.fetch_add(1, Ordering::SeqCst);
        Ok(ModelAnswer {
            text: r#"{"headline": "It was read 999 times", "body": "Well done."}"#.to_owned(),
            usage: AiUsage::default(),
        })
    }
}

#[tokio::test]
async fn a_refused_wording_is_not_asked_for_again_with_every_hourly_look() {
    let pool = fresh_database().await;
    let store = PgInsightStore::new(pool.clone());
    let plan = Plan {
        insert: vec![finding(
            "stale_draft",
            Subject::new("post", "raft"),
            "articles",
        )],
        ..Plan::default()
    };
    let now = OffsetDateTime::now_utc();
    store.apply(&plan, now).await.expect("apply");
    let model = Inventing::default();

    for _ in 0..3 {
        phrase_with(&pool, &model).await;
    }

    assert_eq!(model.0.load(Ordering::SeqCst), 1);
    let card = store
        .live("articles", None, now)
        .await
        .expect("live")
        .remove(0);
    assert_eq!(card.wording(), ("headline", "body"));

    // Facts that change with every look ask once a day, not once an hour.
    sqlx::query("update insights set facts_hash = 'changed'")
        .execute(&pool)
        .await
        .expect("changed");
    phrase_with(&pool, &model).await;
    assert_eq!(model.0.load(Ordering::SeqCst), 1);
    sqlx::query("update insights set phrased_at = now() - interval '25 hours'")
        .execute(&pool)
        .await
        .expect("a day passes");
    phrase_with(&pool, &model).await;
    assert_eq!(model.0.load(Ordering::SeqCst), 2);
}

/// A model that passes the number rule and says nothing.
struct Slogan;

impl TextModel for Slogan {
    async fn complete(&self, _request: AiRequest) -> Result<ModelAnswer, AppError> {
        Ok(ModelAnswer {
            text: r#"{"headline": "Hopes Are Not Backups", "body": "So it goes."}"#.to_owned(),
            usage: AiUsage::default(),
        })
    }
}

#[tokio::test]
async fn a_note_about_the_sites_health_keeps_the_detectors_words() {
    let pool = fresh_database().await;
    let store = PgInsightStore::new(pool.clone());
    let mut health = finding(
        "restore_drill",
        Subject::new("site", "restore-drill"),
        "articles",
    );
    health.surfaces.push("home".to_owned());
    let plan = Plan {
        insert: vec![health],
        ..Plan::default()
    };
    let now = OffsetDateTime::now_utc();
    store.apply(&plan, now).await.expect("apply");
    assert_eq!(phrase_with(&pool, &Slogan).await, 0);

    // A wording kept from before health notes were left alone is not shown either.
    sqlx::query(
        "update insights set phrased_headline = 'Hopes', phrased_body = 'So it goes.', phrased_for_hash = facts_hash",
    )
    .execute(&pool)
    .await
    .expect("an old wording");
    let card = store.live("home", None, now).await.expect("live").remove(0);
    assert_eq!(card.wording(), ("headline", "body"));
}

#[tokio::test]
async fn every_analytics_query_runs_and_reads_what_was_recorded() {
    let pool = fresh_database().await;
    let now = OffsetDateTime::now_utc();
    let empty = gather_analytics::analytics(&pool, now, &OwnerClock::default())
        .await
        .expect("empty site");
    assert_eq!(empty.history_days, 0);

    for (path, host, days_ago) in [
        ("/writing/gone", Some("lobste.rs"), 40),
        ("/writing/gone", Some("lobste.rs"), 1),
        ("/writing/gone", Some("lobste.rs"), 1),
        ("/writing/gone", None, 2),
        ("/writing/covered", None, 2),
    ] {
        sqlx::query(
            "insert into page_views (path, referrer_host, occurred_at) values ($1, $2, $3)",
        )
        .bind(path)
        .bind(host)
        .bind(now - Duration::days(days_ago))
        .execute(&pool)
        .await
        .expect("view");
    }
    sqlx::query(
        "insert into redirects (from_path, to_path, kind) values ('/writing/covered', '/writing/x', 'manual')",
    )
    .execute(&pool)
    .await
    .expect("redirect");
    sqlx::query(
        "insert into search_suggestions (query_key, query, asked) values ('crdt', 'crdt', 4)",
    )
    .execute(&pool)
    .await
    .expect("search");

    let facts = gather_analytics::analytics(&pool, now, &OwnerClock::default())
        .await
        .expect("facts");
    assert_eq!(facts.history_days, 40);
    assert_eq!(
        facts
            .reading_hours
            .iter()
            .map(|hour| hour.views)
            .sum::<i64>(),
        5
    );
    assert_eq!(
        facts.daily_views.iter().map(|day| day.views).sum::<i64>(),
        5
    );
    assert_eq!(facts.empty_searches.len(), 1);
    assert_eq!(facts.empty_searches[0].asked, 4);
    // A path no document lives at and a redirect does not cover; the covered one is not listed.
    assert_eq!(facts.missing_pages.len(), 1);
    assert_eq!(facts.missing_pages[0].path, "/writing/gone");
    assert_eq!(facts.missing_pages[0].views, 3);
    assert_eq!(
        facts.missing_pages[0].from_host.as_deref(),
        Some("lobste.rs")
    );
    // lobste.rs first appeared 40 days ago, so it is not new this week.
    assert!(facts.new_sources.is_empty());
}

#[tokio::test]
async fn every_other_gather_runs_against_the_real_schema() {
    let pool = fresh_database().await;
    let now = OffsetDateTime::now_utc();
    sqlx::query(
        "insert into deploys (id, sha, started_at, finished_at, ok, rolled_back) \
         values (gen_random_uuid(), 'abc1234', $1, $1, false, true)",
    )
    .bind(now - Duration::hours(2))
    .execute(&pool)
    .await
    .expect("deploy");

    let links = graph::gather(&pool).await.expect("graph");
    assert!(links.nodes.is_empty() && links.overlaps.is_empty());

    let metrics = SystemMetrics::spawn();
    let operations = operations::gather(&pool, &metrics, now)
        .await
        .expect("operations");
    let deploy = operations.last_deploy.expect("the deploy just written");
    assert_eq!(deploy.sha, "abc1234");
    assert!(!deploy.ok && deploy.rolled_back);
    assert!(
        operations.pending_migrations.is_empty(),
        "a migrated database has nothing pending"
    );

    let community = community::gather(&pool, now).await.expect("community");
    assert_eq!(community.confirmed_total, 0);
    let assistant = assistant::gather(&pool, now).await.expect("assistant");
    assert_eq!(assistant.memories_waiting, 0);
    calendar::gather(&pool, now).await.expect("calendar");
    let claims = contradictions::gather(&pool).await.expect("claims");
    assert!(claims.claims.is_empty());
}

#[tokio::test]
async fn a_newly_reported_zone_marks_the_stored_findings_as_outdated() {
    let pool = fresh_database().await;
    let clock = owner_clock::load(&pool).await.expect("clock");
    owner_clock::record_written(&pool, &clock)
        .await
        .expect("written");
    let mut kept = KeptClock::read(&pool).await.expect("kept");
    kept.hear_browser(&pool, "not a zone")
        .await
        .expect("ignored");
    assert!(!kept.is_outdated());

    kept.hear_browser(&pool, "Asia/Kolkata")
        .await
        .expect("remembered");
    assert!(kept.is_outdated());
    let read_again = KeptClock::read(&pool).await.expect("kept");
    assert!(read_again.is_outdated());
    assert_eq!(read_again.browser_zone_in_use(), Some("Asia/Kolkata"));
    let clock = owner_clock::load(&pool).await.expect("clock");
    assert_eq!(clock.zone_name(), "Asia/Kolkata");
}

#[tokio::test]
async fn calm_cards_set_aside_come_back_and_dismissed_findings_do_not() {
    let pool = fresh_database().await;
    let store = PgInsightStore::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let calm = |detector: &str| Finding {
        severity: Severity::Calm,
        ..finding(detector, Subject::new("site", detector), "articles")
    };
    let raised = [
        calm("first_post"),
        calm("longest_post"),
        calm("reading_in_all"),
        finding("orphan_post", Subject::new("site", "orphans"), "articles"),
    ];
    let plan = Plan {
        insert: raised.to_vec(),
        ..Plan::default()
    };
    store.apply(&plan, now).await.expect("apply");
    let id = |of: &Finding| agent_insights::key(&of.detector, &of.subject);

    let days = |days: i64| now + Duration::days(days);
    store
        .dismiss(&id(&raised[3]), days(30))
        .await
        .expect("finding");
    store
        .dismiss(&id(&raised[0]), days(30))
        .await
        .expect("calm card");
    store
        .set_state(&id(&raised[1]), State::Snoozed, Some(days(14)))
        .await
        .expect("snoozed");

    let back = store
        .calm_set_aside("articles", now, 3)
        .await
        .expect("set aside");
    let order: Vec<&str> = back.iter().map(|row| row.detector.as_str()).collect();
    assert_eq!(order, ["longest_post", "first_post"]);

    let live = async |at| store.live("articles", None, at).await.expect("live").len();
    assert_eq!(live(now).await, 1);
    // A month on the calm ones are back, and the dismissed finding is not.
    assert_eq!(live(days(31)).await, 3);
}
