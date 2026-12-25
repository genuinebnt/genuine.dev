//! How the light model loses a kind of job, and gets it back, against a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_threads.rs`.

mod support;

use genuine_dev::app::ports::AiUsage;
use genuine_dev::domain::{AiFeature, AiProviderKind, AiSettings, OwnWork, SmallJob};
use genuine_dev::infra::ai_job_votes::{self, Say};
use genuine_dev::infra::ai_usage::{Call, Outcome};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

fn auto() -> AiSettings {
    let mut settings = AiSettings::of(AiProviderKind::OpenAi, "strong");
    settings.fast_model = Some("light".to_owned());
    settings.sharing.own_work = OwnWork::Auto;
    settings
}

async fn votes(pool: &PgPool, model: &str, said: &[bool]) {
    for good in said {
        ai_job_votes::vote(pool, SmallJob::Chart, model, *good)
            .await
            .expect("a vote");
    }
}

/// The score of a kind of job: decided, turned down.
async fn score(pool: &PgPool, job: SmallJob) -> Option<(u32, u32)> {
    let scores = ai_job_votes::scores(pool, &auto()).await.expect("scores");
    let found = scores.into_iter().find(|one| one.job == job)?;
    Some((found.score.decided, found.score.turned_down))
}

/// A run of the owner's chat whose calls went to `models`.
async fn run_by(pool: &PgPool, models: &[&str]) -> Uuid {
    let run = Uuid::now_v7();
    for model in models {
        Call::owners(pool, AiFeature::Agent, "Answer in a conversation")
            .by_agent("assistant")
            .sent("openai", model)
            .ended(Outcome::Ok, &AiUsage::default(), &[])
            .await;
    }
    sqlx::query("update ai_calls set run_id = $1 where run_id is null")
        .bind(run)
        .execute(pool)
        .await
        .expect("the calls of a run");
    run
}

#[tokio::test(flavor = "multi_thread")]
async fn a_job_turned_down_three_times_in_ten_is_lost_until_it_is_given_back() {
    let pool = fresh_database().await;
    // Another model's work says nothing about this one.
    votes(&pool, "strong", &[false; 5]).await;
    votes(&pool, "light", &[false, true, false]).await;
    assert!(ai_job_votes::lost(&pool, &auto()).await.is_empty());

    votes(&pool, "light", &[false]).await;
    let lost = ai_job_votes::lost(&pool, &auto()).await;
    assert_eq!(lost.into_iter().collect::<Vec<_>>(), [SmallJob::Chart]);

    ai_job_votes::give_back(&pool, SmallJob::Chart)
        .await
        .expect("given back");
    assert_eq!(score(&pool, SmallJob::Chart).await, None);
}

#[tokio::test(flavor = "multi_thread")]
async fn only_the_newest_ten_count() {
    let pool = fresh_database().await;
    votes(&pool, "light", &[false, false]).await;
    votes(&pool, "light", &[true; 9]).await;
    votes(&pool, "light", &[false]).await;
    assert_eq!(score(&pool, SmallJob::Chart).await, Some((10, 1)));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_chat_answer_counts_once_and_only_when_the_light_model_gave_all_of_it() {
    let pool = fresh_database().await;
    let say = async |run, say| {
        ai_job_votes::vote_on_run(&pool, &auto(), run, say)
            .await
            .expect("counted");
    };
    let shared = run_by(&pool, &["light", "strong"]).await;
    say(shared, Say::Whole(false)).await;
    assert_eq!(score(&pool, SmallJob::Question).await, None);

    let light = run_by(&pool, &["light", "light"]).await;
    say(light, Say::OneChange(false)).await;
    say(light, Say::OneChange(true)).await;
    assert_eq!(score(&pool, SmallJob::Change).await, Some((1, 1)));

    say(light, Say::Whole(true)).await;
    assert_eq!(score(&pool, SmallJob::Change).await, Some((1, 0)));

    ai_job_votes::take_back(&pool, light)
        .await
        .expect("taken back");
    assert_eq!(score(&pool, SmallJob::Change).await, None);

    let models = ai_job_votes::models_of_runs(&pool, &[shared, light])
        .await
        .expect("read");
    assert_eq!(models[&shared], ["light", "strong"]);
    assert_eq!(models[&light], ["light"]);
}
