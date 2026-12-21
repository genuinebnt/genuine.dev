//! A run start's request key (docs/AGENT-PLAN.md §63 H1) against a real Postgres: the first claim wins even when two
//! requests race, a repeat is told which run the first one started, and a key given back starts afresh.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use genuine_dev::infra::agent::run_requests::{Claim, claim, release};
use uuid::Uuid;

use support::fresh_database;

#[tokio::test]
async fn two_starts_with_one_key_start_one_run_and_the_repeat_is_pointed_at_it() {
    let pool = fresh_database().await;
    let owner = Uuid::now_v7();
    let (first, second) = (Uuid::now_v7(), Uuid::now_v7());

    let (a, b) = tokio::join!(
        claim(&pool, owner, "tap-1", first),
        claim(&pool, owner, "tap-1", second)
    );
    let (a, b) = (a.expect("claim"), b.expect("claim"));

    let winner = match (&a, &b) {
        (Claim::Fresh, Claim::Repeat(run)) => {
            assert_eq!(*run, first, "the repeat is pointed at the run that won");
            first
        }
        (Claim::Repeat(run), Claim::Fresh) => {
            assert_eq!(*run, second, "the repeat is pointed at the run that won");
            second
        }
        other => panic!("exactly one request starts the run: {other:?}"),
    };
    assert_eq!(
        claim(&pool, owner, "tap-1", Uuid::now_v7())
            .await
            .expect("claim"),
        Claim::Repeat(winner),
        "a later retry finds the same run"
    );
}

#[tokio::test]
async fn a_key_is_the_owners_own_and_a_released_key_starts_afresh() {
    let pool = fresh_database().await;
    let (owner, other) = (Uuid::now_v7(), Uuid::now_v7());
    let run = Uuid::now_v7();

    assert_eq!(
        claim(&pool, owner, "k", run).await.expect("claim"),
        Claim::Fresh
    );
    assert_eq!(
        claim(&pool, other, "k", Uuid::now_v7())
            .await
            .expect("claim"),
        Claim::Fresh,
        "another owner's key is a different key"
    );

    // A start that failed gives its key back; only the run that claimed it can.
    release(&pool, owner, "k", Uuid::now_v7())
        .await
        .expect("release");
    assert_eq!(
        claim(&pool, owner, "k", Uuid::now_v7())
            .await
            .expect("claim"),
        Claim::Repeat(run),
        "a release by another run changes nothing"
    );
    release(&pool, owner, "k", run).await.expect("release");
    let again = Uuid::now_v7();
    assert_eq!(
        claim(&pool, owner, "k", again).await.expect("claim"),
        Claim::Fresh
    );
}
