//! Link suggestions left on publish (docs/AGENT-PLAN.md §34 W5) against a real Postgres: the new page and the pages
//! that name it get proposals in the inbox, only where a link is missing, never twice, and never when switched off.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_ports::stores::ProposalId;
use genuine_dev::infra::agent::inbox_settings::{self, InboxSettings};
use genuine_dev::infra::agent::proposals;
use genuine_dev::infra::agent::publish_links::PublishLinks;
use genuine_dev::infra::agent::stores::Stores;
use genuine_dev::infra::events::{Consumer, Event};
use serde_json::json;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use support::fresh_database;

async fn publish(pool: &PgPool, slug: &str, title: &str, body: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at) \
         values ($1, $2, 'post', $3, $4, '', 'published', now())",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(title)
    .bind(body)
    .execute(pool)
    .await
    .expect("published");
}

async fn announce(pool: &PgPool, slug: &str) {
    let event = Event {
        id: 1,
        at: OffsetDateTime::now_utc(),
        kind: genuine_dev::infra::agent::workflows::POST_PUBLISHED.to_owned(),
        aggregate_id: None,
        payload: json!({ "slug": slug }),
    };
    PublishLinks::new(pool.clone(), Stores::postgres(pool))
        .handle(&event)
        .await
        .expect("handled");
}

/// The waiting proposals as (post, replacement), in a stable order.
async fn waiting(pool: &PgPool) -> Vec<(String, String)> {
    let mut found: Vec<(String, String)> = proposals::pending(&*Stores::postgres(pool).proposals)
        .await
        .expect("pending")
        .into_iter()
        .map(|proposal| {
            assert_eq!(proposal.source, "publishing");
            (
                proposal.slug,
                proposal.payload["replacement"]
                    .as_str()
                    .unwrap_or_default()
                    .to_owned(),
            )
        })
        .collect();
    found.sort();
    found
}

async fn three_posts(pool: &PgPool) {
    publish(
        pool,
        "atomics",
        "Atomics cheat sheet",
        "Keep hazard pointers close.",
    )
    .await;
    publish(
        pool,
        "linked",
        "Linking already",
        "See [[hazard|hazard pointers]].",
    )
    .await;
    publish(
        pool,
        "hazard",
        "Hazard pointers, drawn",
        "They suit an atomics cheat sheet reader.\n\n## Atomics cheat sheet",
    )
    .await;
}

#[tokio::test]
async fn publishing_suggests_the_missing_links_both_ways_once() {
    let pool = fresh_database().await;
    three_posts(&pool).await;

    announce(&pool, "hazard").await;
    announce(&pool, "hazard").await;

    assert_eq!(
        waiting(&pool).await,
        [
            (
                "atomics".to_owned(),
                "[[hazard|hazard pointers]]".to_owned()
            ),
            (
                "hazard".to_owned(),
                "[[atomics|atomics cheat sheet]]".to_owned()
            ),
        ],
        "the new post and the one that names it, not the one that already links, not the heading, and not twice"
    );
}

#[tokio::test]
async fn a_suggestion_turned_down_is_not_left_again() {
    let pool = fresh_database().await;
    three_posts(&pool).await;
    announce(&pool, "hazard").await;
    for proposal in proposals::pending(&*Stores::postgres(&pool).proposals)
        .await
        .expect("pending")
    {
        Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(proposal.id))
            .await
            .expect("rejected");
    }

    announce(&pool, "hazard").await;

    assert!(waiting(&pool).await.is_empty());
}

#[tokio::test]
async fn an_old_publish_event_leaves_nothing() {
    let pool = fresh_database().await;
    three_posts(&pool).await;
    sqlx::query(
        "update documents set published_at = now() - interval '3 days' where slug = 'hazard'",
    )
    .execute(&pool)
    .await
    .expect("aged");

    announce(&pool, "hazard").await;

    assert!(waiting(&pool).await.is_empty());
}

#[tokio::test]
async fn nothing_is_left_when_the_owner_switched_it_off() {
    let pool = fresh_database().await;
    three_posts(&pool).await;
    inbox_settings::save(
        &pool,
        &InboxSettings {
            publishing: false,
            ..InboxSettings::default()
        },
    )
    .await
    .expect("saved");

    announce(&pool, "hazard").await;

    assert!(waiting(&pool).await.is_empty());
}
