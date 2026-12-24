//! Stored proposals (docs/AGENT-PLAN.md §7, §21) against a real Postgres: they are kept once and capped, one press accepts
//! one, accepting records the revision the save made, and a passage that moved makes the proposal stale rather than wrong.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_ports::BoxFuture;
use agent_ports::stores::{ProposalId, ProposalState};
use agent_testkit::conformance;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::agent::proposals::{self, AcceptError, MAX_PENDING, ReplaceText, Source};
use genuine_dev::infra::agent::stores::Stores;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

/// The app as the assistant's tools see it: one document, and a save that writes the journal row the way the real one does.
struct Desk {
    pool: PgPool,
    status: &'static str,
    body: &'static str,
    revision: Uuid,
}

impl AdminDispatch for Desk {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            Ok((
                200,
                json!({
                    "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": self.status,
                    "scheduled_at": null, "body_markdown": self.body, "cover_image": null, "series": null, "metadata": {}
                }),
            ))
        })
    }

    fn write(
        &self,
        _verb: WriteVerb,
        uri: String,
        body: Option<Value>,
        run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            if uri.ends_with("/staged") {
                return Ok((200, json!({})));
            }
            let run: Uuid = run
                .parse()
                .map_err(|_| "the run is not a uuid".to_owned())?;
            let note = body
                .and_then(|body| body.get("journal").cloned())
                .ok_or("no journal note")?;
            let made = &note["made"];
            let entry = journal::record(
                &self.pool,
                run,
                made["tool"].as_str().unwrap_or_default(),
                ("document", made["target_id"].as_str().unwrap_or_default()),
                &made["before"],
                &made["after"],
            )
            .await
            .map_err(|error| error.to_string())?;
            journal::attach_revision(&self.pool, entry, self.revision).await;
            Ok((200, json!({ "journal": entry })))
        })
    }
}

fn desk(pool: &PgPool, status: &'static str, body: &'static str) -> Desk {
    Desk {
        pool: pool.clone(),
        status,
        body,
        revision: Uuid::now_v7(),
    }
}

async fn propose(pool: &PgPool, quote: &str, replacement: &str) -> proposals::Proposal {
    proposals::submit_replace_text(
        pool,
        &Stores::postgres(pool),
        None,
        Source::Mcp,
        &ReplaceText {
            slug: "wal",
            quote,
            replacement,
            why: Some("clearer"),
        },
    )
    .await
    .expect("submitted")
}

/// The table was here before the store the agent crates share, with checks and a column of its own.
#[tokio::test]
async fn this_apps_table_passes_the_same_cases_as_every_other_proposal_store() {
    let pool = fresh_database().await;
    let words = conformance::Words {
        kind: "replace_text",
        source: "chat",
    };
    let store = Stores::postgres(&pool).proposals;
    conformance::proposal_store_conformance_with(&*store, &words).await;
}

#[tokio::test]
async fn the_same_proposal_is_kept_once_and_no_more_than_the_cap_wait() {
    let pool = fresh_database().await;

    let first = propose(&pool, "old", "new").await;
    let again = propose(&pool, "old", "new").await;
    assert_eq!(first.id, again.id, "the same change is not kept twice");

    for n in 0..(MAX_PENDING - 1) {
        propose(&pool, &format!("old {n}"), "new").await;
    }
    let refused = proposals::submit_replace_text(
        &pool,
        &Stores::postgres(&pool),
        None,
        Source::Mcp,
        &ReplaceText {
            slug: "wal",
            quote: "one too many",
            replacement: "x",
            why: None,
        },
    )
    .await;
    assert!(refused.is_err(), "a full inbox refuses more");
    assert_eq!(
        proposals::pending(&*Stores::postgres(&pool).proposals)
            .await
            .expect("pending")
            .len(),
        MAX_PENDING as usize
    );
}

