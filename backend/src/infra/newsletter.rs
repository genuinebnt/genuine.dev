//! The newsletter's sending side: what a new-post email says, and queueing it for
//! the subscribers who get that post's topic. Delivery itself is the outbox's job.

use std::collections::HashSet;

use serde_json::json;
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

use crate::app::ports::{SiteSettingsRepository, SubscriberRepository};
use crate::domain::{SiteProfile, emails_subscribers, post_path};
use crate::error::AppError;
use crate::infra::email_templates::{AlsoNew, NewPostMail, SeriesPart, Site};
use crate::infra::outbox;
use crate::infra::repo::PgSiteSettingsRepository;
use crate::infra::subscribers::PgSubscriberRepository;

/// "Also new" looks back this far for other posts.
const ALSO_NEW_DAYS: i32 = 30;
const ALSO_NEW_LIMIT: i64 = 2;

/// A post's topic: its `topic`, else its first tag, the same rule the frontend uses.
/// A macro so the queries stay static strings.
macro_rules! topic_sql {
    () => {
        "lower(nullif(coalesce(metadata->>'topic', metadata->'tags'->>0), ''))"
    };
}

async fn profile(pool: &PgPool) -> Result<SiteProfile, AppError> {
    let stored = PgSiteSettingsRepository::new(pool.clone())
        .get(SiteProfile::SETTINGS_KEY)
        .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

/// The site the emails come from: the owner's brand at the deployed address.
pub async fn site(pool: &PgPool) -> Result<Site, AppError> {
    Ok(Site {
        name: profile(pool).await?.brand,
        base_url: crate::config::site_url().trim_end_matches('/').to_owned(),
    })
}

type PostRow = (
    String,
    Option<String>,
    i32,
    Option<String>,
    Option<String>,
    Option<String>,
);

/// The new-post email's content for a published post, or `None` if `slug` isn't one.
pub async fn post_mail(pool: &PgPool, slug: &str) -> Result<Option<NewPostMail>, AppError> {
    let row: Option<PostRow> = sqlx::query_as(concat!(
        "select title, summary, reading_min, ",
        topic_sql!(),
        ", metadata->'series'->>'name', metadata->'series'->>'part' \
         from documents where slug = $1 and kind = 'post' and status = 'published'"
    ))
    .bind(slug)
    .fetch_optional(pool)
    .await?;
    let Some((title, summary, reading_min, topic, series_name, series_part)) = row else {
        return Ok(None);
    };

    let series = match (series_name, series_part.and_then(|p| p.parse::<i64>().ok())) {
        (Some(name), Some(part)) => {
            let of: i64 = sqlx::query_scalar(
                "select count(*) from documents \
                 where kind = 'post' and status = 'published' and metadata->'series'->>'name' = $1",
            )
            .bind(&name)
            .fetch_one(pool)
            .await?;
            Some(SeriesPart {
                part,
                of: of.max(part),
            })
        }
        _ => None,
    };

    let also_new: Vec<(String, String, Option<String>)> = sqlx::query_as(concat!(
        "select title, slug, ",
        topic_sql!(),
        " from documents \
         where kind = 'post' and status = 'published' and slug <> $1 \
           and published_at > now() - make_interval(days => $2) \
         order by published_at desc limit $3"
    ))
    .bind(slug)
    .bind(ALSO_NEW_DAYS)
    .bind(ALSO_NEW_LIMIT)
    .fetch_all(pool)
    .await?;

    let digest = crate::infra::digest::load_settings(pool).await?;
    Ok(Some(NewPostMail {
        digest_offered: digest.enabled.then_some(digest.cadence),
        title,
        summary: summary.filter(|s| !s.trim().is_empty()),
        path: post_path(slug),
        topic,
        reading_min,
        series,
        comments_on: profile(pool).await?.comments_enabled,
        also_new: also_new
            .into_iter()
            .map(|(title, slug, topic)| AlsoNew {
                title,
                path: post_path(&slug),
                topic,
            })
            .collect(),
    }))
}

/// The most recently published post, for the Settings preview.
pub async fn latest_post_slug(pool: &PgPool) -> Result<Option<String>, AppError> {
    Ok(sqlx::query_scalar(
        "select slug from documents where kind = 'post' and status = 'published' \
         order by published_at desc nulls last limit 1",
    )
    .fetch_optional(pool)
    .await?)
}

/// Queues the new-post email for every confirmed subscriber who gets this post's
/// topic and was not mailed this post before: one outbox row each, in one transaction,
/// so the worker delivers and retries each independently. A post that goes back to
/// draft and out again therefore reaches only those who joined in between. Called after the publish has committed, so a
/// failure here is logged rather than undoing the publish.
pub async fn enqueue_new_post(pool: &PgPool, slug: &str) {
    if let Err(err) = try_enqueue_new_post(pool, slug).await {
        tracing::error!(slug, "could not queue new-post notifications: {err}");
    }
}

async fn try_enqueue_new_post(pool: &PgPool, slug: &str) -> Result<(), AppError> {
    let Some(post) = post_mail(pool, slug).await? else {
        return Ok(());
    };
    let mut subscribers = PgSubscriberRepository::new(pool.clone())
        .recipients_for(slug, post.topic.as_deref(), post.digest_offered.is_some())
        .await?;
    let mut tx = pool.begin().await?;
    // Locking the post makes two publishes at once take turns, so the second sees who the first queued.
    let post_id: Uuid = sqlx::query_scalar("select id from documents where slug = $1 for update")
        .bind(slug)
        .fetch_one(&mut *tx)
        .await?;
    let mailed = already_mailed(&mut tx, post_id, slug).await?;
    subscribers.retain(|subscriber| !mailed.contains(&subscriber.email));
    if subscribers.is_empty() {
        return Ok(());
    }
    for subscriber in &subscribers {
        outbox::enqueue(
            &mut tx,
            post_id,
            outbox::NEW_POST,
            json!({ "to": subscriber.email, "token": subscriber.token, "post": post }),
        )
        .await?;
    }
    tx.commit().await?;
    tracing::info!(
        slug,
        count = subscribers.len(),
        "queued new-post notifications"
    );
    Ok(())
}

/// Who publishing these documents now would tell, for the question the owner answers before it happens.
#[derive(Debug, Default, PartialEq, Eq, serde::Serialize)]
pub struct Audience {
    /// Readers who would get at least one email.
    pub readers: usize,
    /// Readers who chose the digest and would find at least one of the posts in the next one.
    pub digest_readers: usize,
    /// Readers left out of `readers` because every one of these posts they would get was emailed to them before.
    pub emailed_before: usize,
    /// Posts whose own "Email subscribers" switch is off.
    pub switched_off: usize,
}

/// Counts [`Audience`] with the same rules [`enqueue_new_post`] sends by.
pub async fn audience(pool: &PgPool, slugs: &[String]) -> Result<Audience, AppError> {
    let posts: Vec<(Uuid, String, Option<String>, serde_json::Value)> = sqlx::query_as(concat!(
        "select id, slug, ",
        topic_sql!(),
        ", metadata from documents where kind = 'post' and slug = any($1)"
    ))
    .bind(slugs)
    .fetch_all(pool)
    .await?;
    let digest_offered = crate::infra::digest::load_settings(pool).await?.enabled;
    let repository = PgSubscriberRepository::new(pool.clone());
    let mut conn = pool.acquire().await?;
    let (mut readers, mut digest_readers, mut had_it) =
        (HashSet::new(), HashSet::new(), HashSet::new());
    let mut switched_off = 0;
    for (id, slug, topic, metadata) in posts {
        if !emails_subscribers(&metadata) {
            switched_off += 1;
            continue;
        }
        let mailed = already_mailed(&mut conn, id, &slug).await?;
        let everyone = repository
            .recipients_for(&slug, topic.as_deref(), false)
            .await?;
        let by_post: HashSet<String> = repository
            .recipients_for(&slug, topic.as_deref(), digest_offered)
            .await?
            .into_iter()
            .map(|subscriber| subscriber.email)
            .collect();
        for subscriber in everyone {
            let kept = if !by_post.contains(&subscriber.email) {
                &mut digest_readers
            } else if mailed.contains(&subscriber.email) {
                &mut had_it
            } else {
                &mut readers
            };
            kept.insert(subscriber.email);
        }
    }
    Ok(Audience {
        emailed_before: had_it.difference(&readers).count(),
        readers: readers.len(),
        digest_readers: digest_readers.len(),
        switched_off,
    })
}

/// The addresses this post's email was already queued for. Rows from before the post's id was kept on them are matched by
/// slug, unless that id is another post's: a slug can be given to a new post once its first one was renamed.
async fn already_mailed(
    conn: &mut PgConnection,
    post_id: Uuid,
    slug: &str,
) -> Result<HashSet<String>, AppError> {
    let addresses: Vec<String> = sqlx::query_scalar(concat!(
        "select distinct payload->>'to' from outbox \
         where event_type = $1 and payload->>'to' is not null and (aggregate_id = $2 or (",
        outbox::new_post_slug_sql!(),
        " = $3 and not exists (select 1 from documents where documents.id = outbox.aggregate_id)))"
    ))
    .bind(outbox::NEW_POST)
    .bind(post_id)
    .bind(slug)
    .fetch_all(conn)
    .await?;
    Ok(addresses.into_iter().collect())
}

/// One new-post email that went out, as the public archive lists it.
#[derive(sqlx::FromRow)]
pub struct SentIssue {
    pub number: i64,
    pub slug: String,
    pub title: String,
    pub reading_min: i32,
    pub sent_at: time::OffsetDateTime,
}

/// Every new-post email sent, newest first, whose post is still published. An issue's number is its
/// place among all emails ever queued, counted before the filter, so deleting or unpublishing a post
/// leaves a gap rather than renumbering the issues after it.
pub async fn sent_issues(pool: &PgPool) -> Result<Vec<SentIssue>, AppError> {
    let issues = sqlx::query_as::<_, SentIssue>(concat!(
        "with issues as ( select ",
        outbox::new_post_slug_sql!(),
        " as slug, min(created_at) as sent_at, row_number() over (order by min(created_at), ",
        outbox::new_post_slug_sql!(),
        ") as number from outbox where event_type = $1 group by ",
        outbox::new_post_slug_sql!(),
        " ) \
         select issues.number, issues.slug, documents.title, documents.reading_min, issues.sent_at \
         from issues join documents on documents.slug = issues.slug \
         where documents.status = 'published' and documents.kind = 'post' \
         order by issues.number desc"
    ))
    .bind(outbox::NEW_POST)
    .fetch_all(pool)
    .await?;
    Ok(issues)
}
