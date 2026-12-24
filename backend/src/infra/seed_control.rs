//! The owner's switch for the built-in sample content (Settings → Sample content).
//!
//! Sample posts, wiki chapters, TIL notes and series carry `origin = 'seed'`; everything
//! the owner writes or edits is `origin = 'owner'`. Hiding the sample removes `seed` rows
//! only, and showing it again re-runs the ordinary seed, which skips any slug the owner
//! already uses. A sample item the owner edited, or one readers reacted to, becomes theirs
//! instead of being removed.

use serde::{Deserialize, Serialize};
use sqlx::{AssertSqlSafe, PgConnection, PgPool};

use crate::app::ports::{ChangeNote, ContentRepository};
use crate::domain::Slug;
use crate::error::AppError;
use crate::infra::agent::journal::commit_noted;
use crate::infra::repo::PgContentRepository;
use crate::infra::{seed, seed_demo};

const SETTINGS_KEY: &str = "dev_seed";

/// Tables that hold fake readers' activity, flagged `is_demo` by the demo seed.
const DEMO_ACTIVITY_TABLES: [&str; 7] = [
    "page_views",
    "page_speed",
    "request_logs",
    "notifications",
    "comments",
    "reactions",
    "discover_question_asks",
];

/// What the owner chose, and what hiding took out of the Home list so showing can put it back.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SeedChoice {
    pub enabled: bool,
    /// False until the owner picks, so Settings can ask once. Behaviour until then is `enabled`.
    pub decided: bool,
    #[serde(default)]
    pub featured_removed: Vec<String>,
}

impl Default for SeedChoice {
    fn default() -> Self {
        Self {
            enabled: true,
            decided: false,
            featured_removed: Vec::new(),
        }
    }
}

/// A sample item that stays because it is no longer purely sample.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct AdoptedDocument {
    pub slug: String,
    pub title: String,
    pub reason: String,
}

/// What hiding the sample content removes, counted before anything changes.
#[derive(Debug, Clone, Default, Serialize)]
pub struct SeedImpact {
    pub posts: i64,
    pub wiki_chapters: i64,
    pub til_notes: i64,
    pub series: i64,
    pub demo_activity_rows: i64,
    pub adopted: Vec<AdoptedDocument>,
    /// Slugs about to be removed, so the caller can drop them from Home's featured list.
    #[serde(skip)]
    pub removed_slugs: Vec<String>,
}

/// The owner's current choice; sample content on and undecided when none is stored.
pub async fn choice(pool: &PgPool) -> Result<SeedChoice, AppError> {
    let stored: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(SETTINGS_KEY)
            .fetch_optional(pool)
            .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

async fn store_choice(conn: &mut PgConnection, choice: &SeedChoice) -> Result<(), AppError> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(SETTINGS_KEY)
    .bind(serde_json::to_value(choice).unwrap_or_default())
    .execute(conn)
    .await?;
    Ok(())
}

/// Brings the database in line with the choice: with sample content on, adds whatever sample is
/// missing (never a slug the owner uses, never something they deleted); with it off, only makes
/// sure Home exists so a fresh install still has a front page.
pub async fn apply_choice(pool: &PgPool) -> Result<(), AppError> {
    if choice(pool).await?.enabled {
        seed::seed_if_empty(pool).await?;
        seed::seed_missing(pool).await?;
        return seed_demo::seed_demo(pool).await;
    }
    let home = Slug::parse("home").expect("home is a valid slug");
    if PgContentRepository::new(pool.clone())
        .get_by_slug(&home)
        .await?
        .is_none()
    {
        seed::seed_landing_page(pool).await?;
    }
    Ok(())
}

/// Records the owner's decision without touching any content. `note` is the assistant's journal row, written in the same
/// transaction.
pub async fn record_choice(
    pool: &PgPool,
    choice: &SeedChoice,
    note: Option<&ChangeNote>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    store_choice(&mut tx, choice).await?;
    commit_noted(tx, note).await
}

