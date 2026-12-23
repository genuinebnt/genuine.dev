//! In-process read-through cache in front of `ContentRepository`'s public
//! read paths (moka) — these back every visitor-facing page view, and
//! content changes rarely relative to how often it's read. See
//! `ContentRepository`'s own doc comment: it's explicitly meant to be
//! swappable for exactly this ("read replica / cache").
//!
//! Single-instance, in-process only (no Redis/shared tier) — this backend
//! runs as one process, so an in-process cache captures the win without a
//! second service to operate. Revisit if this ever runs as multiple replicas.

use std::sync::Arc;
use std::time::Duration;

use moka::future::Cache;
use serde_json::Value as JsonValue;
use tokio::sync::Notify;
use uuid::Uuid;

use crate::app::ports::{ChangeNote, ContentRepository, DueScheduledPost, SiteSettingsRepository};
use crate::domain::{Document, DocumentVersion, Slug};
use crate::error::AppError;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};

/// The one cache-wrapped `ContentRepository` every handler and background
/// worker shares — constructing a fresh `moka` cache per caller would cache
/// nothing across calls, defeating the point. Defined here (not in `api::state`,
/// where it's consumed) so `infra::scheduler` can depend on it too without
/// an `infra → api` layering violation.
pub type SharedContentRepo = Arc<CachedContentRepository<PgContentRepository>>;

/// Belt-and-suspenders, not the only thing standing between a save and a
/// fresh page view — writes proactively invalidate (see `invalidate_all`).
/// Short enough that a missed invalidation call site self-heals quickly.
const TTL: Duration = Duration::from_secs(300);

/// What each cache may weigh, in an API held to 256 MB (docs/perf/agent-capacity.md). A listing past its budget is read from
/// the database each time: a very large site gets slower, it does not run out of memory.
const PAGES_BYTES: u64 = 16 * 1024 * 1024;
const POSTS_BYTES: u64 = 24 * 1024 * 1024;
const LISTS_BYTES: u64 = 8 * 1024 * 1024;

/// What a kept document weighs: its texts, which are nearly all of it, and a flat amount for the rest.
fn weight(doc: &Document) -> usize {
    1024 + doc.body_markdown.len() + doc.body_html.len()
}

fn weight_of_all(docs: &[Document]) -> u32 {
    u32::try_from(docs.iter().map(weight).sum::<usize>()).unwrap_or(u32::MAX)
}

/// What a cache holds, by its own count.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CacheMemory {
    pub bytes: u64,
    pub limit: u64,
}

/// Wraps any `ContentRepository` with a cache in front of the read methods
/// that actually see repeat traffic from public pages. Admin-only reads
/// (`list_all`, `get_by_slug` — drafts included, used by the editor) pass
/// straight through: the owner editing their own content should never see a
/// stale read of it, and those paths aren't hit anywhere near often enough to
/// need caching anyway.
pub struct CachedContentRepository<R> {
    inner: R,
    by_slug: Cache<String, Option<Document>>,
    published_posts: Cache<(), Vec<Document>>,
    published_by_kind: Cache<String, Vec<Document>>,
    changed: Arc<Notify>,
}

impl<R: ContentRepository> CachedContentRepository<R> {
    pub fn new(inner: R) -> Self {
        Self {
            inner,
            by_slug: Cache::builder()
                .max_capacity(PAGES_BYTES)
                // An address nothing is published at is kept too, so its answer weighs what its name does.
                .weigher(|slug: &String, doc: &Option<Document>| {
                    let weight = slug.len() + 128 + doc.as_ref().map_or(0, weight);
                    u32::try_from(weight).unwrap_or(u32::MAX)
                })
                .time_to_live(TTL)
                .build(),
            published_posts: Cache::builder()
                .max_capacity(POSTS_BYTES)
                .weigher(|(), docs: &Vec<Document>| weight_of_all(docs))
                .time_to_live(TTL)
                .build(),
            published_by_kind: Cache::builder()
                .max_capacity(LISTS_BYTES)
                .weigher(|_, docs: &Vec<Document>| weight_of_all(docs))
                .time_to_live(TTL)
                .build(),
            changed: Arc::new(Notify::new()),
        }
    }

    /// Wakes whoever mirrors content elsewhere (the GitHub publish worker). Fires on every
    /// write, including the scheduler's, because every one of them calls `invalidate_all`.
    pub fn change_signal(&self) -> Arc<Notify> {
        self.changed.clone()
    }

    /// What the kept documents weigh together, and what they may.
    pub fn memory(&self) -> CacheMemory {
        CacheMemory {
            bytes: self.by_slug.weighted_size()
                + self.published_posts.weighted_size()
                + self.published_by_kind.weighted_size(),
            limit: PAGES_BYTES + POSTS_BYTES + LISTS_BYTES,
        }
    }

