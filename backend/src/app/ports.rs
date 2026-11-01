//! Ports — the seams where implementations are swapped (storage, rendering).

use serde_json::Value as JsonValue;
use time::OffsetDateTime;
use uuid::Uuid;

use render::{CodeBlock, WikiLinkRef};

use crate::domain::{Document, HourlyViews, Slug};
use crate::error::AppError;

/// One outgoing email: a plain-text body always, an HTML one when there's a design for it.
pub struct Email {
    pub to: String,
    pub subject: String,
    pub text: String,
    pub html: Option<String>,
    /// One-click unsubscribe (RFC 8058): sent as `List-Unsubscribe` so mail clients
    /// can offer their own unsubscribe button.
    pub unsubscribe_url: Option<String>,
}

/// Sends transactional email. Dev uses a logging impl; prod swaps a provider.
#[allow(async_fn_in_trait)]
pub trait Mailer: Send + Sync {
    async fn send(&self, email: &Email) -> Result<(), AppError>;
}

/// Stores uploaded binary assets (images). Local disk now; object storage later.
#[allow(async_fn_in_trait)]
pub trait StorageBackend: Send + Sync {
    /// Persist `bytes` and return the public URL path (e.g. `/uploads/<name>.<ext>`).
    async fn put(&self, bytes: &[u8], extension: &str) -> Result<String, AppError>;

    /// Remove the asset at a public URL path previously returned by `put`.
    /// Succeeds when the asset is already gone — deletion is idempotent.
    async fn delete(&self, url: &str) -> Result<(), AppError>;
}

/// A turn in an `AiProvider` conversation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    System,
    User,
    Assistant,
}

#[derive(Debug, Clone)]
pub struct AiMessage {
    pub role: Role,
    pub content: String,
}

#[derive(Debug, Clone)]
pub struct AiRequest {
    pub messages: Vec<AiMessage>,
    pub max_tokens: u32,
}

/// What one finished provider call used, for the usage log and the monthly cap.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct AiUsage {
    pub input_tokens: u64,
    pub output_tokens: u64,
    /// `None` when neither the provider nor the model catalog priced the call.
    pub cost_usd: Option<f64>,
}

/// Vectors for a batch of texts, in input order, and what computing them used.
#[derive(Debug, Clone)]
pub struct Embedded {
    pub vectors: Vec<Vec<f32>>,
    pub usage: AiUsage,
}

/// Turns text into vectors for similarity search (RAG). Independent of
/// `AiProvider`: Anthropic has no embeddings API, so chat and embeddings are
/// already separate knobs — this lets the two be configured, and swapped,
/// independently (see `domain::EmbeddingSettings`).
#[allow(async_fn_in_trait)]
pub trait EmbeddingProvider: Send + Sync {
    /// Batched — embedding every chunk of a document in one call, not N round trips.
    async fn embed(&self, texts: Vec<String>) -> Result<Embedded, AppError>;
}

/// Persistence for content. Swappable (read replica / cache) behind this port.
/// `async fn` in trait is intentional — this is an internal port (static dispatch).
#[allow(async_fn_in_trait)]
pub trait ContentRepository {
    async fn create(&self, doc: &Document) -> Result<(), AppError>;
    /// Insert or update by slug (admin save). Stores the lifecycle as given:
    /// `Lifecycle::transition` has already decided its dates.
    async fn upsert(&self, doc: &Document) -> Result<(), AppError>;
    async fn delete(&self, slug: &Slug) -> Result<(), AppError>;
    /// All documents incl. drafts (admin dashboard).
    async fn list_all(&self) -> Result<Vec<Document>, AppError>;
    /// By slug, any status (admin edit — drafts included).
    async fn get_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError>;
    async fn get_published_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError>;
    async fn list_published_posts(&self) -> Result<Vec<Document>, AppError>;
    /// Newest-first, capped at `limit` in the query itself — for callers that
    /// only ever want a handful (e.g. the chat agent's `list_recent_posts`
    /// tool), rather than fetching every published post to discard most of
    /// them in application code.
    async fn list_recent_published_posts(&self, limit: i64) -> Result<Vec<Document>, AppError>;
    async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError>;
    async fn search_published(&self, query: &str) -> Result<Vec<Document>, AppError>;
    async fn count(&self) -> Result<i64, AppError>;
    /// Scheduled documents whose time has passed — the scheduled-publish
    /// worker's due list. One query on `documents`, so it lives on this port
    /// rather than a dedicated one (see the ADR note on over-fragmentation).
    async fn list_due_scheduled_posts(&self) -> Result<Vec<DueScheduledPost>, AppError>;
}

