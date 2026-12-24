//! Conformance suites, one per store: the behaviours every backend must share, so the in-memory version and a database
//! adapter are held to the same rules (an adapter's own tests call the suite of what it stores).

mod conversations;
mod memories;
mod pages;
mod proposals;
mod usage;

pub use conversations::{conversation_store_conformance, turn_search_conformance};
pub use memories::{memory_search_conformance, memory_store_conformance};
pub use pages::{PageShelf, WrittenPage, page_index_conformance};
pub use proposals::{Words, proposal_store_conformance, proposal_store_conformance_with};
pub use usage::usage_store_conformance;

use agent_core::RunId;
use agent_ports::{Claim, Ledger, Recorded, RunStore, StepRecord, StoreError, ToolOutput};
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

/// Runs every ledger case against a ledger that starts empty; panics with the case name on the first failure.
pub async fn ledger_conformance<L: Ledger>(ledger: &L) {
    a_new_key_is_fresh_once_and_in_doubt_after(ledger).await;
    a_finished_key_answers_with_its_outcome(ledger).await;
    the_first_outcome_stands(ledger).await;
    keys_do_not_see_each_other(ledger).await;
}

fn done(text: &str) -> Recorded {
    Recorded::Ok {
        output: ToolOutput::content(serde_json::json!({ "text": text })),
    }
}

async fn a_new_key_is_fresh_once_and_in_doubt_after<L: Ledger>(ledger: &L) {
    assert_eq!(
        ledger.claim("conf:a").await,
        Ok(Claim::Fresh),
        "a_new_key_is_fresh"
    );
    assert_eq!(
        ledger.claim("conf:a").await,
        Ok(Claim::InDoubt),
        "an intent with no outcome is in doubt for the next caller"
    );
}

async fn a_finished_key_answers_with_its_outcome<L: Ledger>(ledger: &L) {
    assert_eq!(ledger.claim("conf:b").await, Ok(Claim::Fresh));
    assert_eq!(ledger.finish("conf:b", &done("first")).await, Ok(()));
    assert_eq!(
        ledger.claim("conf:b").await,
        Ok(Claim::Done(done("first"))),
        "a_finished_key_answers_with_its_outcome"
    );
}

async fn the_first_outcome_stands<L: Ledger>(ledger: &L) {
    assert_eq!(ledger.claim("conf:c").await, Ok(Claim::Fresh));
    assert_eq!(ledger.finish("conf:c", &done("first")).await, Ok(()));
    assert_eq!(ledger.finish("conf:c", &done("second")).await, Ok(()));
    assert_eq!(
        ledger.claim("conf:c").await,
        Ok(Claim::Done(done("first"))),
        "the_first_outcome_stands"
    );
}

async fn keys_do_not_see_each_other<L: Ledger>(ledger: &L) {
    assert_eq!(ledger.claim("conf:d1").await, Ok(Claim::Fresh));
    assert_eq!(
        ledger.claim("conf:d2").await,
        Ok(Claim::Fresh),
        "keys_do_not_see_each_other"
    );
}