#[tokio::test]
async fn accepting_saves_the_change_and_records_the_journal_row_and_the_revision_it_made() {
    let pool = fresh_database().await;
    let desk = desk(&pool, "draft", "the old words stand");
    let proposal = propose(&pool, "old words", "new words").await;

    let accepted = proposals::accept(&pool, &Stores::postgres(&pool), &desk, proposal.id)
        .await
        .expect("accepted");

    assert_eq!(accepted.state, ProposalState::Accepted);
    assert_eq!(accepted.applied_revision_id, Some(desk.revision));
    let entry = journal::get(&pool, accepted.journal_id.expect("journal row"))
        .await
        .expect("get")
        .expect("row");
    assert_eq!(
        entry.tool, "docs.replace_text",
        "Undo reverses it like the chat's change"
    );
    assert_eq!(
        entry.run_id,
        Some(proposal.id),
        "an outside client's change is attributed to the proposal"
    );
    assert_eq!(entry.after, json!({ "text": "new words" }));
}

#[tokio::test]
async fn an_answer_sent_twice_is_one_answer_and_a_different_one_is_refused() {
    let pool = fresh_database().await;
    let desk = desk(&pool, "draft", "the old words stand, and more old text");
    let taken = propose(&pool, "old words", "new words").await;
    let declined = propose(&pool, "old text", "new text").await;

    let first = proposals::accept(&pool, &Stores::postgres(&pool), &desk, taken.id)
        .await
        .expect("accepted");
    let again = proposals::accept(&pool, &Stores::postgres(&pool), &desk, taken.id)
        .await
        .expect("the same answer");
    assert_eq!(again.journal_id, first.journal_id, "one change, not two");
    assert!(
        !Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(taken.id))
            .await
            .expect("asked")
    );

    assert!(
        Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(declined.id))
            .await
            .expect("declined")
    );
    assert!(
        Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(declined.id))
            .await
            .expect("the same answer")
    );
    assert!(matches!(
        proposals::accept(&pool, &Stores::postgres(&pool), &desk, declined.id).await,
        Err(AcceptError::NotWaiting(_))
    ));
}

#[tokio::test]
async fn a_passage_that_moved_makes_the_proposal_stale_and_a_live_post_is_staged_not_saved() {
    let pool = fresh_database().await;
    let proposal = propose(&pool, "old words", "new words").await;

    let moved = proposals::accept(
        &pool,
        &Stores::postgres(&pool),
        &desk(&pool, "draft", "nothing like it now"),
        proposal.id,
    )
    .await;

    assert!(matches!(moved, Err(AcceptError::Stale(_))));
    let stale = Stores::postgres(&pool)
        .proposals
        .get(ProposalId(proposal.id))
        .await
        .expect("get")
        .expect("row");
    assert_eq!(stale.state, ProposalState::Stale);
    assert!(stale.made.note.is_some_and(|reason| !reason.is_empty()));
    assert!(
        Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(proposal.id))
            .await
            .expect("reject"),
        "a stale one can be discarded"
    );

    let live = propose(&pool, "the old words", "the new words").await;
    let staged = proposals::accept(
        &pool,
        &Stores::postgres(&pool),
        &desk(&pool, "published", "the old words stand"),
        live.id,
    )
    .await
    .expect("staged");
    assert_eq!(
        (staged.state.as_str(), staged.journal_id),
        ("accepted", None)
    );
    assert!(
        staged
            .reason
            .is_some_and(|reason| reason.contains("editor"))
    );
}

async fn ask(
    pool: &PgPool,
    source: Source,
    quote: &str,
) -> Result<proposals::Proposal, genuine_dev::error::AppError> {
    proposals::submit_replace_text(
        pool,
        &Stores::postgres(pool),
        None,
        source,
        &ReplaceText {
            slug: "wal",
            quote,
            replacement: "r",
            why: None,
        },
    )
    .await
}

#[tokio::test(flavor = "multi_thread")]
async fn the_owners_switches_and_cap_decide_who_may_leave_a_suggestion_and_how_many_wait() {
    use genuine_dev::infra::agent::inbox_settings::{self, InboxSettings};
    let pool = fresh_database().await;
    inbox_settings::save(
        &pool,
        &InboxSettings {
            cap: 1,
            routines: false,
            outside: true,
            publishing: true,
        },
    )
    .await
    .unwrap();

    assert!(
        ask(&pool, Source::Background, "a").await.is_err(),
        "routines are switched off"
    );
    assert!(
        ask(&pool, Source::Chat, "b").await.is_ok(),
        "a conversation is never held back"
    );
    assert!(
        ask(&pool, Source::Mcp, "c").await.is_err(),
        "the cap of one is full"
    );
}
