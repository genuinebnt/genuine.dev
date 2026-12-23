//! What the ⌘K type-ahead searches in the browser, kept until a published document changes.
//!
//! Every visit asks for it, and making it reads and parses the HTML of every published page to find the headings.

use std::sync::Arc;
use std::time::Duration;

use moka::future::Cache;
use serde::Serialize;
use sqlx::PgPool;

use crate::domain::{Kind, plain_summary, public_path};
use crate::error::AppError;
use crate::infra::cache::CacheMemory;
use crate::infra::search::{self, IndexEntry};

/// Room for several versions of a large site's index. A heavier one is made each time it is asked for.
const KEPT_BYTES: u64 = 4 * 1024 * 1024;
const KEPT_FOR: Duration = Duration::from_secs(6 * 60 * 60);

/// One published document as the type-ahead index carries it.
#[derive(Debug, Serialize)]
pub struct IndexDocument {
    pub slug: String,
    pub kind: String,
    pub href: String,
    pub title: String,
    pub summary: Option<String>,
    pub reading_min: i32,
    pub date: Option<String>,
    pub topic: Option<String>,
    pub tags: Vec<String>,
    pub series: Option<String>,
    /// Text of the page's `h2`/`h3` headings, so a typeahead can find a section by name.
    pub headings: Vec<String>,
}

impl IndexDocument {
    /// `None` for a page of another kind or without a public address.
    fn from_entry(entry: IndexEntry) -> Option<Self> {
        let kind = Kind::parse(&entry.kind)?;
        let tags = entry
            .metadata
            .get("tags")
            .and_then(|tags| tags.as_array())
            .map_or_else(Vec::new, |tags| {
                tags.iter()
                    .filter_map(|tag| tag.as_str().map(str::to_owned))
                    .collect()
            });
        Some(Self {
            href: public_path(kind, &entry.slug, &entry.metadata)?,
            topic: entry
                .metadata
                .get("topic")
                .and_then(|topic| topic.as_str())
                .map(str::to_owned),
            tags,
            kind: entry.kind,
            slug: entry.slug,
            title: entry.title,
            summary: entry.summary.map(plain_summary),
            reading_min: entry.reading_min,
            date: entry.published_at.map(|at| at.date().to_string()),
            series: entry.series_name,
            headings: crate::infra::outline::headings(&entry.body_html)
                .into_iter()
                .map(|heading| heading.text)
                .collect(),
        })
    }

    /// Its texts, which are most of it, and a flat amount for the rest.
    fn weight(&self) -> usize {
        let lists = self.tags.iter().chain(&self.headings);
        256 + self.slug.len()
            + self.href.len()
            + self.title.len()
            + self.summary.as_ref().map_or(0, String::len)
            + lists.map(|text| 24 + text.len()).sum::<usize>()
    }
}

/// The index of the published documents, made once for each version of them.
#[derive(Clone)]
pub struct KeptSearchIndex {
    by_version: Cache<String, Arc<Vec<IndexDocument>>>,
}

impl Default for KeptSearchIndex {
    fn default() -> Self {
        Self {
            by_version: Cache::builder()
                .max_capacity(KEPT_BYTES)
                .weigher(|_, documents: &Arc<Vec<IndexDocument>>| {
                    let weight = documents.iter().map(IndexDocument::weight).sum::<usize>();
                    u32::try_from(weight).unwrap_or(u32::MAX)
                })
                .time_to_live(KEPT_FOR)
                .build(),
        }
    }
}

impl KeptSearchIndex {
    /// What the kept versions weigh together, and what they may.
    pub fn memory(&self) -> CacheMemory {
        CacheMemory {
            bytes: self.by_version.weighted_size(),
            limit: KEPT_BYTES,
        }
    }

    /// Every published document, newest first, as it is now. Readers who ask while it is being made wait for that one.
    pub async fn documents(&self, pool: &PgPool) -> Result<Arc<Vec<IndexDocument>>, AppError> {
        let version = search::published_version(pool).await?;
        let made = async {
            let entries = search::index_entries(pool).await?;
            // Parsing every page's HTML is CPU work; keep it off the async workers.
            let documents = tokio::task::spawn_blocking(move || {
                entries
                    .into_iter()
                    .filter_map(IndexDocument::from_entry)
                    .collect()
            })
            .await
            .map_err(std::io::Error::other)?;
            Ok::<_, AppError>(Arc::new(documents))
        };
        self.by_version
            .try_get_with(version, made)
            .await
            .map_err(|error| AppError::Io(std::io::Error::other(error)))
    }
}
