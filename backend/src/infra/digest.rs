//! The newsletter digest: choosing each subscriber's posts for a period and queueing the emails.
//! Delivery is the outbox's job, as for a new-post email.

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, Month, OffsetDateTime};
use uuid::Uuid;

use crate::app::ports::SiteSettingsRepository;
use crate::domain::{
    DigestCadence, DigestNote, DigestPost, DigestPreferences, DigestSettings, post_path,
};
use crate::error::AppError;
use crate::infra::email_templates::{AlsoNew, DigestItem, DigestMail};
use crate::infra::jobs::{JobRow, counted};
use crate::infra::outbox;
use crate::infra::popular::most_read_posts;
use crate::infra::repo::PgSiteSettingsRepository;

/// A slot is still sent this long after its time, so a restart over the send hour doesn't skip a
/// period. Later than that the period is dropped rather than arriving at a surprising time.
const GRACE: Duration = Duration::hours(6);
const MOST_READ_DAYS: i32 = 30;
const MOST_READ_SHOWN: i64 = 3;
/// What a preview shows when the current period has no posts yet: the latest few, so the owner can
/// still see the layout with real content.
const PREVIEW_FALLBACK_POSTS: i64 = 3;

pub async fn load_settings(pool: &PgPool) -> Result<DigestSettings, AppError> {
    let stored = PgSiteSettingsRepository::new(pool.clone())
        .get(DigestSettings::SETTINGS_KEY)
        .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

pub async fn save_settings(
    pool: &PgPool,
    settings: DigestSettings,
    note: Option<&crate::app::ports::ChangeNote>,
) -> Result<(), AppError> {
    let value = serde_json::to_value(settings)
        .map_err(|err| AppError::Config(format!("could not encode digest settings: {err}")))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put_noted(DigestSettings::SETTINGS_KEY, &value, note)
        .await?;
    Ok(())
}

/// A published post in a digest window, with what selection needs beyond what the email shows.
pub struct WindowPost {
    pub item: DigestItem,
    pub series_slug: Option<String>,
}

type WindowRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    i32,
    Option<String>,
);

fn window_post(row: WindowRow) -> WindowPost {
    let (slug, title, summary, topic, reading_min, series_slug) = row;
    WindowPost {
        item: DigestItem {
            title,
            path: post_path(&slug),
            summary: summary.filter(|s| !s.trim().is_empty()),
            topic,
            reading_min,
        },
        series_slug,
    }
}

/// Posts that went live in `(from, to]` and were meant to be emailed, oldest first so the digest
/// reads in the order they appeared.
async fn posts_between(
    pool: &PgPool,
    from: OffsetDateTime,
    to: OffsetDateTime,
) -> Result<Vec<WindowPost>, AppError> {
    let rows: Vec<WindowRow> = sqlx::query_as(
        "select slug, title, summary, \
           lower(nullif(coalesce(metadata->>'topic', metadata->'tags'->>0), '')), \
           reading_min, (select s.slug from series s where s.id = documents.series_id) \
         from documents \
         where kind = 'post' and status = 'published' \
           and coalesce(metadata->>'notify', 'true') <> 'false' \
           and published_at > $1 and published_at <= $2 \
         order by published_at",
    )
    .bind(from)
    .bind(to)
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(window_post).collect())
}

