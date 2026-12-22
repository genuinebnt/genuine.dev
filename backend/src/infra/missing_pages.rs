//! Addresses under the writing path that readers open and nothing answers (Settings → Redirects, and the insight).

use sqlx::PgPool;
use time::OffsetDateTime;

use crate::domain::closest_page::closest_page;
use crate::domain::{Kind, WRITING_PATH, public_path};
use crate::error::AppError;
use crate::infra::analytics::is_search_engine;

/// An address no post lives at and no redirect covers, which readers still opened.
#[derive(Debug, Clone, PartialEq, Eq, sqlx::FromRow)]
pub struct MissingPage {
    pub path: String,
    pub views: i64,
    /// The host most of them came from; none when most brought no referrer.
    pub from_host: Option<String>,
}

impl MissingPage {
    /// Where most of them came from, in the owner's words: a host, "search", or nothing.
    pub fn mostly_from(&self) -> Option<&str> {
        let host = self.from_host.as_deref()?;
        Some(if is_search_engine(host) {
            "search"
        } else {
            host
        })
    }
}

/// A page a missing address can point to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LivePage {
    pub path: String,
    pub title: String,
}

/// The most opened first. Demo rows and what the owner ignored are left out.
pub async fn missing_since(
    pool: &PgPool,
    since: OffsetDateTime,
    min_views: i64,
    limit: i64,
) -> Result<Vec<MissingPage>, AppError> {
    Ok(sqlx::query_as(
        "select v.path, count(*)::int8 as views, \
                nullif(mode() within group (order by coalesce(v.referrer_host, '')), '') as from_host \
         from page_views v \
         where v.occurred_at >= $1 and not v.is_demo and v.path like $2 || '/_%' \
           and not exists (select 1 from documents d where v.path = $2 || '/' || d.slug) \
           and not exists (select 1 from redirects r where r.from_path = v.path) \
           and not exists (select 1 from ignored_missing_pages i where i.path = v.path) \
         group by v.path having count(*) >= $3 order by 2 desc, 1 limit $4",
    )
    .bind(since)
    .bind(WRITING_PATH)
    .bind(min_views)
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// Every page a reader can open now, by title.
pub async fn live_pages(pool: &PgPool) -> Result<Vec<LivePage>, AppError> {
    let rows: Vec<(String, String, String, serde_json::Value)> = sqlx::query_as(
        "select slug, kind, title, metadata from documents where status = 'published' order by lower(title)",
    )
    .fetch_all(pool)
    .await?;
    let mut pages = Vec::with_capacity(rows.len());
    for (slug, kind, title, metadata) in rows {
        if let Some(path) = Kind::parse(&kind).and_then(|kind| public_path(kind, &slug, &metadata))
        {
            pages.push(LivePage { path, title });
        }
    }
    Ok(pages)
}

/// The live page `missing` most likely meant.
pub fn suggestion<'a>(missing: &MissingPage, live: &'a [LivePage]) -> Option<&'a str> {
    closest_page(&missing.path, live.iter().map(|page| page.path.as_str()))
}

/// Hides an address for good, or shows it again.
pub async fn set_ignored(pool: &PgPool, path: &str, ignored: bool) -> Result<(), AppError> {
    let change = if ignored {
        "insert into ignored_missing_pages (path) values ($1) on conflict do nothing"
    } else {
        "delete from ignored_missing_pages where path = $1"
    };
    sqlx::query(change).bind(path).execute(pool).await?;
    Ok(())
}
