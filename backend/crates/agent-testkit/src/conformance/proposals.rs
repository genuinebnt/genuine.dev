use agent_core::RunId;
use agent_ports::stores::{
    Made, NewProposal, Proposal, ProposalFilter, ProposalId, ProposalState, ProposalStore,
};
use serde_json::json;
use uuid::Uuid;

/// The kind of proposal the cases leave, and who they say suggests it. A host's table may allow only the words the host uses,
/// so it says which.
pub struct Words {
    /// A kind the store accepts.
    pub kind: &'static str,
    /// A source the store accepts.
    pub source: &'static str,
}

/// Runs every proposal case against a store that starts empty; panics with the case name on the first failure.
pub async fn proposal_store_conformance(store: &dyn ProposalStore) {
    proposal_store_conformance_with(
        store,
        &Words {
            kind: "change",
            source: "chat",
        },
    )
    .await;
}

/// [`proposal_store_conformance`] with the host's own words.
pub async fn proposal_store_conformance_with(store: &dyn ProposalStore, words: &Words) {
    what_was_left_reads_back_and_waits(store, words).await;
    the_list_is_newest_first_and_narrows(store, words).await;
    one_press_of_two_gets_to_make_the_change(store, words).await;
    a_change_that_was_made_stays_made(store, words).await;
    a_claimed_change_can_wait_again_or_go_stale(store, words).await;
    turning_down_is_final_and_may_be_repeated(store, words).await;
    a_full_store_keeps_no_more(store, words).await;
}

fn suggestion(words: &Words, target: &str) -> NewProposal {
    NewProposal {
        run: Some(RunId(Uuid::from_u128(7))),
        source: words.source.to_owned(),
        kind: words.kind.to_owned(),
        target: target.to_owned(),
        payload: json!({ "from": "a", "to": "b" }),
        base_version: None,
    }
}

async fn left(store: &dyn ProposalStore, words: &Words, target: &str) -> Proposal {
    match store.leave(suggestion(words, target), None).await {
        Ok(Some(proposal)) => proposal,
        other => unreachable!("a proposal is kept: {other:?}"),
    }
}

async fn state(store: &dyn ProposalStore, id: ProposalId) -> Option<ProposalState> {
    store
        .get(id)
        .await
        .ok()
        .flatten()
        .map(|proposal| proposal.state)
}

async fn targets(store: &dyn ProposalStore, filter: ProposalFilter) -> Vec<String> {
    match store.list(&filter).await {
        Ok(found) => found
            .into_iter()
            .map(|proposal| proposal.asked.target)
            .collect(),
        Err(error) => unreachable!("the list is read: {error}"),
    }
}

async fn what_was_left_reads_back_and_waits(store: &dyn ProposalStore, words: &Words) {
    let kept = left(store, words, "read-back").await;
    assert_eq!(kept.asked, suggestion(words, "read-back"));
    assert_eq!(kept.state, ProposalState::Pending);
    assert_eq!(
        store.get(kept.id).await,
        Ok(Some(kept)),
        "what_was_left_reads_back"
    );
    assert_eq!(
        store.get(ProposalId(Uuid::from_u128(u128::MAX))).await,
        Ok(None),
        "an unknown proposal is not an error"
    );
}

