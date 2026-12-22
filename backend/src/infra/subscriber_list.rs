//! The owner's view of the newsletter list: who is on it, what they get, and what was sent. The opt-in flow readers go
//! through is `infra::subscribers`.

use std::collections::HashMap;

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::DigestCadence;
use crate::domain::subscription::SubscriptionChoices;
use crate::error::AppError;
use crate::infra::outbox;
use crate::infra::topics::PgTopicRepository;

/// Which subscribers to list.
#[derive(Debug, Clone, Default)]
pub struct ListFilter {
    /// Part of an address; empty means all.
    pub find: String,
    /// Only confirmed (`true`) or only waiting for their confirmation (`false`).
    pub confirmed: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ListedSubscriber {
    pub id: Uuid,
    pub email: String,
    pub confirmed: bool,
    /// What they get, in words.
    pub gets: String,
    pub since: OffsetDateTime,
}

#[derive(sqlx::FromRow)]
struct Row {
    id: Uuid,
    email: String,
    confirmed: bool,
    all_posts: bool,
    topics: Vec<String>,
    digest: bool,
    series: Vec<String>,
    since: OffsetDateTime,
}

/// A page of the list, newest first, and how many match in all. `limit: None` is the whole list, for the export.
pub async fn list(
    pool: &PgPool,
    filter: &ListFilter,
    limit: Option<i64>,
    offset: i64,
) -> Result<(Vec<ListedSubscriber>, i64), AppError> {
    let find = filter.find.trim().to_lowercase();
    let rows = sqlx::query_as::<_, Row>(
        "select s.id, s.email, s.status = 'confirmed' as confirmed, s.all_posts, \
                coalesce(s.topics, '{}') as topics, s.digest, \
                coalesce(s.confirmed_at, s.created_at) as since, \
                array(select series.name from subscriber_series f join series on series.id = f.series_id \
                      where f.subscriber_id = s.id order by series.name) as series \
         from subscribers s \
         where position($1 in lower(s.email)) > 0 \
           and ($2::boolean is null or (s.status = 'confirmed') = $2) \
         order by since desc, s.id limit $3 offset $4",
    )
    .bind(&find)
    .bind(filter.confirmed)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;
    let matching = sqlx::query_scalar(
        "select count(*) from subscribers s \
         where position($1 in lower(s.email)) > 0 \
           and ($2::boolean is null or (s.status = 'confirmed') = $2)",
    )
    .bind(&find)
    .bind(filter.confirmed)
    .fetch_one(pool)
    .await?;

    let digest = crate::infra::digest::load_settings(pool).await?;
    let offered: Option<DigestCadence> = digest.enabled.then_some(digest.cadence);
    let labels: HashMap<String, String> = PgTopicRepository::new(pool.clone())
        .list()
        .await?
        .into_iter()
        .map(|topic| (topic.key.to_string(), topic.label))
        .collect();
    let listed = rows
        .into_iter()
        .map(|row| ListedSubscriber {
            id: row.id,
            confirmed: row.confirmed,
            since: row.since,
            email: row.email,
            gets: SubscriptionChoices {
                all_posts: row.all_posts,
                topics: row
                    .topics
                    .into_iter()
                    .map(|key| labels.get(&key).cloned().unwrap_or(key))
                    .collect(),
                digest: offered.filter(|_| row.digest),
                series: row.series,
            }
            .describe(),
        })
        .collect();
    Ok((listed, matching))
}

/// Takes someone off the list for the owner and erases their address from the send log, as their own unsubscribe does.
/// `false` when they already left.
pub async fn remove(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let left: Option<String> =
        sqlx::query_scalar("delete from subscribers where id = $1 returning email")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;
    if let Some(email) = &left {
        outbox::forget(
            &mut tx,
            outbox::Recipient::Address(email),
            outbox::LIST_EVENTS,
        )
        .await?;
    }
    tx.commit().await?;
    Ok(left.is_some())
}

/// One newsletter that went out, with how far it got.
#[derive(Debug, Clone, PartialEq, Eq, sqlx::FromRow)]
pub struct SentLogEntry {
    pub digest: bool,
    /// The post's title, or the digest's own subject when the owner wrote one.
    pub title: Option<String>,
    /// How many posts a digest listed.
    pub posts: i32,
    pub sent: i64,
    pub failed: i64,
    pub waiting: i64,
    pub queued_at: OffsetDateTime,
}

/// The newest newsletters, each post or digest once per day it was queued: a post published again later reaches only its
/// new readers, and that is a sending of its own.
pub async fn sent_log(pool: &PgPool, limit: i64) -> Result<Vec<SentLogEntry>, AppError> {
    Ok(sqlx::query_as::<_, SentLogEntry>(concat!(
        "select event_type = $2 as digest, \
                max(case when event_type = $2 then payload->'digest'->'note'->>'subject' else ",
        outbox::new_post_title_sql!(),
        " end) as title, \
                coalesce(max(jsonb_array_length(payload->'digest'->'items')), 0) as posts, \
                count(*) filter (where published_at is not null) as sent, \
                count(*) filter (where published_at is null and attempts >= $4) as failed, \
                count(*) filter (where published_at is null and attempts < $4) as waiting, \
                min(created_at) as queued_at \
         from outbox where event_type in ($1, $2) \
         group by event_type, case when event_type = $2 then null else aggregate_id end, date_trunc('day', created_at) \
         order by queued_at desc limit $3"
    ))
    .bind(outbox::NEW_POST)
    .bind(outbox::DIGEST)
    .bind(limit)
    .bind(outbox::MAX_ATTEMPTS)
    .fetch_all(pool)
    .await?)
}