async fn latest_posts(pool: &PgPool, limit: i64) -> Result<Vec<WindowPost>, AppError> {
    let rows: Vec<WindowRow> = sqlx::query_as(
        "select slug, title, summary, \
           lower(nullif(coalesce(metadata->>'topic', metadata->'tags'->>0), '')), \
           reading_min, (select s.slug from series s where s.id = documents.series_id) \
         from documents where kind = 'post' and status = 'published' \
         order by published_at desc nulls last limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    let mut posts: Vec<WindowPost> = rows.into_iter().map(window_post).collect();
    posts.reverse();
    Ok(posts)
}

/// A confirmed subscriber who chose the digest.
pub struct DigestSubscriber {
    pub email: String,
    pub token: String,
    pub preferences: DigestPreferences,
}

type SubscriberRow = (String, String, bool, Option<Vec<String>>, Vec<String>);

async fn digest_subscribers(pool: &PgPool) -> Result<Vec<DigestSubscriber>, AppError> {
    let rows: Vec<SubscriberRow> = sqlx::query_as(
        "select s.email, s.token, s.all_posts, s.topics, \
           coalesce(array(select se.slug from subscriber_series f \
                          join series se on se.id = f.series_id \
                          where f.subscriber_id = s.id), '{}') \
         from subscribers s where s.status = 'confirmed' and s.digest",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(
            |(email, token, all_posts, topics, followed_series)| DigestSubscriber {
                email,
                token,
                preferences: DigestPreferences {
                    all_posts,
                    topics,
                    followed_series,
                },
            },
        )
        .collect())
}

pub async fn most_read(pool: &PgPool) -> Result<Vec<AlsoNew>, AppError> {
    Ok(most_read_posts(pool, MOST_READ_DAYS, MOST_READ_SHOWN)
        .await?
        .into_iter()
        .map(|post| AlsoNew {
            path: post_path(&post.slug),
            title: post.title,
            topic: post.topic,
        })
        .collect())
}

/// What each digest subscriber gets for these posts. A subscriber none of the posts apply to gets
/// no email: an empty digest is noise.
pub fn digests_for(
    cadence: DigestCadence,
    period_label: &str,
    posts: &[WindowPost],
    most_read: &[AlsoNew],
    subscribers: Vec<DigestSubscriber>,
    note: Option<&DigestNote>,
) -> Vec<(DigestSubscriber, DigestMail)> {
    subscribers
        .into_iter()
        .filter_map(|subscriber| {
            let items: Vec<DigestItem> = posts
                .iter()
                .filter(|post| {
                    subscriber.preferences.wants(&DigestPost {
                        topic: post.item.topic.as_deref(),
                        series_slug: post.series_slug.as_deref(),
                    })
                })
                .map(|post| post.item.clone())
                .collect();
            if items.is_empty() {
                return None;
            }
            let narrowed_to = match subscriber.preferences.topics.as_deref() {
                Some([only]) => Some(only.clone()),
                _ => None,
            };
            let mail = DigestMail {
                cadence,
                period_label: period_label.to_owned(),
                items,
                most_read: most_read.to_vec(),
                topic: narrowed_to,
                note: note.cloned(),
            };
            Some((subscriber, mail))
        })
        .collect()
}

/// `27 Oct – 2 Nov`: the days from `from` to `to`, inclusive.
pub fn period_label(from: OffsetDateTime, to: OffsetDateTime) -> String {
    let day = |at: OffsetDateTime| format!("{} {}", at.day(), month_abbreviation(at.month()));
    format!("{} – {}", day(from), day(to))
}

fn month_abbreviation(month: Month) -> &'static str {
    match month {
        Month::January => "Jan",
        Month::February => "Feb",
        Month::March => "Mar",
        Month::April => "Apr",
        Month::May => "May",
        Month::June => "Jun",
        Month::July => "Jul",
        Month::August => "Aug",
        Month::September => "Sep",
        Month::October => "Oct",
        Month::November => "Nov",
        Month::December => "Dec",
    }
}

/// The note on file and when it went out (`None` while it is still waiting for a digest).
pub struct StoredNote {
    pub note: DigestNote,
    pub sent_at: Option<OffsetDateTime>,
}

pub async fn load_note(pool: &PgPool) -> Result<StoredNote, AppError> {
    let row: Option<(String, String, Option<OffsetDateTime>)> =
        sqlx::query_as("select subject, intro, sent_at from digest_note where only_row")
            .fetch_optional(pool)
            .await?;
    Ok(match row {
        Some((subject, intro, sent_at)) => StoredNote {
            note: DigestNote { subject, intro },
            sent_at,
        },
        None => StoredNote {
            note: DigestNote::default(),
            sent_at: None,
        },
    })
}

/// The note the next digest carries: written, not empty and not yet sent.
pub async fn pending_note(pool: &PgPool) -> Result<Option<DigestNote>, AppError> {
    let stored = load_note(pool).await?;
    Ok((stored.sent_at.is_none() && !stored.note.is_empty()).then_some(stored.note))
}