/// A scheduled document due to be auto-published by the scheduled-publish worker.
pub struct DueScheduledPost {
    pub slug: String,
    pub scheduled_at: time::OffsetDateTime,
    pub kind: String,
    pub title: String,
    pub wiki_book: Option<String>,
}

// ── Document adjacency (prev/next, related, series/wiki neighbors) ───────────────

/// A neighboring document — just enough to link to it (public detail pages
/// never need the full `Document`).
pub struct AdjacentDoc {
    pub slug: String,
    pub title: String,
}

/// The queries `AssembleDocumentDetail` needs to attach prev/next/related/series
/// links to a document. Split from `ContentRepository` rather than added to it:
/// these are read-only navigation lookups scoped to the detail-assembly use
/// case, not core content persistence.
#[allow(async_fn_in_trait)]
pub trait DocumentAdjacencyRepository {
    /// (prev, next) published documents of the same `kind`, adjacent by date.
    async fn adjacent(
        &self,
        slug: &str,
        kind: &str,
    ) -> Result<(Option<AdjacentDoc>, Option<AdjacentDoc>), AppError>;
    /// Up to `limit` published posts sharing a tag with `slug`.
    async fn related_posts(&self, slug: &str, limit: i64) -> Result<Vec<AdjacentDoc>, AppError>;
    /// (prev, next) within the same named series, ordered by `part`.
    async fn series_neighbors(
        &self,
        slug: &str,
    ) -> Result<(Option<AdjacentDoc>, Option<AdjacentDoc>), AppError>;
    /// Published documents whose body contains a `[[wikilink]]` to `slug` —
    /// "what links here", the reverse of `document_links`.
    async fn backlinks(&self, slug: &str) -> Result<Vec<Backlink>, AppError>;
}

/// A document that links here. Unlike the other adjacency types this carries
/// its own `href`: prev/next/related are all posts, so the caller can build
/// `/writing/<slug>` itself, but *anything* can contain a `[[wikilink]]` — a
/// backlink from a wiki chapter routes to `/wiki/<book>/<slug>`, which only
/// the document's own kind and metadata can decide.
pub struct Backlink {
    pub slug: String,
    pub title: String,
    pub href: String,
    /// What the referrer is, so a "linked here" list can mark wiki pages apart from posts.
    pub kind: crate::domain::Kind,
}

// ── What a render found: links and code ────────────────────────────────────────

/// Persistence for what a render extracted to be queried later: the
/// `[[wikilink]]` edges (backlinks, the graph) and the code blocks (code
/// search), plus the reverse lookup a save needs to repair stale HTML.
///
/// Separate from `ContentRepository` because these writes are derived data:
/// they are a *product* of rendering a body, not part of the document the
/// author edits, and they're rewritten wholesale on every save.
#[allow(async_fn_in_trait)]
pub trait DocumentIndexRepository {
    /// Replaces every outgoing link of `from_document_id` with `links`.
    async fn replace_outgoing(
        &self,
        from_document_id: Uuid,
        links: &[WikiLinkRef],
    ) -> Result<(), AppError>;

    /// Replaces every stored code block of `document_id` with `blocks`.
    async fn replace_code_blocks(
        &self,
        document_id: Uuid,
        blocks: &[CodeBlock],
    ) -> Result<(), AppError>;

    /// Slugs of the documents that link to `to_slug`, published or not — the
    /// set whose cached `body_html` still renders that link as unresolved.
    async fn slugs_linking_to(&self, to_slug: &str) -> Result<Vec<String>, AppError>;
}

// ── Content ordering (series membership + wiki tree placement) ───────────────────

/// Target wiki-tree placement for one chapter — see
/// `ContentOrderingRepository::set_book_order`.
pub struct BookNode {
    pub slug: String,
    pub parent: Option<String>,
    pub order: i32,
}

