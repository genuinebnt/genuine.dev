use agent_core::RunId;
use agent_ports::stores::{CallOutcome, ModelCall, Spending, StoreFailed, UsageStore};
use uuid::Uuid;

/// Later than any time a store can note.
const EVER: u64 = 32_503_680_000_000;

fn ok<T>(result: Result<T, StoreFailed>) -> T {
    match result {
        Ok(value) => value,
        Err(error) => unreachable!("the store answers: {error}"),
    }
}

/// Runs every case of writing down requests against a store that starts empty; panics with what went wrong on the first
/// failure. `purposes` are two different ones the host knows.
pub async fn usage_store_conformance(store: &dyn UsageStore, purposes: [&str; 2]) {
    let [first, second] = purposes;
    assert!(ok(store.since(0).await).is_empty());

    let action = Uuid::from_u128(1);
    let full = ModelCall {
        action: Some(action),
        agent: Some("helper".to_owned()),
        run: Some(RunId(Uuid::from_u128(2))),
        provider: Some("provider".to_owned()),
        model: Some("model".to_owned()),
        took_ms: Some(1_200),
        input_tokens: 1_000,
        output_tokens: 50,
        cache_read_tokens: 400,
        cache_write_tokens: 100,
        cost_usd: Some(0.000_000_2),
        sent_hash: Some("abc".to_owned()),
        asked_for: vec!["look.up".to_owned()],
        ..ModelCall::new(first, "Answered", CallOutcome::Ok)
    };
    let correction = ModelCall {
        cost_usd: Some(0.5),
        input_tokens: 10,
        output_tokens: 0,
        ..full.clone()
    };
    ok(store.record(full).await);
    ok(store.record(correction).await);
    for outcome in [
        CallOutcome::CutOff,
        CallOutcome::RateLimited,
        CallOutcome::DayUsedUp,
        CallOutcome::NoAnswer,
        CallOutcome::Stopped,
        CallOutcome::Failed,
    ] {
        ok(store
            .record(ModelCall::new(first, "Refused", outcome))
            .await);
    }
    ok(store
        .record(ModelCall::new(second, "Counted", CallOutcome::Ok))
        .await);
    ok(store.judge(action, true).await);
    ok(store.judge(Uuid::from_u128(3), false).await);

    let spent = ok(store.since(0).await);
    assert_eq!(spent.len(), 2, "one entry for each purpose");
    let chat = spent[first];
    assert_eq!(
        (chat.calls, chat.answered),
        (8, 2),
        "only what worked is answered"
    );
    assert_eq!((chat.input_tokens, chat.output_tokens), (1_010, 50));
    let cost = 0.500_000_2;
    assert!(
        (chat.cost_usd - cost).abs() < 1e-12,
        "a tiny price is not rounded away"
    );
    let counted = Spending {
        calls: 1,
        answered: 1,
        ..Spending::default()
    };
    assert_eq!(spent[second], counted);
    let all: Spending = spent.values().copied().sum();
    assert_eq!((all.calls, all.input_tokens), (9, 1_010));

    assert!(ok(store.since(EVER).await).is_empty());
    assert_eq!(ok(store.forget(0).await), 0);
    assert_eq!(ok(store.forget(EVER).await), 9);
    assert_eq!(ok(store.forget(EVER).await), 0);
    assert!(ok(store.since(0).await).is_empty());
}