/// Saves the note as the one for the next digest; new text is unsent even when the old text had gone out.
pub async fn save_note(pool: &PgPool, note: &DigestNote) -> Result<(), AppError> {
    sqlx::query(
        "insert into digest_note (only_row, subject, intro, sent_at, updated_at) \
         values (true, $1, $2, null, now()) \
         on conflict (only_row) do update \
         set subject = excluded.subject, intro = excluded.intro, sent_at = null, updated_at = now()",
    )
    .bind(&note.subject)
    .bind(&note.intro)
    .execute(pool)
    .await?;
    Ok(())
}

/// Marks the note that was queued as sent, in the transaction that queued it. Matching the text keeps a note the owner
/// rewrote a moment ago from being marked sent when it did not go out.
async fn mark_note_sent(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    note: &DigestNote,
) -> Result<(), AppError> {
    sqlx::query(
        "update digest_note set sent_at = now() \
         where only_row and sent_at is null and subject = $1 and intro = $2",
    )
    .bind(&note.subject)
    .bind(&note.intro)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Queues the digest for the latest slot if it is due and hasn't gone out. Called on every worker
/// tick; the slot's row in `digest_issues` is what makes that safe to repeat.
pub async fn send_due(pool: &PgPool, now: OffsetDateTime) -> Result<(), AppError> {
    let settings = load_settings(pool).await?;
    if !settings.enabled {
        return Ok(());
    }
    let slot = settings.cadence.latest_slot(now);
    if now - slot > GRACE {
        return Ok(());
    }
    let already_sent: bool =
        sqlx::query_scalar("select exists(select 1 from digest_issues where slot = $1)")
            .bind(slot)
            .fetch_one(pool)
            .await?;
    if already_sent {
        return Ok(());
    }

    let window_start = settings.cadence.previous_slot(slot);
    let posts = posts_between(pool, window_start, slot).await?;
    let note = pending_note(pool).await?;
    let queued = if posts.is_empty() {
        Vec::new()
    } else {
        digests_for(
            settings.cadence,
            &period_label(window_start, slot - Duration::days(1)),
            &posts,
            &most_read(pool).await?,
            digest_subscribers(pool).await?,
            note.as_ref(),
        )
    };

    let mut tx = pool.begin().await?;
    let claimed = sqlx::query(
        "insert into digest_issues (slot, cadence, post_count, recipients) values ($1, $2, $3, $4) \
         on conflict do nothing",
    )
    .bind(slot)
    .bind(match settings.cadence {
        DigestCadence::Weekly => "weekly",
        DigestCadence::Monthly => "monthly",
    })
    .bind(i32::try_from(posts.len()).unwrap_or(i32::MAX))
    .bind(i32::try_from(queued.len()).unwrap_or(i32::MAX))
    .execute(&mut *tx)
    .await?;
    if claimed.rows_affected() == 0 {
        return Ok(());
    }
    for (subscriber, mail) in &queued {
        outbox::enqueue(
            &mut tx,
            Uuid::now_v7(),
            outbox::DIGEST,
            json!({ "to": subscriber.email, "token": subscriber.token, "digest": mail }),
        )
        .await?;
    }
    if let Some(note) = note.as_ref().filter(|_| !queued.is_empty()) {
        mark_note_sent(&mut tx, note).await?;
    }
    tx.commit().await?;
    tracing::info!(%slot, recipients = queued.len(), "queued the newsletter digest");
    Ok(())
}

/// The digest among the background jobs. `None` while it is off.
pub async fn as_job(pool: &PgPool, now: OffsetDateTime) -> Result<Option<JobRow>, AppError> {
    let settings = load_settings(pool).await?;
    if !settings.enabled {
        return Ok(None);
    }
    let last: Option<OffsetDateTime> =
        sqlx::query_scalar("select max(created_at) from digest_issues")
            .fetch_one(pool)
            .await?;
    let so_far = posts_between(pool, settings.cadence.latest_slot(now), now).await?;
    let runs = match settings.cadence {
        DigestCadence::Weekly => "weekly",
        DigestCadence::Monthly => "monthly",
    };
    Ok(Some(JobRow {
        note: format!("{} so far", counted(so_far.len(), "post", "posts")),
        next_at: Some(settings.cadence.next_slot(now)),
        ..JobRow::own(
            "digest",
            "Newsletter digest",
            runs,
            last.map(|at| (at, None, None)),
        )
    }))
}

/// The digest as the Settings preview shows it: the current period's posts so far plus the
/// previous one, or the latest posts when there are none, with the real most-read list.
pub async fn preview_mail(
    pool: &PgPool,
    cadence: DigestCadence,
    now: OffsetDateTime,
) -> Result<Option<DigestMail>, AppError> {
    let from = cadence.previous_slot(cadence.latest_slot(now));
    let mut posts = posts_between(pool, from, now).await?;
    let (label_from, label_to) = if posts.is_empty() {
        posts = latest_posts(pool, PREVIEW_FALLBACK_POSTS).await?;
        (now - Duration::days(7), now)
    } else {
        (from, now)
    };
    if posts.is_empty() {
        return Ok(None);
    }
    Ok(Some(DigestMail {
        cadence,
        period_label: period_label(label_from, label_to),
        items: posts.into_iter().map(|post| post.item).collect(),
        most_read: most_read(pool).await?,
        topic: None,
        note: pending_note(pool).await?,
    }))
}

/// How the Settings panel summarises the digest: who chose it and what the next one would carry.
pub struct DigestStanding {
    pub subscribers: i64,
    pub posts_since_last_slot: i64,
}

pub async fn standing(
    pool: &PgPool,
    cadence: DigestCadence,
    now: OffsetDateTime,
) -> Result<DigestStanding, AppError> {
    let subscribers = sqlx::query_scalar(
        "select count(*) from subscribers where status = 'confirmed' and digest",
    )
    .fetch_one(pool)
    .await?;
    let posts_since_last_slot = posts_between(pool, cadence.latest_slot(now), now)
        .await?
        .len() as i64;
    Ok(DigestStanding {
        subscribers,
        posts_since_last_slot,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    fn post(title: &str, topic: &str, series: Option<&str>) -> WindowPost {
        WindowPost {
            item: DigestItem {
                title: title.to_owned(),
                path: post_path(title),
                summary: None,
                topic: Some(topic.to_owned()),
                reading_min: 5,
            },
            series_slug: series.map(str::to_owned),
        }
    }

    fn subscriber(topics: Option<&[&str]>) -> DigestSubscriber {
        DigestSubscriber {
            email: "a@example.com".to_owned(),
            token: "t".to_owned(),
            preferences: DigestPreferences {
                all_posts: true,
                topics: topics.map(|t| t.iter().map(|s| (*s).to_owned()).collect()),
                followed_series: Vec::new(),
            },
        }
    }

    #[test]
    fn subscriber_with_no_matching_posts_gets_no_digest() {
        let posts = [post("a", "rust", None)];
        let sent = digests_for(
            DigestCadence::Weekly,
            "x",
            &posts,
            &[],
            vec![subscriber(Some(&["security"]))],
            None,
        );
        assert!(sent.is_empty());
    }

    #[test]
    fn narrowed_subscriber_gets_their_topic_only_and_a_topic_link() {
        let posts = [post("a", "rust", None), post("b", "security", None)];
        let sent = digests_for(
            DigestCadence::Weekly,
            "x",
            &posts,
            &[],
            vec![subscriber(Some(&["rust"]))],
            Some(&DigestNote::parse("Subject", "").unwrap()),
        );
        let (_, mail) = &sent[0];
        assert_eq!(mail.items.len(), 1);
        assert_eq!(mail.items[0].title, "a");
        assert_eq!(mail.topic.as_deref(), Some("rust"));
        assert_eq!(
            mail.note.as_ref().map(|note| note.subject.as_str()),
            Some("Subject")
        );
    }

    #[test]
    fn period_label_names_both_ends() {
        assert_eq!(
            period_label(
                datetime!(2026-10-26 09:00 UTC),
                datetime!(2026-11-01 09:00 UTC)
            ),
            "26 Oct – 1 Nov"
        );
    }
}
