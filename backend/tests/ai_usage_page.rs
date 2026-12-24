//! The AI page of Analytics against a real Postgres (docs/redesign/AiUsage.html): what a request leaves behind, and what the
//! figures and the log make of it. Uses `TEST_DATABASE_SERVER_URL` like `media_restore.rs`.

mod support;

use genuine_dev::app::ports::{AiUsage, SiteSettingsRepository};
use genuine_dev::domain::{AiFeature, AiProviderKind};
use genuine_dev::infra::ai_outcomes;
use genuine_dev::infra::ai_usage::log::{self, Filter, Went};
use genuine_dev::infra::ai_usage::notices::{NEAR_KIND, REACHED_KIND, tell_spending};
use genuine_dev::infra::ai_usage::report::{self, Asked, Range, Useful};
use genuine_dev::infra::ai_usage::{Call, CallKind, Outcome, StartedBy, keep};
use genuine_dev::infra::notifications::NotificationHub;
use genuine_dev::infra::repo::PgSiteSettingsRepository;
use serde_json::json;
use sqlx::PgPool;
use time::macros::{date, datetime};
use uuid::Uuid;

use support::{fresh_database, stores};

const MODEL: &str = "gemini-3.5-flash-lite";

fn tokens(input: u64, output: u64) -> AiUsage {
    AiUsage {
        input_tokens: input,
        output_tokens: output,
        cost_usd: Some(0.001),
        ..AiUsage::default()
    }
}

/// Moves the newest `count` rows `minutes` back, spread a minute apart.
async fn aged(pool: &PgPool, count: i64, minutes: i32) {
    sqlx::query(
        "update ai_calls c set created_at = now() - make_interval(mins => $2 - place::int) \
         from (select id, row_number() over (order by id) as place from \
               (select id from ai_calls order by id desc limit $1) newest) n where n.id = c.id",
    )
    .bind(count)
    .bind(minutes)
    .execute(pool)
    .await
    .expect("aged");
}

fn everything(range: Range) -> Filter {
    Filter {
        range,
        zone: "UTC".to_owned(),
        ..Filter::default()
    }
}