    /// Drops every cached entry. Called after any write, rather than only
    /// invalidating the affected slug/kind: a single document's fields feed
    /// multiple cached shapes at once (its own slug lookup, the kind-listing
    /// it belongs to, and indirectly prev/next/related neighbors computed
    /// from those lists) — targeted invalidation would have to reason about
    /// all of them correctly every time a new read path is added, and get it
    /// subtly wrong exactly once to leak stale content. The whole cache is
    /// small and cheap to repopulate on the next request either way.
    ///
    /// Public (not just called internally from `create`/`upsert`/`delete`):
    /// the scheduled-publish worker updates `documents` directly via raw SQL
    /// rather than through this trait, so it needs to signal "something
    /// changed" explicitly rather than going through a write method here.
    pub async fn invalidate_all(&self) {
        self.changed.notify_one();
        self.by_slug.invalidate_all();
        self.published_posts.invalidate_all();
        self.published_by_kind.invalidate_all();
        // Moka's `invalidate_all` marks entries for lazy removal rather than
        // clearing synchronously; run pending tasks so a read that lands
        // immediately after a write can't still observe a stale hit.
        self.by_slug.run_pending_tasks().await;
        self.published_posts.run_pending_tasks().await;
        self.published_by_kind.run_pending_tasks().await;
    }
}