/// Bulk placement writes for content that's ordered relative to its siblings
/// (series parts, wiki chapters) rather than read one document at a time —
/// split from `ContentRepository` because both operations are atomic,
/// whole-set writes (the caller always passes every affected slug's target
/// placement, not a delta) with no read counterpart on this port.
#[allow(async_fn_in_trait)]
pub trait ContentOrderingRepository {
    /// Makes `ordered_slugs` the series' parts 1..n, atomically: listed posts
    /// leave any other series, current parts not listed leave this one.
    /// `Validation` for an unknown series or post.
    async fn set_series_parts(
        &self,
        series: &crate::domain::Slug,
        ordered_slugs: &[String],
    ) -> Result<(), AppError>;
    /// Atomically (re)assigns book/parent/order for every node in `nodes` —
    /// chapters omitted keep whatever wiki metadata they already had.
    async fn set_book_order(&self, book: &str, nodes: &[BookNode]) -> Result<(), AppError>;
}

// ── Comments ─────────────────────────────────────────────────────────────────────

pub struct Comment {
    pub id: Uuid,
    pub name: String,
    pub body: String,
    pub created_at: OffsetDateTime,
}

/// A comment joined with its post's slug + title — for the admin moderation view.
pub struct AdminComment {
    pub id: Uuid,
    pub name: String,
    pub body: String,
    pub created_at: OffsetDateTime,
    pub post_slug: String,
    pub post_title: String,
}

/// Persistence for comments (public post comments + admin moderation).
#[allow(async_fn_in_trait)]
pub trait CommentRepository {
    async fn list(&self, document_id: Uuid) -> Result<Vec<Comment>, AppError>;
    async fn insert(&self, document_id: Uuid, name: &str, body: &str) -> Result<Comment, AppError>;
    /// Every comment across all posts, newest first — the admin moderation view.
    async fn list_all_with_post(&self) -> Result<Vec<AdminComment>, AppError>;
    /// Idempotent — deleting a missing id is not an error.
    async fn delete(&self, id: Uuid) -> Result<(), AppError>;
}

// ── Document revisions ────────────────────────────────────────────────────────────

/// One stored snapshot of a document at save time.
pub struct Revision {
    pub id: Uuid,
    pub title: String,
    pub summary: Option<String>,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub status: String,
    pub metadata: JsonValue,
    pub created_at: OffsetDateTime,
}

/// Snapshot fields captured on each save (the document's current state).
pub struct RevisionSnapshot<'a> {
    pub title: &'a str,
    pub summary: Option<&'a str>,
    pub body_markdown: &'a str,
    pub cover_image: Option<&'a str>,
    pub status: &'a str,
    pub metadata: &'a JsonValue,
}