fn asked(range: Range, who: Option<StartedBy>) -> Asked {
    Asked {
        range,
        who,
        zone: "Asia/Kolkata".to_owned(),
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_requests_of_one_answer_are_one_line_and_a_draft_saved_all_evening_is_another() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    let answer = Call::owners(&pool, AiFeature::Agent, "Answer in a conversation").in_run(run);
    answer
        .sent("gemini", MODEL)
        .ended(Outcome::Ok, &tokens(11_000, 40), &["docs.get".to_owned()])
        .await;
    answer
        .sent("gemini", MODEL)
        .refused(Outcome::RateLimited, "status 429")
        .await;
    // What the run looks up by meaning belongs to its line, whichever call sent it.
    Call::by_owner(&pool, CallKind::Embeddings, "Looked up passages")
        .in_run(run)
        .sent("gemini", "gemini-embedding-001")
        .ended(Outcome::Ok, &tokens(20, 0), &[])
        .await;
    answer
        .sent("gemini", MODEL)
        .ended(Outcome::Ok, &tokens(12_000, 700), &[])
        .await;
    aged(&pool, 4, 20).await;
    for text in ["one", "one", "two"] {
        Call::by_itself(&pool, CallKind::Embeddings, "Saved")
            .sent("gemini", "gemini-embedding-001")
            .with_text([text])
            .ended(Outcome::Ok, &tokens(2_900, 0), &[])
            .await;
    }

    let log = log::page(&pool, &everything(Range::Day))
        .await
        .expect("log");

    assert_eq!(log.lines.len(), 2);
    let [saved, answer] = &log.lines[..] else {
        panic!("two lines")
    };
    assert_eq!((saved.requests, saved.repeats), (3, true));
    assert_eq!((saved.texts, saved.texts_of), (2, 3));
    assert_eq!(answer.group, "assistant");
    assert_eq!(answer.label, "Answer in a conversation");
    assert_eq!((answer.requests, answer.failed), (4, 1));
    assert_eq!(answer.sent, 23_020);
    assert_eq!(answer.outcome, "ok");
    let steps = answer.steps.as_ref().expect("steps");
    assert_eq!(
        steps[0].asked_for.as_deref(),
        Some(&["docs.get".to_owned()][..])
    );
    assert_eq!(steps[1].outcome, "rate_limited");
}

#[tokio::test(flavor = "multi_thread")]
async fn the_log_is_narrowed_by_how_it_went_who_asked_and_what_it_is_called() {
    let pool = fresh_database().await;
    let reader = |outcome| {
        let pool = pool.clone();
        async move {
            Call::by_reader(
                &pool,
                CallKind::Feature(AiFeature::Companion),
                "Question from a reader",
            )
            .sent("gemini", MODEL)
            .ended(outcome, &tokens(3_000, 100), &[])
            .await;
        }
    };
    reader(Outcome::Ok).await;
    reader(Outcome::NoAnswer).await;
    Call::owners(&pool, AiFeature::Rewrite, "Rewrite")
        .sent("gemini", MODEL)
        .ended(Outcome::Ok, &tokens(2_000, 200), &[])
        .await;
    let count = async |change: fn(&mut Filter)| {
        let mut filter = everything(Range::Week);
        change(&mut filter);
        log::page(&pool, &filter).await.expect("log").lines.len()
    };

    assert_eq!(count(|_| {}).await, 3);
    assert_eq!(count(|filter| filter.went = Went::Badly).await, 1);
    assert_eq!(count(|filter| filter.went = Went::Slowly).await, 0);
    assert_eq!(count(|filter| filter.who = Some(StartedBy::Owner)).await, 1);
    assert_eq!(
        count(|filter| filter.groups = vec!["readers".to_owned()]).await,
        2
    );
    assert_eq!(
        count(|filter| filter.words = "readers’ q".to_owned()).await,
        2
    );
    // A percent sign in the box is looked for, not taken for "anything".
    assert_eq!(count(|filter| filter.words = "%".to_owned()).await, 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn the_figures_add_up_by_feature_and_a_refusal_shows_as_a_used_up_day() {
    let pool = fresh_database().await;
    PgSiteSettingsRepository::new(pool.clone())
        .put(
            "ai_settings",
            &json!({ "provider": "gemini", "model": MODEL, "api_key": "not-a-key" }),
        )
        .await
        .expect("settings");
    for useful in [true, false, false] {
        let call = Call::by_itself(
            &pool,
            CallKind::Feature(AiFeature::Glossary),
            "Looked for terms",
        )
        .judged();
        call.sent("gemini", MODEL)
            .ended(Outcome::Ok, &tokens(5_000, 100), &[])
            .await;
        call.was_useful(useful).await;
    }
    Call::owners(&pool, AiFeature::Continue, "Continue")
        .sent("gemini", MODEL)
        .refused(
            Outcome::DayUsedUp,
            r#"status 429: {"error":{"details":[{"violations":[
                {"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier","quotaValue":"200"}]}]}}"#,
        )
        .await;
    // A search goes to no model, so it is in none of the figures.
    genuine_dev::infra::ai_usage::take_web_search(&pool)
        .await
        .expect("a search");

    let all = report::report(&pool, &asked(Range::Week, None))
        .await
        .expect("report");

    assert_eq!((all.requests.value, all.failed.value), (4, 1));
    assert_eq!((all.tokens.sent, all.tokens.back), (15_000, 300));
    assert_eq!(all.requests.previous, None);
    assert_eq!(all.steps.len(), 1, "nothing was asked before today");
    assert_eq!(all.started["itself"], 3);
    assert_eq!(
        all.rows
            .feature
            .iter()
            .map(|row| (row.name.as_str(), row.requests))
            .collect::<Vec<_>>(),
        [("Glossary drafts", 3), ("Editor help", 1)]
    );
    assert_eq!(all.rows.model[0].key, MODEL);
    assert!(all.wait.usual_ms.is_some());
    let glossary = all
        .jobs
        .iter()
        .find(|job| job.key == "glossary")
        .expect("the job");
    assert_eq!(glossary.useful, Some(Useful { times: 1, of: 3 }));
    let key = all.key.expect("a key");
    assert_eq!(key.provider, AiProviderKind::Gemini);
    assert_eq!((key.today.used, key.today.limit), (3, Some(200)));
    assert!(key.used_up);

    let owners = report::report(&pool, &asked(Range::Week, Some(StartedBy::Owner)))
        .await
        .expect("report");
    assert_eq!(owners.requests.value, 1);
    assert_eq!(owners.started["itself"], 3, "the choices keep their counts");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_request_past_its_keep_time_goes_into_its_days_total_once() {
    let pool = fresh_database().await;
    for outcome in [Outcome::Ok, Outcome::Failed] {
        Call::owners(&pool, AiFeature::Rewrite, "Rewrite")
            .sent("gemini", MODEL)
            .ended(outcome, &tokens(1_000, 10), &[])
            .await;
        sqlx::query("update ai_calls set created_at = now() - interval '120 days'")
            .execute(&pool)
            .await
            .expect("aged");
        assert_eq!(keep::trim(&*stores(&pool).usage).await.expect("trimmed"), 1);
    }
    assert_eq!(keep::trim(&*stores(&pool).usage).await.expect("trimmed"), 0);

    let total: (i64, i64, i64) =
        sqlx::query_as("select requests, failed, input_tokens from ai_call_days")
            .fetch_one(&pool)
            .await
            .expect("one day");
    assert_eq!(total, (2, 1, 2_000));
    // It is what the last 90 days are compared with.
    Call::owners(&pool, AiFeature::Rewrite, "Rewrite")
        .sent("gemini", MODEL)
        .ended(Outcome::Ok, &tokens(1, 1), &[])
        .await;
    sqlx::query("update ai_calls set created_at = now() - interval '88 days'")
        .execute(&pool)
        .await
        .expect("aged");
    let quarter = report::report(&pool, &asked(Range::Quarter, None))
        .await
        .expect("report");
    assert_eq!(quarter.requests.previous, Some(2));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_request_nobody_waits_for_any_more_is_still_written_down() {
    let call = |pool: &PgPool| Call::owners(pool, AiFeature::Agent, "Answer in a conversation");
    let pool = fresh_database().await;
    drop(call(&pool).sent("gemini", MODEL));
    assert_eq!(only_outcome(&pool).await.as_deref(), Some("stopped"));

    let pool = fresh_database().await;
    let gave_up = std::time::Instant::now();
    drop(call(&pool).waited_for_until(gave_up).sent("gemini", MODEL));
    assert_eq!(only_outcome(&pool).await.as_deref(), Some("no_answer"));
}

/// The outcome of the one request in the log, once it is written.
async fn only_outcome(pool: &PgPool) -> Option<String> {
    for _ in 0..100 {
        let outcome = sqlx::query_scalar("select outcome from ai_calls")
            .fetch_optional(pool)
            .await
            .expect("read");
        if outcome.is_some() {
            return outcome;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    None
}

#[tokio::test(flavor = "multi_thread")]
async fn a_day_of_the_log_starts_at_the_owners_midnight() {
    let pool = fresh_database().await;
    // 22 December, 19:00 UTC is already the 23rd in Kolkata.
    for at in [
        "2026-12-22 18:00+00",
        "2026-12-22 19:00+00",
        "2026-12-23 19:00+00",
    ] {
        Call::owners(&pool, AiFeature::Rewrite, "Rewrite")
            .sent("gemini", MODEL)
            .ended(Outcome::Ok, &tokens(10, 10), &[])
            .await;
        sqlx::query("update ai_calls set created_at = $1::timestamptz where id = (select max(id) from ai_calls)")
            .bind(at)
            .execute(&pool)
            .await
            .expect("dated");
    }
    let filter = Filter {
        zone: "Asia/Kolkata".to_owned(),
        day: Some(date!(2026 - 12 - 23)),
        ..everything(Range::Quarter)
    };
    let lines = log::page(&pool, &filter).await.expect("log").lines;
    let times: Vec<_> = lines.iter().map(|line| line.at).collect();
    assert_eq!(times, [datetime!(2026-12-22 19:00 UTC)]);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_glossary_term_the_job_found_counts_once_it_is_answered() {
    let pool = fresh_database().await;
    for (run, state) in [
        (None, "accepted"),
        (None, "rejected"),
        (None, "pending"),
        (Some(Uuid::now_v7()), "accepted"),
    ] {
        sqlx::query(
            "insert into agent_proposals (id, run_id, source, kind, slug, payload, state, decided_at) \
             values ($1, $2, 'publishing', 'glossary_term', 'raft', '{}', $3, now())",
        )
        .bind(Uuid::now_v7())
        .bind(run)
        .bind(state)
        .execute(&pool)
        .await
        .expect("proposed");
    }
    let kinds = ai_outcomes::summary(&pool, 30).await.expect("summary");
    let counted: Vec<_> = kinds
        .iter()
        .map(|kind| (kind.kind.as_str(), kind.accepted, kind.rejected))
        .collect();
    assert_eq!(counted, [("Glossary term", 1, 1)]);
}

/// Lays the month's cap at `cap_cents`, looks twice, and says which notices about spending are still open.
async fn open_notices(pool: &PgPool, cap_cents: u32) -> Vec<String> {
    PgSiteSettingsRepository::new(pool.clone())
        .put("ai_features", &json!({ "monthly_cap_cents": cap_cents }))
        .await
        .expect("cap");
    for _ in 0..2 {
        tell_spending(pool, &NotificationHub::new())
            .await
            .expect("looked");
    }
    sqlx::query_scalar("select kind from notifications where resolved_at is null")
        .fetch_all(pool)
        .await
        .expect("notices")
}

#[tokio::test]
async fn the_owner_hears_once_that_the_budget_is_nearly_spent_and_once_that_it_is_gone() {
    let pool = fresh_database().await;
    let spent = AiUsage {
        cost_usd: Some(0.9),
        ..tokens(10, 10)
    };
    Call::by_owner(&pool, CallKind::ConnectionTest, "A question")
        .sent("gemini", MODEL)
        .ended(Outcome::Ok, &spent, &[])
        .await;

    assert!(open_notices(&pool, 1_000).await.is_empty());
    assert_eq!(open_notices(&pool, 100).await, [NEAR_KIND]);
    assert_eq!(open_notices(&pool, 90).await, [REACHED_KIND]);
    assert!(
        open_notices(&pool, 1_000).await.is_empty(),
        "a higher cap settles it"
    );
    assert_eq!(
        open_notices(&pool, 100).await,
        [NEAR_KIND],
        "and it can be news again"
    );
}

/// The pages read the site's own tables, so the version that keeps requests in them passes the tests every other one passes.
#[tokio::test]
async fn the_sites_own_log_passes_the_tests_every_usage_store_passes() {
    let pool = fresh_database().await;
    let words = [AiFeature::Agent.key(), AiFeature::Companion.key()];
    agent_testkit::conformance::usage_store_conformance(&*stores(&pool).usage, words).await;
}