impl<R: ContentRepository> ContentRepository for CachedContentRepository<R> {
    async fn create(&self, doc: &Document) -> Result<(), AppError> {
        self.inner.create(doc).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
        self.inner.upsert(doc).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn upsert_expecting(
        &self,
        doc: &Document,
        expected: DocumentVersion,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        self.inner.upsert_expecting(doc, expected, note).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn upsert_noted(&self, doc: &Document, note: &ChangeNote) -> Result<(), AppError> {
        self.inner.upsert_noted(doc, note).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn put_back(&self, doc: &Document, note: Option<&ChangeNote>) -> Result<(), AppError> {
        self.inner.put_back(doc, note).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn delete(&self, slug: &Slug) -> Result<(), AppError> {
        self.inner.delete(slug).await?;
        self.invalidate_all().await;
        Ok(())
    }

    async fn move_to_trash(
        &self,
        slug: &Slug,
        note: Option<&ChangeNote>,
    ) -> Result<Option<Uuid>, AppError> {
        let entry = self.inner.move_to_trash(slug, note).await?;
        self.invalidate_all().await;
        Ok(entry)
    }

    async fn list_all(&self) -> Result<Vec<Document>, AppError> {
        self.inner.list_all().await
    }

    async fn get_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
        self.inner.get_by_slug(slug).await
    }

    async fn get_published_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
        if let Some(hit) = self.by_slug.get(slug.as_str()).await {
            return Ok(hit);
        }
        let doc = self.inner.get_published_by_slug(slug).await?;
        self.by_slug
            .insert(slug.as_str().to_owned(), doc.clone())
            .await;
        Ok(doc)
    }

    async fn list_published_posts(&self) -> Result<Vec<Document>, AppError> {
        if let Some(hit) = self.published_posts.get(&()).await {
            return Ok(hit);
        }
        let docs = self.inner.list_published_posts().await?;
        self.published_posts.insert((), docs.clone()).await;
        Ok(docs)
    }

    async fn list_recent_published_posts(&self, limit: i64) -> Result<Vec<Document>, AppError> {
        // Only ever called with a small, tool-driven limit (the Cmd+K chat
        // agent's "list recent posts" tool) — not a repeat-traffic visitor
        // path, so it isn't worth a per-limit cache key.
        self.inner.list_recent_published_posts(limit).await
    }

    async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError> {
        if let Some(hit) = self.published_by_kind.get(kind).await {
            return Ok(hit);
        }
        let docs = self.inner.list_published_by_kind(kind).await?;
        self.published_by_kind
            .insert(kind.to_owned(), docs.clone())
            .await;
        Ok(docs)
    }

    async fn search_published(&self, query: &str) -> Result<Vec<Document>, AppError> {
        // Unbounded key space (arbitrary search text) with low reuse per
        // query — a cache here would mostly just hold one-hit entries.
        self.inner.search_published(query).await
    }

    async fn count(&self) -> Result<i64, AppError> {
        self.inner.count().await
    }

    async fn list_due_scheduled_posts(&self) -> Result<Vec<DueScheduledPost>, AppError> {
        // The scheduler's own poll interval already bounds how often this
        // runs; caching a "due now" query would risk delaying a publish
        // past its scheduled time for no real benefit.
        self.inner.list_due_scheduled_posts().await
    }
}

/// The one cache-wrapped `SiteSettingsRepository` every handler shares. Same
/// reasoning as `SharedContentRepo`: `site_theme`/`site_layout`/
/// `site_fonts` are all read on effectively every page render
/// (the root layout fetches them before first paint) and change only
/// when the owner edits settings — a cold Postgres round trip per key, per
/// request, for data that's cheap to keep warm in-process.
pub type SharedSiteSettingsRepo = Arc<CachedSiteSettingsRepository<PgSiteSettingsRepository>>;

/// Wraps any `SiteSettingsRepository` with a per-key cache. Unlike content's
/// `invalidate_all` (where one document's fields feed several derived
/// listings), site-settings keys are genuinely independent of each other —
/// a `put("site_fonts", ..)` can't make `"site_theme"`'s cached value stale,
/// so `put` only ever invalidates the one key it wrote.
pub struct CachedSiteSettingsRepository<R> {
    inner: R,
    by_key: Cache<String, Option<JsonValue>>,
}

impl<R: SiteSettingsRepository> CachedSiteSettingsRepository<R> {
    pub fn new(inner: R) -> Self {
        Self {
            inner,
            // A handful of well-known keys (theme, fonts, custom themes, …) —
            // generous headroom, not a real memory concern.
            by_key: Cache::builder().max_capacity(200).time_to_live(TTL).build(),
        }
    }
}

impl<R: SiteSettingsRepository> SiteSettingsRepository for CachedSiteSettingsRepository<R> {
    async fn get(&self, key: &str) -> Result<Option<JsonValue>, AppError> {
        if let Some(hit) = self.by_key.get(key).await {
            return Ok(hit);
        }
        let value = self.inner.get(key).await?;
        self.by_key.insert(key.to_owned(), value.clone()).await;
        Ok(value)
    }

    async fn put_noted(
        &self,
        key: &str,
        value: &JsonValue,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        self.inner.put_noted(key, value, note).await?;
        self.by_key.invalidate(key).await;
        // Same reasoning as content's `invalidate_all`: a write landing just
        // after this returns must not still observe the pre-invalidation
        // cached value.
        self.by_key.run_pending_tasks().await;
        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<(), AppError> {
        self.inner.delete(key).await?;
        self.by_key.invalidate(key).await;
        self.by_key.run_pending_tasks().await;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Records how many times each method was actually called on the inner
    /// repository, so tests can assert a cache hit skipped it entirely.
    struct CountingFake {
        docs: Mutex<Vec<Document>>,
        get_published_by_slug_calls: AtomicUsize,
        list_published_posts_calls: AtomicUsize,
        list_published_by_kind_calls: AtomicUsize,
    }

    impl CountingFake {
        fn new(docs: Vec<Document>) -> Self {
            Self {
                docs: Mutex::new(docs),
                get_published_by_slug_calls: AtomicUsize::new(0),
                list_published_posts_calls: AtomicUsize::new(0),
                list_published_by_kind_calls: AtomicUsize::new(0),
            }
        }
    }

    impl ContentRepository for CountingFake {
        async fn create(&self, doc: &Document) -> Result<(), AppError> {
            self.docs.lock().expect("lock poisoned").push(doc.clone());
            Ok(())
        }

        async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
            let mut docs = self.docs.lock().expect("lock poisoned");
            docs.retain(|d| d.slug != doc.slug);
            docs.push(doc.clone());
            Ok(())
        }

        async fn upsert_expecting(
            &self,
            doc: &Document,
            _expected: crate::domain::DocumentVersion,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn upsert_noted(
            &self,
            doc: &Document,
            _note: &crate::app::ports::ChangeNote,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn put_back(
            &self,
            doc: &Document,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn move_to_trash(
            &self,
            slug: &Slug,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<Option<Uuid>, AppError> {
            self.delete(slug).await.map(|()| None)
        }

        async fn delete(&self, slug: &Slug) -> Result<(), AppError> {
            self.docs
                .lock()
                .expect("lock poisoned")
                .retain(|d| d.slug != slug.as_str());
            Ok(())
        }

        async fn list_all(&self) -> Result<Vec<Document>, AppError> {
            Ok(self.docs.lock().expect("lock poisoned").clone())
        }

        async fn get_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
            Ok(self
                .docs
                .lock()
                .expect("lock poisoned")
                .iter()
                .find(|d| d.slug == slug.as_str())
                .cloned())
        }

        async fn get_published_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
            self.get_published_by_slug_calls
                .fetch_add(1, Ordering::SeqCst);
            self.get_by_slug(slug).await
        }

        async fn list_published_posts(&self) -> Result<Vec<Document>, AppError> {
            self.list_published_posts_calls
                .fetch_add(1, Ordering::SeqCst);
            self.list_all().await
        }

        async fn list_recent_published_posts(&self, limit: i64) -> Result<Vec<Document>, AppError> {
            let docs = self.list_all().await?;
            Ok(docs.into_iter().take(limit as usize).collect())
        }

        async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError> {
            self.list_published_by_kind_calls
                .fetch_add(1, Ordering::SeqCst);
            Ok(self
                .docs
                .lock()
                .expect("lock poisoned")
                .iter()
                .filter(|d| d.kind.as_str() == kind)
                .cloned()
                .collect())
        }

        async fn search_published(&self, _query: &str) -> Result<Vec<Document>, AppError> {
            Ok(Vec::new())
        }

        async fn count(&self) -> Result<i64, AppError> {
            Ok(self.docs.lock().expect("lock poisoned").len() as i64)
        }

        async fn list_due_scheduled_posts(&self) -> Result<Vec<DueScheduledPost>, AppError> {
            Ok(Vec::new())
        }
    }

    fn slug(s: &str) -> Slug {
        Slug::parse(s).expect("valid test slug")
    }

    fn sample_doc(slug: &str) -> Document {
        Document {
            id: uuid::Uuid::now_v7(),
            slug: slug.to_owned(),
            kind: crate::domain::Kind::Post,
            title: slug.to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle: crate::domain::Lifecycle::Draft,
            cover_image: None,
            series: None,
            metadata: serde_json::json!({}),
            updated_at: time::OffsetDateTime::UNIX_EPOCH,
        }
    }

    #[tokio::test]
    async fn repeated_slug_lookups_hit_the_inner_repository_only_once() {
        let fake = CountingFake::new(vec![sample_doc("hello-world")]);
        let cached = CachedContentRepository::new(fake);

        cached
            .get_published_by_slug(&slug("hello-world"))
            .await
            .unwrap();
        cached
            .get_published_by_slug(&slug("hello-world"))
            .await
            .unwrap();
        cached
            .get_published_by_slug(&slug("hello-world"))
            .await
            .unwrap();

        assert_eq!(
            cached
                .inner
                .get_published_by_slug_calls
                .load(Ordering::SeqCst),
            1
        );
    }

    #[tokio::test]
    async fn a_listing_too_heavy_to_keep_is_still_answered_and_not_kept() {
        let mut heavy = sample_doc("a");
        heavy.body_html = "x".repeat(POSTS_BYTES as usize);
        let cached = CachedContentRepository::new(CountingFake::new(vec![heavy, sample_doc("b")]));

        for _ in 0..2 {
            let listed = cached.list_published_posts().await.unwrap();
            assert_eq!(listed.len(), 2);
            cached.published_posts.run_pending_tasks().await;
        }
        cached
            .get_published_by_slug(&slug("nothing-here"))
            .await
            .unwrap();
        cached.by_slug.run_pending_tasks().await;

        let calls = cached
            .inner
            .list_published_posts_calls
            .load(Ordering::SeqCst);
        assert_eq!(calls, 2);
        assert!(cached.memory().bytes < 1024, "{:?}", cached.memory());
        assert!(cached.memory().bytes > 0);
    }

    #[tokio::test]
    async fn repeated_listing_calls_hit_the_inner_repository_only_once() {
        let fake = CountingFake::new(vec![sample_doc("a"), sample_doc("b")]);
        let cached = CachedContentRepository::new(fake);

        cached.list_published_posts().await.unwrap();
        cached.list_published_posts().await.unwrap();

        assert_eq!(
            cached
                .inner
                .list_published_posts_calls
                .load(Ordering::SeqCst),
            1
        );
    }

    #[tokio::test]
    async fn upsert_invalidates_the_cached_slug_lookup() {
        let fake = CountingFake::new(vec![sample_doc("hello-world")]);
        let cached = CachedContentRepository::new(fake);

        let first = cached
            .get_published_by_slug(&slug("hello-world"))
            .await
            .unwrap();
        assert_eq!(first.unwrap().title, "hello-world");

        let mut updated = sample_doc("hello-world");
        updated.title = "updated title".to_owned();
        cached.upsert(&updated).await.unwrap();

        let second = cached
            .get_published_by_slug(&slug("hello-world"))
            .await
            .unwrap();
        assert_eq!(second.unwrap().title, "updated title");
        // One call before the write, one after — the cached hit in between
        // never reached the inner repository, but the post-invalidation read did.
        assert_eq!(
            cached
                .inner
                .get_published_by_slug_calls
                .load(Ordering::SeqCst),
            2
        );
    }

    #[tokio::test]
    async fn delete_invalidates_the_cached_kind_listing() {
        let fake = CountingFake::new(vec![sample_doc("a"), sample_doc("b")]);
        let cached = CachedContentRepository::new(fake);

        let before = cached.list_published_by_kind("post").await.unwrap();
        assert_eq!(before.len(), 2);

        cached.delete(&slug("a")).await.unwrap();

        let after = cached.list_published_by_kind("post").await.unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(
            cached
                .inner
                .list_published_by_kind_calls
                .load(Ordering::SeqCst),
            2
        );
    }
}