/// Persistence for document revision history.
#[allow(async_fn_in_trait)]
pub trait RevisionRepository {
    /// Snapshot the current state of `slug` into the revision history. No-op when
    /// the document doesn't exist or the snapshot is identical to the latest one.
    async fn insert(&self, slug: &str, snapshot: &RevisionSnapshot<'_>) -> Result<(), AppError>;
    /// All revisions for `slug`, newest first.
    async fn list(&self, slug: &str) -> Result<Vec<Revision>, AppError>;
    /// One revision by id, scoped to `slug` so revisions can't be read across documents.
    async fn get(&self, slug: &str, revision_id: Uuid) -> Result<Option<Revision>, AppError>;
}

// ── Notifications (persistence only — see `infra::notifications::NotificationHub`
// for the live-push side, which is intentionally not part of this port) ───────────

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct NotificationRow {
    pub id: Uuid,
    pub kind: String,
    pub title: String,
    pub body: String,
    pub href: Option<String>,
    pub document_slug: Option<String>,
    pub read_at: Option<OffsetDateTime>,
    pub created_at: OffsetDateTime,
}

#[allow(async_fn_in_trait)]
pub trait NotificationRepository {
    #[allow(clippy::too_many_arguments)]
    async fn insert(
        &self,
        kind: &str,
        title: &str,
        body: &str,
        href: Option<&str>,
        document_slug: Option<&str>,
    ) -> Result<Uuid, AppError>;
    async fn get(&self, id: Uuid) -> Result<NotificationRow, AppError>;
    async fn list(&self, limit: i64) -> Result<Vec<NotificationRow>, AppError>;
    async fn count_unread(&self) -> Result<i64, AppError>;
    async fn mark_read(&self, ids: &[Uuid]) -> Result<(), AppError>;
    async fn mark_all_read(&self) -> Result<(), AppError>;
}

// ── Newsletter subscribers (double opt-in) ────────────────────────────────────────

pub struct Subscriber {
    pub email: String,
    pub token: String,
}

/// What following a confirmation link did.
#[derive(Debug, PartialEq, Eq)]
pub enum ConfirmOutcome {
    /// Confirmed now, or already confirmed (opening the link twice is harmless).
    Confirmed,
    /// The link is past its 24 hours; the address is returned so a fresh one can be offered.
    Expired {
        email: String,
    },
    Unknown,
}

/// What asking to follow a series did.
#[derive(Debug, PartialEq, Eq)]
pub enum FollowOutcome {
    /// The address isn't confirmed yet: a confirmation link was queued, and the follow
    /// takes effect once it is opened.
    CheckEmail,
    /// A confirmed address: following from now on.
    Following,
    UnknownSeries,
}

#[allow(async_fn_in_trait)]
pub trait SubscriberRepository {
    /// Records a pending subscriber to every post, or issues a fresh link to one still
    /// pending (that is the resend path). An address that only followed series takes
    /// every post from now on. Returns the confirm token and whether they're already
    /// confirmed.
    async fn subscribe(&self, email: &str) -> Result<(String, bool), AppError>;
    /// Follows one series by its slug. A new address joins through the same double
    /// opt-in as `subscribe`, but for that series' parts only.
    async fn follow(&self, email: &str, series_slug: &str) -> Result<FollowOutcome, AppError>;
    async fn confirm(&self, token: &str) -> Result<ConfirmOutcome, AppError>;
    /// Deletes the subscriber. Returns true if one existed.
    async fn unsubscribe(&self, token: &str) -> Result<bool, AppError>;
    /// Who a newly published document is announced to: confirmed subscribers to every
    /// post who haven't narrowed to other topics, and confirmed followers of the
    /// document's series. A post with no topic goes to every subscriber to every post.
    async fn recipients_for(
        &self,
        document_slug: &str,
        topic: Option<&str>,
    ) -> Result<Vec<Subscriber>, AppError>;
    /// Narrows a subscription to one topic, or back to everything with `None`.
    /// Returns false for an unknown token.
    async fn set_topics(&self, token: &str, topic: Option<&str>) -> Result<bool, AppError>;
    async fn count_confirmed(&self) -> Result<i64, AppError>;
}

// ── Media library ─────────────────────────────────────────────────────────────────

/// A stored asset. Uploaded filenames are random, so the original name, type and
/// size only exist here — the disk can't answer "what was this file?".
#[derive(sqlx::FromRow)]
pub struct MediaAsset {
    pub url: String,
    pub original_name: String,
    pub mime: String,
    pub byte_size: i64,
    pub created_at: OffsetDateTime,
}

#[allow(async_fn_in_trait)]
pub trait MediaRepository {
    async fn insert(
        &self,
        url: &str,
        original_name: &str,
        mime: &str,
        byte_size: i64,
    ) -> Result<(), AppError>;
    async fn list(&self) -> Result<Vec<MediaAsset>, AppError>;
    /// Removes the row, reporting whether one existed so the caller can answer 404.
    async fn delete(&self, url: &str) -> Result<bool, AppError>;
}

// ── Reactions ──────────────────────────────────────────────────────────────────────

#[allow(async_fn_in_trait)]
pub trait ReactionRepository {
    /// Toggle a reactor's `kind` reaction on a published post. Returns whether the
    /// reaction is now present (true = added, false = removed). `None` if no such post.
    async fn toggle(&self, slug: &str, kind: &str, reactor: &str)
    -> Result<Option<bool>, AppError>;
    /// Per-kind counts for a post, plus the kinds this `reactor` has already picked.
    async fn summary(
        &self,
        slug: &str,
        reactor: &str,
    ) -> Result<(Vec<(String, i64)>, Vec<String>), AppError>;
}

// ── Site settings (key/value JSONB store) ─────────────────────────────────────────

#[allow(async_fn_in_trait)]
pub trait SiteSettingsRepository {
    /// Reads a settings blob, or `None` when the owner has never saved one.
    async fn get(&self, key: &str) -> Result<Option<JsonValue>, AppError>;
    async fn put(&self, key: &str, value: &JsonValue) -> Result<(), AppError>;
}

// ── AI chat (Cmd+K persistent conversations) ──────────────────────────────────────

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ConversationRow {
    pub id: Uuid,
    pub title: String,
    pub created_at: OffsetDateTime,
    pub updated_at: OffsetDateTime,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct MessageRow {
    pub id: Uuid,
    pub conversation_id: Uuid,
    /// Raw DB representation (`"system"`/`"user"`/`"assistant"`) — converted
    /// to/from `app::ports::Role` at the API layer, which is where a bad
    /// stored value would actually need to be handled as a real error.
    pub role: String,
    pub content: String,
    pub created_at: OffsetDateTime,
}

#[allow(async_fn_in_trait)]
pub trait AiChatRepository {
    async fn create_conversation(&self, title: &str) -> Result<ConversationRow, AppError>;
    async fn get_conversation(&self, id: Uuid) -> Result<Option<ConversationRow>, AppError>;
    async fn list_conversations(&self, limit: i64) -> Result<Vec<ConversationRow>, AppError>;
    async fn delete_conversation(&self, id: Uuid) -> Result<(), AppError>;
    async fn delete_message(&self, id: Uuid) -> Result<(), AppError>;
    async fn list_messages(&self, conversation_id: Uuid) -> Result<Vec<MessageRow>, AppError>;
    /// Appends a message and bumps the conversation's `updated_at` in one
    /// transaction — a message is never added without the parent conversation
    /// needing to re-sort to the top of the recency-ordered list.
    async fn append_message(
        &self,
        conversation_id: Uuid,
        role: &str,
        content: &str,
    ) -> Result<MessageRow, AppError>;
}

// ── Analytics (admin dashboard read side — request-capture middleware and the
// prune job stay free functions in `infra::analytics`, out of this port's scope) ──

/// Aggregate request metrics over a window (infra stat cards).
#[derive(sqlx::FromRow)]
pub struct RequestMetrics {
    pub count: i64,
    pub error_count: i64,
    pub server_error_count: i64,
    pub p50_ms: f64,
    pub p90_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
    pub avg_latency: f64,
}

/// Per-bucket request counts by status class (+ avg latency) for the stacked chart
/// and the card sparklines.
#[derive(sqlx::FromRow)]
pub struct StatusBucket {
    pub bucket: OffsetDateTime,
    pub s2: i64,
    pub s3: i64,
    pub s4: i64,
    pub s5: i64,
    pub avg_latency: f64,
}

/// Content pages with views + average read time, most-viewed first.
#[derive(sqlx::FromRow)]
pub struct ContentStat {
    pub path: String,
    pub views: i64,
    pub avg_read_ms: f64,
}

/// Recent request log rows for the Logs tab (newest first), within the window.
#[derive(sqlx::FromRow)]
pub struct LogRow {
    pub occurred_at: OffsetDateTime,
    pub method: String,
    pub path: String,
    pub status: i16,
    pub latency_ms: i32,
    pub ip_masked: Option<String>,
}

#[allow(async_fn_in_trait)]
pub trait AnalyticsRepository {
    /// Record a first-party page view (from the frontend beacon). No IP is stored;
    /// `visitor_hash` is a non-identifying daily bucket for new-vs-returning.
    /// `country` is the ISO 3166-1 alpha-2 code Cloudflare resolves at the edge
    /// (`CF-IPCountry`) — no separate geolocation lookup needed.
    #[allow(clippy::too_many_arguments)]
    async fn insert_page_view(
        &self,
        path: &str,
        referrer_class: &str,
        referrer_host: Option<&str>,
        device: &str,
        visitor_hash: &str,
        read_ms: Option<i32>,
        country: Option<&str>,
    ) -> Result<(), AppError>;
    async fn request_metrics(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<RequestMetrics, AppError>;
    /// `trunc` is a `date_trunc` unit: `hour` or `day`.
    async fn status_timeseries(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        trunc: &str,
    ) -> Result<Vec<StatusBucket>, AppError>;
    async fn top_paths(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<(String, i64)>, AppError>;
    async fn traffic_sources(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    async fn device_breakdown(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    async fn top_countries(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    async fn top_referrers(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    /// Request counts by HTTP method (server-side `request_logs`).
    async fn method_breakdown(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    async fn top_content(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<ContentStat>, AppError>;
    /// Path → view count over a window (used to compute per-path trend vs a prior window).
    async fn path_view_counts(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    /// Views per (ISO weekday, UTC hour) over the window, for the Calendar's best slots.
    async fn views_by_weekday_hour(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<HourlyViews>, AppError>;
    /// (new, returning) visitor counts: returning = seen more than once in the window.
    async fn new_vs_returning(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<(i64, i64), AppError>;
    /// Visits per (day-of-week, hour) for the traffic heatmap. `dow` is 0=Sunday.
    async fn traffic_heatmap(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(i32, i32, i64)>, AppError>;
    async fn recent_logs(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<LogRow>, AppError>;
    /// Cheap liveness probe for the status strip.
    async fn ping(&self) -> bool;
}
