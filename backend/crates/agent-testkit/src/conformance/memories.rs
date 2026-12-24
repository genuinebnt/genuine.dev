use agent_core::RunId;
use agent_ports::stores::{
    AboutFilter, Added, Changed, Likeness, Memory, MemoryChange, MemoryFilter, MemoryId,
    MemorySearch, MemoryState, MemoryStore, NewMemory, StoreFailed, Subject,
};
use uuid::Uuid;

/// Later than any time a store can note.
const EVER: u64 = 32_503_680_000_000;

/// Runs every case of keeping notes against a store that starts empty; panics with what went wrong on the first failure.
pub async fn memory_store_conformance(store: &dyn MemoryStore) {
    a_note_reads_back_and_changes(store).await;
    the_same_words_are_kept_once(store).await;
    a_proposal_never_repeats_what_was_there(store).await;
    the_list_keeps_subjects_states_and_runs_apart(store).await;
    the_trash_gives_back_and_empties(store).await;
    what_was_recalled_is_counted_and_forgotten(store).await;
}

fn ok<T>(result: Result<T, StoreFailed>) -> T {
    match result {
        Ok(value) => value,
        Err(error) => unreachable!("the store answers: {error}"),
    }
}

/// Ids that grow, as those of a host do.
fn next_id() -> MemoryId {
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let place = u128::from(NEXT.fetch_add(1, Ordering::Relaxed));
    MemoryId(Uuid::from_u128(0x00A0_0000_0000 + place))
}

/// The subject kind is one a host that checks them is likely to have.
fn subject(reference: &str) -> Subject {
    Subject {
        kind: "document".to_owned(),
        reference: reference.to_owned(),
    }
}

fn note(text: &str) -> NewMemory {
    NewMemory {
        id: next_id(),
        text: text.to_owned(),
        about: None,
        state: MemoryState::Approved,
        always: false,
        learned_in: None,
        origin: None,
    }
}

async fn kept(store: &dyn MemoryStore, new: NewMemory) -> MemoryId {
    let id = new.id;
    assert_eq!(ok(store.add(new, None).await), Added::New);
    id
}

async fn read(store: &dyn MemoryStore, id: MemoryId) -> Option<Memory> {
    let only = MemoryFilter {
        only: Some(vec![id]),
        ..MemoryFilter::default()
    };
    ok(store.list(&only).await).pop()
}

async fn changed(store: &dyn MemoryStore, id: MemoryId, change: MemoryChange) -> Changed {
    ok(store.change(id, change, None).await)
}

fn trashed(trashed: bool) -> MemoryChange {
    MemoryChange {
        trashed: Some(trashed),
        ..MemoryChange::default()
    }
}

/// The ids of `among` that `filter` lets through, in the order of the list.
async fn named(store: &dyn MemoryStore, filter: MemoryFilter, among: &[MemoryId]) -> Vec<MemoryId> {
    let found = ok(store.list(&filter).await);
    let ids = found.into_iter().map(|note| note.id);
    ids.filter(|id| among.contains(id)).collect()
}

async fn a_note_reads_back_and_changes(store: &dyn MemoryStore) {
    let new = NewMemory {
        about: Some(subject("ring")),
        state: MemoryState::Proposed,
        always: true,
        learned_in: Some(RunId(Uuid::from_u128(7))),
        origin: Some("“keep it short”".to_owned()),
        ..note("Prefers short openings")
    };
    let id = kept(store, new.clone()).await;
    let Some(first) = read(store, id).await else {
        unreachable!("it was kept");
    };
    assert_eq!(
        (&first.text, &first.about, first.state, first.always),
        (&new.text, &new.about, MemoryState::Proposed, true)
    );
    assert_eq!(
        (&first.origin, first.learned_in),
        (&new.origin, new.learned_in)
    );
    assert_eq!(
        (first.uses, first.last_used_at_ms, first.trashed_at_ms),
        (0, None, None)
    );

    let change = MemoryChange {
        text: Some("Prefers short intros".to_owned()),
        state: Some(MemoryState::Approved),
        ..MemoryChange::default()
    };
    assert_eq!(changed(store, id, change).await, Changed::Yes);
    let now = read(store, id).await;
    let expected = Memory {
        text: "Prefers short intros".to_owned(),
        state: MemoryState::Approved,
        ..first
    };
    assert_eq!(now, Some(expected), "what was not named stays");
    let nobody = next_id();
    assert_eq!(changed(store, nobody, trashed(true)).await, Changed::Gone);
}

async fn the_same_words_are_kept_once(store: &dyn MemoryStore) {
    let id = kept(store, note("Writes British English")).await;
    let again = note("writes british ENGLISH");
    assert_eq!(ok(store.add(again.clone(), None).await), Added::Already(id));
    let elsewhere = NewMemory {
        id: next_id(),
        about: Some(subject("wal")),
        ..again.clone()
    };
    kept(store, elsewhere).await;
    changed(store, id, trashed(true)).await;
    kept(store, again).await;
}

