//! Conformance suite for [`RunStore`]: the behaviours every backend must share, so the in-memory fake and a
//! database adapter are held to the same rules (an adapter's own tests call [`run_store_conformance`]).

use agent_core::RunId;
use agent_ports::{RunStore, StepRecord, StoreError};
use uuid::Uuid;

fn record(seq: u64) -> StepRecord {
    StepRecord {
        seq,
        at_ms: seq,
        kind: "tick".to_owned(),
        payload: serde_json::json!({ "event": { "event": "tick", "now_ms": seq }, "messages": [] }),
    }
}

fn run(n: u128) -> RunId {
    RunId(Uuid::from_u128(n))
}

/// Runs every case against a store that starts empty; panics with the case name on the first failure.
pub async fn run_store_conformance<S: RunStore>(store: &S) {
    an_unknown_run_loads_as_empty(store).await;
    records_load_back_in_order(store).await;
    a_duplicate_sequence_number_is_refused(store).await;
    a_gap_is_refused_and_leaves_the_log_unchanged(store).await;
    runs_do_not_see_each_other(store).await;
}

async fn an_unknown_run_loads_as_empty<S: RunStore>(store: &S) {
    let loaded = store.load(run(1)).await;
    assert_eq!(loaded, Ok(vec![]), "an_unknown_run_loads_as_empty");
}

async fn records_load_back_in_order<S: RunStore>(store: &S) {
    for seq in 0..3 {
        assert_eq!(store.append(run(2), record(seq)).await, Ok(()));
    }
    let loaded = store.load(run(2)).await;
    assert_eq!(
        loaded.map(|records| records.iter().map(|r| r.seq).collect::<Vec<_>>()),
        Ok(vec![0, 1, 2]),
        "records_load_back_in_order"
    );
}

async fn a_duplicate_sequence_number_is_refused<S: RunStore>(store: &S) {
    assert_eq!(store.append(run(3), record(0)).await, Ok(()));
    assert_eq!(
        store.append(run(3), record(0)).await,
        Err(StoreError::DuplicateSeq {
            run: run(3),
            seq: 0
        }),
        "a_duplicate_sequence_number_is_refused"
    );
}

async fn a_gap_is_refused_and_leaves_the_log_unchanged<S: RunStore>(store: &S) {
    assert_eq!(store.append(run(4), record(0)).await, Ok(()));
    assert_eq!(
        store.append(run(4), record(2)).await,
        Err(StoreError::Gap {
            run: run(4),
            expected: 1,
            got: 2
        }),
        "a_gap_is_refused"
    );
    let length = store.load(run(4)).await.map(|records| records.len());
    assert_eq!(
        length,
        Ok(1),
        "a_gap_is_refused_and_leaves_the_log_unchanged"
    );
}

async fn runs_do_not_see_each_other<S: RunStore>(store: &S) {
    assert_eq!(store.append(run(5), record(0)).await, Ok(()));
    assert_eq!(store.append(run(6), record(0)).await, Ok(()));
    let first = store.load(run(5)).await.map(|records| records.len());
    assert_eq!(first, Ok(1), "runs_do_not_see_each_other");
}