async fn the_list_is_newest_first_and_narrows(store: &dyn ProposalStore, words: &Words) {
    let run = RunId(Uuid::from_u128(8));
    let first = left(store, words, "list-1").await;
    let other = NewProposal {
        run: Some(run),
        ..suggestion(words, "list-2")
    };
    assert!(matches!(store.leave(other, None).await, Ok(Some(_))));

    let newest = targets(
        store,
        ProposalFilter {
            limit: Some(2),
            ..ProposalFilter::pending()
        },
    )
    .await;
    assert_eq!(newest, ["list-2", "list-1"], "the_list_is_newest_first");
    let of_run = targets(
        store,
        ProposalFilter {
            runs: Some(vec![run]),
            ..ProposalFilter::default()
        },
    )
    .await;
    assert_eq!(of_run, ["list-2"], "a list of one run's");
    let of_target = targets(
        store,
        ProposalFilter {
            target: Some("list-1".to_owned()),
            kind: Some(words.kind.to_owned()),
            ..ProposalFilter::default()
        },
    )
    .await;
    assert_eq!(of_target, ["list-1"], "a list of one target's");
    let decided = || ProposalFilter {
        decided_since_ms: Some(first.created_at_ms),
        target: Some("list-1".to_owned()),
        ..ProposalFilter::default()
    };
    assert!(
        targets(store, decided()).await.is_empty(),
        "one that waits was not decided"
    );
    assert_eq!(store.reject(first.id).await, Ok(true));
    assert_eq!(targets(store, decided()).await, ["list-1"]);
}

async fn one_press_of_two_gets_to_make_the_change(store: &dyn ProposalStore, words: &Words) {
    let id = left(store, words, "claim").await.id;
    assert_eq!(store.claim(id).await, Ok(true));
    assert_eq!(
        store.claim(id).await,
        Ok(false),
        "one_press_of_two_gets_to_make_the_change"
    );
}

async fn a_change_that_was_made_stays_made(store: &dyn ProposalStore, words: &Words) {
    let id = left(store, words, "made").await.id;
    let made = Made {
        record: Some(Uuid::from_u128(1)),
        version: Some(Uuid::from_u128(2)),
        note: None,
    };
    assert_eq!(store.claim(id).await, Ok(true));
    assert_eq!(store.made(id, made.clone()).await, Ok(()));
    assert_eq!(store.release(id).await, Ok(()));
    assert_eq!(store.reject(id).await, Ok(false));
    let kept = store.get(id).await.ok().flatten();
    assert_eq!(
        kept.map(|proposal| (proposal.is_made(), proposal.made)),
        Some((true, made)),
        "a_change_that_was_made_stays_made"
    );
}

async fn a_claimed_change_can_wait_again_or_go_stale(store: &dyn ProposalStore, words: &Words) {
    let id = left(store, words, "stale").await.id;
    assert_eq!(store.claim(id).await, Ok(true));
    assert_eq!(store.release(id).await, Ok(()));
    assert_eq!(state(store, id).await, Some(ProposalState::Pending));
    assert_eq!(store.claim(id).await, Ok(true), "a released one waits");
    assert_eq!(store.went_stale(id, "the words are gone").await, Ok(()));
    let kept = store.get(id).await.ok().flatten();
    assert_eq!(
        kept.map(|proposal| (proposal.state, proposal.made.note)),
        Some((ProposalState::Stale, Some("the words are gone".to_owned()))),
        "a_claimed_change_can_go_stale"
    );
    assert_eq!(store.claim(id).await, Ok(false));
    assert_eq!(store.reject(id).await, Ok(true), "it can be turned down");
}

async fn turning_down_is_final_and_may_be_repeated(store: &dyn ProposalStore, words: &Words) {
    let id = left(store, words, "reject").await.id;
    assert_eq!(store.reject(id).await, Ok(true));
    assert_eq!(store.reject(id).await, Ok(true));
    assert_eq!(store.claim(id).await, Ok(false), "turning_down_is_final");
    assert_eq!(state(store, id).await, Some(ProposalState::Rejected));
}

async fn a_full_store_keeps_no_more(store: &dyn ProposalStore, words: &Words) {
    let waiting = targets(store, ProposalFilter::pending()).await.len();
    let most = u32::try_from(waiting + 1).ok();
    assert!(matches!(
        store.leave(suggestion(words, "last"), most).await,
        Ok(Some(_))
    ));
    assert_eq!(
        store.leave(suggestion(words, "one too many"), most).await,
        Ok(None),
        "a_full_store_keeps_no_more"
    );
}