async fn a_proposal_never_repeats_what_was_there(store: &dyn MemoryStore) {
    let proposed = |text: &str| NewMemory {
        state: MemoryState::Proposed,
        ..note(text)
    };
    let id = kept(store, proposed("Likes tables")).await;
    let rejected = MemoryChange {
        state: Some(MemoryState::Rejected),
        ..MemoryChange::default()
    };
    changed(store, id, rejected).await;
    let again = ok(store.add(proposed("likes tables"), None).await);
    assert_eq!(again, Added::Already(id), "it was turned down");
    let about_one = NewMemory {
        about: Some(subject("tables")),
        ..note("Likes figures")
    };
    let id = kept(store, about_one).await;
    changed(store, id, trashed(true)).await;
    let again = ok(store.add(proposed("Likes figures"), None).await);
    assert_eq!(again, Added::Already(id), "it was thrown away");
    // The person may say it all the same.
    kept(store, note("Likes tables")).await;
}

async fn the_list_keeps_subjects_states_and_runs_apart(store: &dyn MemoryStore) {
    let run = RunId(Uuid::from_u128(8));
    let everywhere = kept(store, note("Counts from zero, 100% of_the time")).await;
    let about = |reference: &str| NewMemory {
        about: Some(subject(reference)),
        ..note(&format!("Counts in {reference}"))
    };
    let one = kept(store, about("one")).await;
    let two = kept(
        store,
        NewMemory {
            learned_in: Some(run),
            state: MemoryState::Proposed,
            ..about("two")
        },
    )
    .await;
    let all = [everywhere, one, two];
    let of = |filter: MemoryFilter| async move { named(store, filter, &all).await };

    assert_eq!(of(MemoryFilter::default()).await, [two, one, everywhere]);
    assert_eq!(of(MemoryFilter::recallable()).await, [one, everywhere]);
    let about = |about| MemoryFilter {
        about: Some(about),
        ..MemoryFilter::default()
    };
    assert_eq!(of(about(AboutFilter::Everywhere)).await, [everywhere]);
    assert_eq!(of(about(AboutFilter::Only(subject("one")))).await, [one]);
    let with = AboutFilter::EverywhereOr(vec![subject("two"), subject("three")]);
    assert_eq!(of(about(with)).await, [two, everywhere]);
    assert_eq!(
        of(about(AboutFilter::EverywhereOr(Vec::new()))).await,
        [everywhere]
    );
    let text = |text: &str| MemoryFilter {
        text: Some(text.to_owned()),
        ..MemoryFilter::default()
    };
    assert_eq!(of(text("COUNTS in")).await, [two, one]);
    assert_eq!(of(text("0% of_")).await, [everywhere]);
    assert!(
        of(text("0_ of")).await.is_empty(),
        "no character is a wildcard"
    );
    let learned = MemoryFilter {
        learned_in: Some(vec![run]),
        ..MemoryFilter::default()
    };
    assert_eq!(of(learned).await, [two]);
    let none = MemoryFilter {
        only: Some(Vec::new()),
        ..MemoryFilter::default()
    };
    assert!(of(none).await.is_empty());
}

async fn the_trash_gives_back_and_empties(store: &dyn MemoryStore) {
    let about = NewMemory {
        about: Some(subject("trash")),
        ..note("Throws nothing away")
    };
    let id = kept(store, about).await;
    let other = kept(store, note("Keeps this one")).await;
    let filter = MemoryFilter {
        about: Some(AboutFilter::Only(subject("trash"))),
        ..MemoryFilter::default()
    };
    assert_eq!(ok(store.trash(&filter).await), 1);
    assert_eq!(ok(store.trash(&filter).await), 0, "it is there already");
    let when = read(store, id).await.and_then(|note| note.trashed_at_ms);
    assert!(when.is_some());
    assert_eq!(changed(store, id, trashed(true)).await, Changed::Yes);
    assert_eq!(read(store, id).await.and_then(|n| n.trashed_at_ms), when);
    let in_trash = MemoryFilter {
        trashed: Some(true),
        ..MemoryFilter::default()
    };
    assert_eq!(named(store, in_trash, &[id, other]).await, [id]);

    ok(store.restore(&[id]).await);
    assert_eq!(read(store, id).await.and_then(|n| n.trashed_at_ms), None);
    changed(store, id, trashed(true)).await;
    assert_eq!(ok(store.remove_trashed(0).await), 0);
    assert!(ok(store.remove_trashed(EVER).await) >= 1);
    assert_eq!(read(store, id).await, None);
    assert!(read(store, other).await.is_some());
}

