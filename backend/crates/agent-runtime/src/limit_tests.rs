//! The adaptive limit: it halves on a slow-down, grows on good calls, and never lets background work go ahead of the owner.

use super::*;

fn limit(initial: usize, max: usize) -> (Arc<ModelLimit>, DecisionLog) {
    let decisions = DecisionLog::new();
    let config = LimitConfig {
        initial,
        max,
        patience: Duration::from_secs(1),
        ..LimitConfig::default()
    };
    (
        Arc::new(ModelLimit::new(config, decisions.clone())),
        decisions,
    )
}

async fn call(limit: &ModelLimit, outcome: Outcome) {
    let mut permit = limit.acquire(Class::Interactive).await.expect("a slot");
    permit.finish(outcome);
}

#[tokio::test(start_paused = true)]
async fn a_slow_down_halves_the_limit_once_per_cooldown_however_many_calls_report_it() {
    let (limit, decisions) = limit(8, 8);
    let mut first = limit.acquire(Class::Interactive).await.expect("slot");
    let mut second = limit.acquire(Class::Interactive).await.expect("slot");
    first.finish(Outcome::Slowed);
    second.finish(Outcome::Slowed);
    drop((first, second));

    assert_eq!(limit.level().limit, 4);
    assert!(matches!(
        decisions.recent(1)[0].kind,
        DecisionKind::ModelLimitChanged { from: 8, to: 4, .. }
    ));

    tokio::time::advance(Duration::from_secs(6)).await;
    call(&limit, Outcome::Slowed).await;
    assert_eq!(limit.level().limit, 2);
}

#[tokio::test(start_paused = true)]
async fn the_limit_never_falls_below_one() {
    let (limit, _) = limit(2, 8);
    for _ in 0..5 {
        call(&limit, Outcome::Slowed).await;
        tokio::time::advance(Duration::from_secs(6)).await;
    }
    assert_eq!(limit.level().limit, 1);
}

#[tokio::test(start_paused = true)]
async fn as_many_good_calls_as_the_limit_add_one_slot_up_to_the_maximum() {
    let (limit, _) = limit(2, 3);
    call(&limit, Outcome::Answered).await;
    assert_eq!(limit.level().limit, 2);
    call(&limit, Outcome::Answered).await;
    assert_eq!(limit.level().limit, 3);
    for _ in 0..10 {
        call(&limit, Outcome::Answered).await;
    }
    assert_eq!(limit.level().limit, 3);
}

#[tokio::test(start_paused = true)]
async fn a_call_that_cannot_get_a_slot_in_time_is_refused() {
    let (limit, _) = limit(1, 1);
    let _held = limit.acquire(Class::Interactive).await.expect("slot");
    assert_eq!(
        limit.acquire(Class::Interactive).await.err(),
        Some(Saturated)
    );
}

#[tokio::test(start_paused = true)]
async fn background_calls_leave_a_slot_free_for_the_owner() {
    let (limit, _) = limit(2, 2);
    let _first = limit.acquire(Class::Background).await.expect("one slot");
    assert_eq!(
        limit.acquire(Class::Background).await.err(),
        Some(Saturated),
        "the last slot is the owner's"
    );
    limit
        .acquire(Class::Interactive)
        .await
        .expect("the owner takes the last slot");
}

#[tokio::test(start_paused = true)]
async fn a_background_call_does_not_go_ahead_of_an_owner_call_that_is_waiting_for_the_only_slot() {
    let (limit, _) = limit(1, 1);
    let held = limit.acquire(Class::Interactive).await.expect("slot");

    let (owner_got_it, owner_has_it) = tokio::sync::oneshot::channel();
    let (let_go, owner_lets_go) = tokio::sync::oneshot::channel::<()>();
    let owner = {
        let limit = limit.clone();
        tokio::spawn(async move {
            let _permit = limit.acquire(Class::Edit).await.expect("slot");
            let _ = owner_got_it.send(());
            let _ = owner_lets_go.await;
        })
    };
    tokio::time::advance(Duration::from_millis(10)).await;
    let background = {
        let limit = limit.clone();
        tokio::spawn(async move {
            limit
                .acquire(Class::Background)
                .await
                .map(|_| Instant::now())
        })
    };
    tokio::time::advance(Duration::from_millis(10)).await;

    drop(held);
    owner_has_it
        .await
        .expect("the owner's call took the freed slot");
    let _ = let_go.send(());
    owner.await.expect("joined");
    assert!(
        background.await.expect("joined").is_ok(),
        "background goes next"
    );
}