/// Marks a document the seed just wrote as sample content. Pages are site furniture
/// (Home, Uses), never sample.
pub async fn mark_document_as_seed(pool: &PgPool, slug: &str) -> Result<(), AppError> {
    sqlx::query(
        "update documents set origin = 'seed' where slug = $1 and kind in ('post', 'wiki', 'til')",
    )
    .bind(slug)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn mark_series_as_seed(pool: &PgPool, slug: &str) -> Result<(), AppError> {
    sqlx::query("update series set origin = 'seed' where slug = $1")
        .bind(slug)
        .execute(pool)
        .await?;
    Ok(())
}

/// Whether the owner already owns this slug, so the seed must leave it alone.
pub async fn is_owned_by_owner(pool: &PgPool, slug: &str) -> Result<bool, AppError> {
    let origin: Option<String> = sqlx::query_scalar("select origin from documents where slug = $1")
        .bind(slug)
        .fetch_optional(pool)
        .await?;
    Ok(origin.as_deref() == Some("owner"))
}

pub async fn document_exists(pool: &PgPool, slug: &str) -> Result<bool, AppError> {
    Ok(
        sqlx::query_scalar("select exists (select 1 from documents where slug = $1)")
            .bind(slug)
            .fetch_one(pool)
            .await?,
    )
}

/// Slugs currently marked as sample, so a pass that rewrites many documents
/// (and so labels them all `owner`) can put the marks back afterwards.
pub async fn seed_slugs(pool: &PgPool) -> Result<Vec<String>, AppError> {
    Ok(
        sqlx::query_scalar("select slug from documents where origin = 'seed'")
            .fetch_all(pool)
            .await?,
    )
}

pub async fn restore_seed_marks(pool: &PgPool, slugs: &[String]) -> Result<(), AppError> {
    sqlx::query("update documents set origin = 'seed' where slug = any($1) and kind in ('post', 'wiki', 'til')")
        .bind(slugs)
        .execute(pool)
        .await?;
    Ok(())
}

/// A seed document with something real attached stays: a reader's comment or like is
/// theirs to keep, whatever the owner decides about the demo around it.
const HAS_READER_ACTIVITY: &str = "(exists (select 1 from comments c where c.document_id = d.id and not c.is_demo) \
     or exists (select 1 from reactions r where r.document_id = d.id and not r.is_demo))";

/// Counts what [`hide`] would remove and lists what it would keep. Changes nothing.
pub async fn preview_hide(pool: &PgPool) -> Result<SeedImpact, AppError> {
    impact(&mut *pool.acquire().await?).await
}

async fn impact(conn: &mut PgConnection) -> Result<SeedImpact, AppError> {
    let adopted: Vec<AdoptedDocument> = sqlx::query_as(AssertSqlSafe(format!(
        "select d.slug, d.title, 'a reader commented or reacted' as reason \
         from documents d where d.origin = 'seed' and {HAS_READER_ACTIVITY} order by d.title"
    )))
    .fetch_all(&mut *conn)
    .await?;
    let removable: Vec<(String, String)> = sqlx::query_as(AssertSqlSafe(format!(
        "select d.slug, d.kind from documents d \
         where d.origin = 'seed' and not {HAS_READER_ACTIVITY}"
    )))
    .fetch_all(&mut *conn)
    .await?;
    let series: i64 = sqlx::query_scalar(
        "select count(*) from series s where s.origin = 'seed' and not exists \
         (select 1 from documents d where d.series_id = s.id and d.origin = 'owner')",
    )
    .fetch_one(&mut *conn)
    .await?;
    let mut demo_activity_rows = 0;
    for table in DEMO_ACTIVITY_TABLES {
        let rows: i64 = sqlx::query_scalar(AssertSqlSafe(format!(
            "select count(*) from {table} where is_demo"
        )))
        .fetch_one(&mut *conn)
        .await?;
        demo_activity_rows += rows;
    }
    let count_of = |kind: &str| removable.iter().filter(|(_, k)| k == kind).count() as i64;
    Ok(SeedImpact {
        posts: count_of("post"),
        wiki_chapters: count_of("wiki"),
        til_notes: count_of("til"),
        series,
        demo_activity_rows,
        adopted,
        removed_slugs: removable.into_iter().map(|(slug, _)| slug).collect(),
    })
}

/// Removes the sample content in one transaction and remembers the choice. Anything the
/// owner wrote, edited or got a reader reaction on is kept.
pub async fn hide(pool: &PgPool, note: Option<&ChangeNote>) -> Result<SeedImpact, AppError> {
    let mut tx = pool.begin().await?;
    let summary = impact(&mut tx).await?;

    sqlx::query(AssertSqlSafe(format!(
        "update documents d set origin = 'owner' where d.origin = 'seed' and {HAS_READER_ACTIVITY}"
    )))
    .execute(&mut *tx)
    .await?;
    // A series that still holds an article of the owner's is theirs now.
    sqlx::query(
        "update series s set origin = 'owner' where s.origin = 'seed' and exists \
         (select 1 from documents d where d.series_id = s.id and d.origin = 'owner')",
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "update topics set start_here = array(select slug from unnest(start_here) as slug \
         where slug not in (select slug from documents where origin = 'seed'))",
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query("delete from documents where origin = 'seed'")
        .execute(&mut *tx)
        .await?;
    sqlx::query("delete from series where origin = 'seed'")
        .execute(&mut *tx)
        .await?;
    for table in DEMO_ACTIVITY_TABLES {
        sqlx::query(AssertSqlSafe(format!("delete from {table} where is_demo")))
            .execute(&mut *tx)
            .await?;
    }
    // Forget what the seed has written, so showing it again re-creates it. Slugs that still
    // exist (kept items, Home) stay recorded: the seed must not claim them again.
    sqlx::query(
        "delete from seeded_items where key like 'demo:%' \
         or (key like 'document:%' and substr(key, 10) not in (select slug from documents)) \
         or (key like 'glyph:%' and substr(key, 7) not in (select slug from documents)) \
         or (key like 'cover:%' and substr(key, 7) not in (select slug from documents)) \
         or (key like 'series:%' and substr(key, 8) not in (select slug from series))",
    )
    .execute(&mut *tx)
    .await?;
    let mut current = choice_in(&mut tx).await?;
    current.enabled = false;
    current.decided = true;
    store_choice(&mut tx, &current).await?;
    commit_noted(tx, note).await?;
    Ok(summary)
}

async fn choice_in(conn: &mut PgConnection) -> Result<SeedChoice, AppError> {
    let stored: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(SETTINGS_KEY)
            .fetch_optional(conn)
            .await?;
    Ok(stored
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

/// How much of the site is sample content right now, for Settings.
#[derive(Debug, Serialize)]
pub struct SeedOverview {
    #[serde(flatten)]
    pub choice: SeedChoice,
    pub sample_documents: i64,
    pub owner_documents: i64,
}

pub async fn overview(pool: &PgPool) -> Result<SeedOverview, AppError> {
    let (sample_documents, owner_documents): (i64, i64) = sqlx::query_as(
        "select count(*) filter (where origin = 'seed'), \
                count(*) filter (where origin = 'owner' and kind in ('post', 'wiki', 'til')) \
         from documents",
    )
    .fetch_one(pool)
    .await?;
    Ok(SeedOverview {
        choice: choice(pool).await?,
        sample_documents,
        owner_documents,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_unset_choice_keeps_todays_behaviour_and_asks_once() {
        let unset = SeedChoice::default();
        assert!(unset.enabled);
        assert!(!unset.decided);
    }

    #[test]
    fn a_stored_choice_without_the_restore_list_still_reads() {
        let stored: SeedChoice =
            serde_json::from_value(serde_json::json!({ "enabled": false, "decided": true }))
                .unwrap();
        assert!(!stored.enabled);
        assert!(stored.featured_removed.is_empty());
    }
}