async fn what_was_recalled_is_counted_and_forgotten(store: &dyn MemoryStore) {
    let id = kept(store, note("Is recalled")).await;
    let [first, second] = [21, 22].map(|n| RunId(Uuid::from_u128(n)));
    for run in [Some(first), Some(second), Some(second), None] {
        ok(store.recalled(run, &[id]).await);
    }
    let Some(now) = read(store, id).await else {
        unreachable!("it was kept");
    };
    assert_eq!(now.uses, 4);
    assert!(now.last_used_at_ms.is_some());
    let mut runs: Vec<RunId> = ok(store.recalls(id, 5).await)
        .iter()
        .map(|recall| recall.run)
        .collect();
    runs.sort_by_key(|run| run.0);
    assert_eq!(runs, [first, second], "one entry for each run");
    assert_eq!(ok(store.recalls(id, 1).await).len(), 1);
    assert_eq!(ok(store.remove_recalls(0).await), 0);
    assert!(ok(store.remove_recalls(EVER).await) >= 2);
    assert!(ok(store.recalls(id, 5).await).is_empty());
    assert_eq!(read(store, id).await.map(|note| note.uses), Some(4));
}

/// Runs every case of finding notes by meaning against `search`, which looks through what `store` holds. A vector has
/// `dimensions` numbers.
pub async fn memory_search_conformance(
    store: &dyn MemoryStore,
    search: &dyn MemorySearch,
    dimensions: usize,
) {
    // Between the first two directions, nearer to the first the smaller `turn` is.
    let towards = |turn: f32| -> Vec<f32> {
        let mut vector = vec![0.0; dimensions];
        vector[0] = turn.cos();
        vector[1] = turn.sin();
        vector
    };
    let about = NewMemory {
        about: Some(subject("near")),
        ..note("Near a subject")
    };
    let near = kept(store, note("Nearest")).await;
    let next = kept(store, note("Next to it")).await;
    let far = kept(store, note("Far away")).await;
    let scoped = kept(store, about).await;
    let waiting = NewMemory {
        state: MemoryState::Proposed,
        ..note("Nobody said yes")
    };
    let waiting = kept(store, waiting).await;
    let lacking = async |model: &str| -> Vec<MemoryId> {
        let found = ok(search.without_meaning(model, 500).await);
        found.into_iter().map(|note| note.id).collect()
    };
    let before = lacking("m").await;
    assert!(
        [near, next, far, scoped]
            .iter()
            .all(|id| before.contains(id))
    );
    assert!(!before.contains(&waiting), "it is not recalled");
    for (id, text, turn) in [
        (near, "Nearest", 0.0),
        (next, "Next to it", 0.3),
        (far, "Far away", 1.5),
        (scoped, "Near a subject", 0.1),
    ] {
        assert!(ok(search.keep_meaning(id, text, "m", towards(turn)).await));
    }
    assert!(!lacking("m").await.contains(&near));
    assert!(lacking("other").await.contains(&near));
    let stale = ok(search
        .keep_meaning(near, "Other words", "m", towards(1.5))
        .await);
    assert!(!stale, "it says something else by now");

    let found = async |about: AboutFilter, model: &str| -> Vec<MemoryId> {
        ok(search
            .by_meaning(&about, towards(0.0), model, 0.45, 5)
            .await)
    };
    assert_eq!(found(AboutFilter::Everywhere, "m").await, [near, next]);
    let with = AboutFilter::EverywhereOr(vec![subject("near")]);
    assert_eq!(found(with, "m").await, [near, scoped, next]);
    assert!(found(AboutFilter::Everywhere, "other").await.is_empty());

    let alike = |least, below| Likeness { least, below };
    let pairs = ok(search.pairs(alike(0.9, None), 5).await);
    assert_eq!(pairs, [(near, next)], "a pair is about the same thing");
    assert!(ok(search.pairs(alike(0.9, Some(0.95)), 5).await).is_empty());

    let reworded = MemoryChange {
        text: Some("Next to it, reworded".to_owned()),
        ..MemoryChange::default()
    };
    changed(store, next, reworded).await;
    assert!(
        lacking("m").await.contains(&next),
        "its vector was of other words"
    );
    changed(store, near, trashed(true)).await;
    assert!(found(AboutFilter::Everywhere, "m").await.is_empty());
    changed(store, near, trashed(false)).await;
    assert_eq!(found(AboutFilter::Everywhere, "m").await, [near]);
    let only = MemoryFilter {
        only: Some(vec![near]),
        ..MemoryFilter::default()
    };
    assert_eq!(ok(store.trash(&only).await), 1);
    ok(store.restore(&[near]).await);
    assert!(lacking("m").await.contains(&near), "cleared, so forgotten");
}
