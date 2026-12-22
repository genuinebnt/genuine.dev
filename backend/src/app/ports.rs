//! Ports — the seams where implementations are swapped (storage, rendering).

use serde_json::Value as JsonValue;
use time::OffsetDateTime;
use uuid::Uuid;

use render::claims::Claim;
use render::{CodeBlock, WikiLinkRef};

use crate::domain::owner_alerts::OwnerAlerts;
use crate::domain::{
    Bucket, CommentBody, DepthCounts, Document, HourlyViews, ReactionKind, ReadDepth, RepoName,
    Reread, RevisionAuthor, RevisionName, RevisionSource, ServerRange, Slug, Suggested, Thread,
};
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

    /// Persist `bytes` under exactly `file_name` (already collision-free) and return its URL path.
    /// The image pipeline needs this to encode dimensions into the name.
    async fn put_as(&self, file_name: &str, bytes: &[u8]) -> Result<String, AppError>;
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
    /// The part of `input_tokens` read from the provider's prompt cache.
    pub cache_read_tokens: u64,
    /// The part of `input_tokens` written to it.
    pub cache_write_tokens: u64,
}

/// What a finished model call returned: its text and what producing it used.
#[derive(Debug, Clone)]
pub struct ModelAnswer {
    pub text: String,
    pub usage: AiUsage,
}

/// One text completion from whichever model the owner configured. A port so features that
/// write a line with the model (why a reference fits a post) are tested with a fake that
/// answers from a script, with no key and no network.
#[allow(async_fn_in_trait)]
pub trait TextModel: Send + Sync {
    async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError>;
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
    /// `upsert` that also writes `note` in the same transaction, so the change to the document and the assistant's
    /// record of it either both stand or neither does (a save that crashes between them cannot leave a change no one
    /// can undo, nor an Undo recorded for words that were never put back). A note that cannot be written fails the save.
    async fn upsert_noted(&self, doc: &Document, note: &ChangeNote) -> Result<(), AppError>;
    /// `upsert` of a document going back to a state it was in (an Undo). A document made public again this way was
    /// published before, so nothing that reacts to a publication hears of it a second time.
    async fn put_back(&self, doc: &Document, note: Option<&ChangeNote>) -> Result<(), AppError>;
    /// Erases a document at once. Only for taking back what a failed change had just made; what the owner deletes goes to
    /// the Trash.
    async fn delete(&self, slug: &Slug) -> Result<(), AppError>;
    /// Moves a document and everything that hangs on it to the Trash; the Trash entry, or `None` when there was no such
    /// document. `note` (the assistant's Undo of a draft it made) is written in the same transaction.
    async fn move_to_trash(
        &self,
        slug: &Slug,
        note: Option<&ChangeNote>,
    ) -> Result<Option<Uuid>, AppError>;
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

/// What the assistant's action journal says about a document save, written with it (see `ContentRepository::upsert_noted`).
#[derive(Debug, Clone, PartialEq)]
pub enum ChangeNote {
    /// The save is a change the assistant made: a new journal row, which the caller gave its id.
    Made(MadeChange),
    /// The save puts back an earlier change: that row becomes undone and its inverse is added (Redo is the same again).
    TakenBack {
        entry: uuid::Uuid,
        /// The caller's idempotency key for this press, kept on the inverse row.
        key: Option<String>,
        /// The thing's new address when putting it back gave it one (a series renamed back); the inverse row is about that.
        target: Option<String>,
    },
}

/// A journal row for a change the assistant made.
#[derive(Debug, Clone, PartialEq)]
pub struct MadeChange {
    pub id: uuid::Uuid,
    pub run: uuid::Uuid,
    pub tool: String,
    pub target_kind: String,
    pub target_id: String,
    pub before: serde_json::Value,
    pub after: serde_json::Value,
}

/// A scheduled document due to be auto-published by the scheduled-publish worker.
pub struct DueScheduledPost {
    pub slug: String,
    pub scheduled_at: time::OffsetDateTime,
    pub kind: String,
    pub title: String,
    pub wiki_book: Option<String>,
    /// See `Document::emails_subscribers`.
    pub emails_subscribers: bool,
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
    /// Up to `limit` published posts to read after `slug`: nearest in embedding
    /// space first, then tag matches. Never `slug` itself, nor a non-post.
    async fn related_posts(
        &self,
        slug: &str,
        limit: usize,
    ) -> Result<Vec<crate::domain::Related>, AppError>;
    /// (prev, next) within the same named series, ordered by `part`.
    async fn series_neighbors(
        &self,
        slug: &str,
    ) -> Result<(Option<AdjacentDoc>, Option<AdjacentDoc>), AppError>;
    /// Published documents whose body contains a `[[wikilink]]` to `slug` —
    /// "what links here", the reverse of `document_links`.
    async fn backlinks(&self, slug: &str) -> Result<Vec<Backlink>, AppError>;
    /// The published documents among `slugs`, in the order given: the "read first"
    /// list an author names in `metadata.readFirst`. Unpublished or unknown slugs
    /// are dropped rather than linked to nowhere.
    async fn published_by_slugs(&self, slugs: &[String]) -> Result<Vec<Backlink>, AppError>;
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

/// A claim stored in the index together with the published document it was made in.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IndexedClaim {
    pub slug: String,
    pub title: String,
    pub claim: Claim,
}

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

    /// Replaces every stored claim of `document_id` with `claims`.
    async fn replace_claims(&self, document_id: Uuid, claims: &[Claim]) -> Result<(), AppError>;

    /// The claims of every published document except `own_slug`, with the post each one is in: the corpus a draft
    /// is compared with. Claims of drafts and scheduled documents are never returned.
    async fn published_claims_except(&self, own_slug: &str) -> Result<Vec<IndexedClaim>, AppError>;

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
    /// `Validation` for an unknown series or post. `note` is the assistant's
    /// journal row, written in the same transaction; a `Made` note's before and
    /// after are replaced by the placements the write moved, which only the
    /// write can know (posts leave other series, and those are renumbered).
    async fn set_series_parts(
        &self,
        series: &crate::domain::Slug,
        ordered_slugs: &[String],
        note: Option<&ChangeNote>,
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
    /// The top-level comment this one answers; `None` for a top-level comment.
    pub parent_id: Option<Uuid>,
    /// Written by the owner from the moderation screen.
    pub by_owner: bool,
    /// Waiting for the owner's approval; readers do not see it yet.
    pub held: bool,
}

/// A comment joined with its post's slug + title — for the admin moderation view.
pub struct AdminComment {
    pub id: Uuid,
    pub name: String,
    pub body: String,
    pub created_at: OffsetDateTime,
    pub post_slug: String,
    pub post_title: String,
    pub parent_id: Option<Uuid>,
    /// Who the comment answers, for the row's "replying to".
    pub parent_name: Option<String>,
    pub by_owner: bool,
    pub held: bool,
}

/// The comment an owner's reply goes under, with the post it is on.
pub struct ReplyTarget {
    pub document_id: Uuid,
    pub post_slug: String,
    pub post_title: String,
    pub name: String,
}

/// What a reader (or the owner) is adding.
pub struct NewComment<'a> {
    pub name: &'a str,
    pub body: &'a str,
    /// The comment it answers; a reply to a reply is stored under the reply's parent.
    pub parent_id: Option<Uuid>,
    pub held: bool,
    pub by_owner: bool,
    /// Asks for an email when someone replies; nothing is sent until the address confirms.
    pub notify_email: Option<&'a str>,
}

/// Why a comment could not be stored.
pub enum CommentRefused {
    /// The comment it answers is not visible under this post.
    NoSuchParent,
}

/// Persistence for comments (public post comments + admin moderation).
#[allow(async_fn_in_trait)]
pub trait CommentRepository {
    /// What readers see: every comment that is not held, oldest first.
    async fn list(&self, document_id: Uuid) -> Result<Vec<Comment>, AppError>;
    async fn insert(
        &self,
        document_id: Uuid,
        new: &NewComment<'_>,
    ) -> Result<Result<Comment, CommentRefused>, AppError>;
    /// Every comment across all posts, newest first — the admin moderation view.
    async fn list_all_with_post(&self) -> Result<Vec<AdminComment>, AppError>;
    /// Shows a held comment to readers and tells the thread about it. `false` when there is no such comment.
    async fn approve(&self, id: Uuid) -> Result<bool, AppError>;
    /// The comment `id` and its post, when it exists: where an owner's reply goes.
    async fn reply_target(&self, id: Uuid) -> Result<Option<ReplyTarget>, AppError>;
    /// How many comments wait for the owner.
    async fn held_count(&self) -> Result<i64, AppError>;
    /// The commenter followed the link in the confirmation mail. `false` for an unknown token.
    async fn confirm_reply_alert(&self, token: Uuid) -> Result<bool, AppError>;
    /// The commenter followed the unsubscribe link of a reply mail. `false` for an unknown token.
    async fn stop_reply_alert(&self, token: Uuid) -> Result<bool, AppError>;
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
    /// What the author called this version, if they did.
    pub name: Option<String>,
    pub author: RevisionAuthor,
    pub source: RevisionSource,
    /// The assistant's run, when it made this revision.
    pub run_id: Option<Uuid>,
}

/// Snapshot fields captured on each save (the document's current state).
pub struct RevisionSnapshot<'a> {
    pub title: &'a str,
    pub summary: Option<&'a str>,
    pub body_markdown: &'a str,
    pub cover_image: Option<&'a str>,
    pub status: &'a str,
    pub metadata: &'a JsonValue,
    pub author: RevisionAuthor,
    pub source: RevisionSource,
    /// The assistant's run, when it made this change. Its first revision of a document pins the revision before it.
    pub run_id: Option<Uuid>,
}

/// Persistence for document revision history.
#[allow(async_fn_in_trait)]
pub trait RevisionRepository {
    /// Snapshot the current state of `slug` into the revision history and return the new revision's id. `None` (and nothing
    /// written) when the document doesn't exist or the snapshot is identical to the latest one.
    async fn insert(
        &self,
        slug: &str,
        snapshot: &RevisionSnapshot<'_>,
    ) -> Result<Option<Uuid>, AppError>;
    /// The newest revision of `slug`, if it has any.
    async fn latest(&self, slug: &str) -> Result<Option<Uuid>, AppError>;
    /// All revisions for `slug`, newest first.
    async fn list(&self, slug: &str) -> Result<Vec<Revision>, AppError>;
    /// One revision by id, scoped to `slug` so revisions can't be read across documents.
    async fn get(&self, slug: &str, revision_id: Uuid) -> Result<Option<Revision>, AppError>;
    /// Names a revision, or clears its name with `None`. A named revision is kept past pruning.
    /// Returns whether the revision exists for `slug`.
    async fn set_name(
        &self,
        slug: &str,
        revision_id: Uuid,
        name: Option<&RevisionName>,
    ) -> Result<bool, AppError>;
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
    /// The comment or guestbook note it is about, for the kinds the owner can answer from the bell.
    pub subject_id: Option<Uuid>,
    /// The words of that comment or note.
    pub quote: Option<String>,
    pub read_at: Option<OffsetDateTime>,
    /// Set when what it warned about was dealt with elsewhere.
    pub resolved_at: Option<OffsetDateTime>,
    pub created_at: OffsetDateTime,
}

/// The post that goes out next, which the notifications panel shows above its list.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct NextScheduled {
    pub slug: String,
    pub title: String,
    pub scheduled_at: OffsetDateTime,
}

#[allow(async_fn_in_trait)]
pub trait NotificationRepository {
    /// The soonest post still waiting for its time.
    async fn next_scheduled(&self) -> Result<Option<NextScheduled>, AppError>;
    #[allow(clippy::too_many_arguments)]
    async fn insert(
        &self,
        kind: &str,
        title: &str,
        body: &str,
        href: Option<&str>,
        document_slug: Option<&str>,
    ) -> Result<Uuid, AppError>;
    /// Records what a stored notification is about.
    async fn set_subject(&self, id: Uuid, subject: Uuid) -> Result<(), AppError>;
    async fn get(&self, id: Uuid) -> Result<NotificationRow, AppError>;
    /// Every unread notification (to a ceiling) and the newest `read_limit` read ones, newest first.
    async fn list(&self, read_limit: i64) -> Result<Vec<NotificationRow>, AppError>;
    /// Read notifications older than `before`, newest first; from the newest when `before` is `None`.
    async fn history(
        &self,
        before: Option<Uuid>,
        limit: i64,
    ) -> Result<Vec<NotificationRow>, AppError>;
    /// Marks as resolved (and read) whatever has since been dealt with elsewhere.
    async fn settle(&self) -> Result<(), AppError>;
    async fn count_unread(&self) -> Result<i64, AppError>;
    /// Marks `ids` read. `note` is the assistant's journal row, written in the same transaction.
    async fn mark_read(&self, ids: &[Uuid], note: Option<&ChangeNote>) -> Result<(), AppError>;
    async fn mark_all_read(&self) -> Result<(), AppError>;
    /// Puts notifications back to unread; the assistant's Undo of "mark as read". `note` is its journal row, written in the
    /// same transaction.
    async fn mark_unread(&self, ids: &[Uuid], note: Option<&ChangeNote>) -> Result<(), AppError>;
    /// How the owner routed each event (Settings → Notifications).
    async fn alert_routing(&self) -> Result<OwnerAlerts, AppError>;
    /// Holds a stored notification for the next weekly digest.
    async fn hold_for_digest(&self, notification_id: Uuid) -> Result<(), AppError>;
    /// Queues a plain email to the owner for a notification already stored, to be sent by the outbox worker.
    async fn queue_alert_email(
        &self,
        notification_id: Uuid,
        to: &str,
        subject: &str,
        text: &str,
    ) -> Result<(), AppError>;
}

// ── Newsletter subscribers (double opt-in) ────────────────────────────────────────

pub struct Subscriber {
    pub email: String,
    pub token: String,
}

/// What following a confirmation link did.
#[derive(Debug, PartialEq, Eq)]
pub enum ConfirmOutcome {
    /// Confirmed. `newly` is false when the link was opened a second time, which is harmless.
    Confirmed {
        newly: bool,
    },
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
    /// Subscribers who chose the digest are left out while `digest_offered`: their post
    /// arrives in it instead. Once the digest is switched off they get every post again.
    async fn recipients_for(
        &self,
        document_slug: &str,
        topic: Option<&str>,
        digest_offered: bool,
    ) -> Result<Vec<Subscriber>, AppError>;
    /// Switches a subscriber to the digest, or back to one email per post. Returns false
    /// for an unknown token.
    async fn set_digest(&self, token: &str, digest: bool) -> Result<bool, AppError>;
    /// Narrows a subscription to one topic, or back to everything with `None`.
    /// Returns false for an unknown token.
    async fn set_topics(&self, token: &str, topic: Option<&str>) -> Result<bool, AppError>;
    async fn count_confirmed(&self) -> Result<i64, AppError>;
    /// Addresses that signed up and haven't clicked the confirmation link yet.
    async fn count_pending(&self) -> Result<i64, AppError>;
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
    /// Nothing refers to it, not even an older version or the Trash, so deleting it breaks nothing.
    pub unused: bool,
    /// How many places show it as the site stands: pages, unpublished changes, words set aside, the site's settings.
    pub places: i64,
    /// Made by an image generator rather than uploaded; the prompt is stored with it.
    pub generated: bool,
}

#[allow(async_fn_in_trait)]
pub trait MediaRepository {
    /// Labels an uploaded picture as generated and stores the prompt it came from.
    async fn mark_generated(&self, url: &str, prompt: &str) -> Result<(), AppError>;
    async fn insert(
        &self,
        url: &str,
        original_name: &str,
        mime: &str,
        byte_size: i64,
    ) -> Result<(), AppError>;
    async fn list(&self) -> Result<Vec<MediaAsset>, AppError>;
    /// Puts a removed row back with its original upload time. `false` when something already holds that url.
    async fn restore(
        &self,
        url: &str,
        original_name: &str,
        mime: &str,
        byte_size: i64,
        created_at: OffsetDateTime,
    ) -> Result<bool, AppError>;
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
    async fn put(&self, key: &str, value: &JsonValue) -> Result<(), AppError> {
        self.put_noted(key, value, None).await
    }
    /// `put` that also writes `note` (the assistant's journal row) in the same transaction, so the setting and the record of
    /// it stand or fall together.
    async fn put_noted(
        &self,
        key: &str,
        value: &JsonValue,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError>;
    /// Removes a saved value, so the next read is the default again.
    async fn delete(&self, key: &str) -> Result<(), AppError>;
}

// ── Analytics (the Analytics board's read side; request capture and pruning stay
// free functions in `infra::analytics`, out of this port's scope) ──

/// A page view as it opens: who came from where, before anything is known about
/// how long they stay. `view_id` is the browser's id for the view, so the closing
/// report can find this row.
pub struct OpenedView<'a> {
    pub view_id: Uuid,
    pub path: &'a str,
    pub referrer_class: &'a str,
    pub referrer_host: Option<&'a str>,
    pub device: &'a str,
    pub visitor_hash: &'a str,
    pub country: Option<&'a str>,
}

/// Which page views a Readers query counts: a window, and optionally only the
/// pages of one topic.
pub struct ViewFilter<'a> {
    pub start: OffsetDateTime,
    pub end: OffsetDateTime,
    /// `None` counts every path; `Some` only these (a topic's pages).
    pub paths: Option<&'a [String]>,
}

/// One post's page views in a window, optionally counting the demo rows too.
pub struct PostViewFilter<'a> {
    pub path: &'a str,
    pub start: OffsetDateTime,
    pub end: OffsetDateTime,
    pub include_demo: bool,
}

/// What the reader's browser reports when a view closes.
pub struct ClosedView<'a> {
    pub read_ms: Option<i32>,
    pub depth: Option<ReadDepth>,
    pub reread: Option<&'a Reread>,
}

/// The paragraph of one post that the most views went back to.
pub struct MostReread {
    pub paragraph: i16,
    pub section: Option<String>,
    /// Views that went back to this paragraph.
    pub views: i64,
}

/// What one post's views add up to.
pub struct PostTotals {
    pub visitors: i64,
    pub views: i64,
    pub depth: DepthCounts,
    /// Median time on the page over the views that reported one.
    pub median_read_ms: Option<i32>,
}

/// Where one post's views came from, before small counts are hidden.
pub struct PostReferrers {
    pub classes: Vec<(String, i64)>,
    pub hosts: Vec<(String, i64)>,
}

/// Visitors, views and how far they read, over a filter.
pub struct ReaderTotals {
    pub visitors: i64,
    pub views: i64,
    pub depth: DepthCounts,
}

/// One step of the visitors chart, with the page most viewed in it.
#[derive(sqlx::FromRow)]
pub struct VisitorStep {
    pub bucket: OffsetDateTime,
    pub visitors: i64,
    pub views: i64,
    pub measured: i64,
    pub finished: i64,
    pub top_path: Option<String>,
}

/// A page's views and how far they read, most viewed first.
pub struct ContentStat {
    pub path: String,
    pub views: i64,
    pub depth: DepthCounts,
}

/// Pages open right now and how many readers each has.
#[derive(sqlx::FromRow)]
pub struct OpenPage {
    pub path: String,
    pub readers: i64,
    pub country: Option<String>,
}

/// Subscribers, and the last new-post email.
pub struct NewsletterStats {
    pub confirmed: i64,
    pub pending: i64,
    pub confirmed_since: i64,
    /// Running confirmed totals per day over the window, oldest first.
    pub confirmed_by_day: Vec<i64>,
    pub last_issue: Option<NewsletterIssue>,
}

/// One new-post email, sent to every confirmed subscriber.
#[derive(sqlx::FromRow)]
pub struct NewsletterIssue {
    pub title: String,
    pub queued_at: OffsetDateTime,
    pub recipients: i64,
    pub delivered: i64,
}

/// One step of the Server view's request charts.
#[derive(sqlx::FromRow)]
pub struct RequestStep {
    /// 0-based position from the start of the range.
    pub step: i64,
    pub requests: i64,
    pub errors: i64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
}

/// Request count, errors and mean latency over a window.
#[derive(sqlx::FromRow)]
pub struct RequestTotals {
    pub requests: i64,
    pub errors: i64,
    pub avg_ms: f64,
}

/// A route's tail latency.
#[derive(sqlx::FromRow)]
pub struct RouteLatency {
    pub method: String,
    pub path: String,
    pub p95_ms: f64,
    pub p99_ms: f64,
    pub calls: i64,
}

/// A recent request, newest first.
#[derive(sqlx::FromRow)]
pub struct LogRow {
    pub method: String,
    pub path: String,
    pub status: i16,
    pub latency_ms: i32,
}

/// The database's size and its largest tables' row counts.
#[derive(sqlx::FromRow)]
pub struct DatabaseStats {
    pub size_bytes: i64,
    pub documents: i64,
    pub chunks: i64,
    pub page_views: i64,
}

#[allow(async_fn_in_trait)]
pub trait AnalyticsRepository {
    /// Records a view as it opens. A repeated `view_id` is ignored.
    async fn open_view(&self, view: &OpenedView<'_>) -> Result<(), AppError>;
    /// Records how long a view lasted and how far it was read. Unknown ids are
    /// ignored; a known one returns the page it was on.
    async fn close_view(
        &self,
        view_id: Uuid,
        report: &ClosedView<'_>,
    ) -> Result<Option<String>, AppError>;
    /// Views per minute since `since`, for the live sparkline. Minutes without a view are absent.
    async fn views_per_minute(
        &self,
        since: OffsetDateTime,
    ) -> Result<Vec<(OffsetDateTime, i64)>, AppError>;

    /// Whether any page view was ever recorded: the board's empty state is for a
    /// site nobody has visited yet, not for a quiet day.
    async fn has_views(&self) -> Result<bool, AppError>;
    async fn reader_totals(&self, filter: &ViewFilter<'_>) -> Result<ReaderTotals, AppError>;
    async fn post_totals(&self, filter: &PostViewFilter<'_>) -> Result<PostTotals, AppError>;
    /// The paragraph most views went back to, whatever its count; `None` when no view reported one.
    async fn post_most_reread(
        &self,
        filter: &PostViewFilter<'_>,
    ) -> Result<Option<MostReread>, AppError>;
    /// Distinct readers of one post per `bucket`; steps without a view are absent.
    async fn post_readers_by_step(
        &self,
        filter: &PostViewFilter<'_>,
        bucket: Bucket,
    ) -> Result<Vec<(OffsetDateTime, i64)>, AppError>;
    async fn post_referrers(&self, filter: &PostViewFilter<'_>) -> Result<PostReferrers, AppError>;
    /// Subscribers who confirmed in `[start, end)`.
    async fn subscribers_confirmed_between(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<i64, AppError>;
    async fn visitors_by_step(
        &self,
        filter: &ViewFilter<'_>,
        bucket: Bucket,
    ) -> Result<Vec<VisitorStep>, AppError>;
    async fn top_content(
        &self,
        filter: &ViewFilter<'_>,
        limit: i64,
    ) -> Result<Vec<ContentStat>, AppError>;
    /// Views of each path in `paths` across `segments` equal slices of the window.
    async fn views_by_segment(
        &self,
        filter: &ViewFilter<'_>,
        paths: &[String],
        segments: i32,
    ) -> Result<Vec<(String, i32, i64)>, AppError>;
    /// Views per referrer host, or per class when there is no host.
    async fn referrers(
        &self,
        filter: &ViewFilter<'_>,
        limit: i64,
    ) -> Result<Vec<(String, bool, i64)>, AppError>;
    /// Views per ISO weekday and hour in the IANA time zone `zone`: the Readers
    /// heatmap and the Calendar's best publishing slots.
    async fn reading_hours(
        &self,
        filter: &ViewFilter<'_>,
        zone: &str,
    ) -> Result<Vec<HourlyViews>, AppError>;
    /// Every path's views over a window, unfiltered (topic counts, Library views).
    async fn views_by_path(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;
    /// Views opened since `since` that have not closed yet.
    async fn open_pages(&self, since: OffsetDateTime) -> Result<Vec<OpenPage>, AppError>;
    async fn newsletter_stats(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<NewsletterStats, AppError>;
    /// The most recent new-post email, `None` before the first.
    async fn last_newsletter_issue(&self) -> Result<Option<NewsletterIssue>, AppError>;
    /// (reactions per kind, comments) over a window.
    async fn engagement(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<(Vec<(String, i64)>, i64), AppError>;
    /// One post's reactions per kind over a window.
    async fn post_reactions(
        &self,
        slug: &str,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError>;

    async fn request_steps(
        &self,
        range: ServerRange,
        end: OffsetDateTime,
    ) -> Result<Vec<RequestStep>, AppError>;
    async fn request_totals(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<RequestTotals, AppError>;
    async fn slowest_routes(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<RouteLatency>, AppError>;
    async fn recent_requests(&self, limit: i64) -> Result<Vec<LogRow>, AppError>;
    async fn database_stats(&self) -> Result<DatabaseStats, AppError>;
}

/// Why a cited page could not be read; the words are shown to the author under "could not read it".
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SourceUnreadable(pub String);

/// Reads the plain text of a page a claim cites: a web page, or one of the author's own posts (`[[slug]]`).
#[allow(async_fn_in_trait)]
pub trait SourceReader: Send + Sync {
    async fn read(&self, address: &str) -> Result<String, SourceUnreadable>;
}

/// What a finished sandbox run left behind.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct RunReport {
    pub stdout: String,
    pub stderr: String,
    /// `None` when the process was killed (timeout, output cap) instead of exiting.
    pub exit_code: Option<i32>,
    pub timed_out: bool,
    pub output_truncated: bool,
    pub duration_ms: u64,
}

impl RunReport {
    /// Exited 0 on its own: not killed, not cut off.
    pub fn succeeded(&self) -> bool {
        self.exit_code == Some(0) && !self.timed_out && !self.output_truncated
    }
}

/// Why a run produced no report.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CodeRunError {
    /// Every sandbox slot is taken right now; trying again in a moment can work.
    #[error("the sandbox is busy")]
    Busy,
    /// The runner is not reachable or turned the request away.
    #[error("the sandbox is unavailable: {0}")]
    Unavailable(String),
    /// The runner took the request but could not run the code (image missing, Docker down).
    #[error("the sandbox could not run the code: {0}")]
    SandboxFailed(String),
}

/// Runs code in the sandbox and waits for the whole run: the draft checks want a finished report, not a stream.
#[allow(async_fn_in_trait)]
pub trait CodeRunner: Send + Sync {
    async fn run(&self, request: &runner::RunRequest) -> Result<RunReport, CodeRunError>;
}

/// An index that lists works a post could cite (arXiv, an RFC archive, a documentation site, a talk archive, a
/// configured web-search provider). It only names candidates: each one is opened and its title checked before it
/// is offered, so a source never decides what is shown on its own word.
#[allow(async_fn_in_trait)]
pub trait ReferenceSource: Send + Sync {
    /// What the card says was searched.
    fn name(&self) -> &'static str;
    /// Candidates for a topic phrase. `Err` means the index could not be asked (down, refused, an unreadable
    /// answer), which the card reports; an index with nothing to say answers `Ok` with an empty list.
    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable>;
}

/// An index that did not answer, so "nothing found" would be a wrong thing to report.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SourceUnavailable;

/// A post's Discussion on the host: its node id and its page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThreadRef {
    pub id: String,
    pub url: String,
}

/// Why a reader's request to the Discussion host did not happen.
#[derive(Debug, thiserror::Error)]
pub enum DiscussionError {
    /// The reader's GitHub sign-in no longer works.
    #[error("sign in with GitHub again")]
    SignedOut,
    /// The thread, or the comment answered, is not there any more.
    #[error("that thread or comment is no longer there")]
    ThreadGone,
    /// GitHub said no; the words are safe to show.
    #[error("{0}")]
    Refused(String),
    #[error("GitHub could not be reached; try again")]
    Unreachable,
    #[error(transparent)]
    Server(#[from] AppError),
}

/// Where comments live. `reader` is a signed-in reader's own token: what they write is theirs.
#[allow(async_fn_in_trait)]
pub trait DiscussionHost {
    /// `None` when the thread was deleted.
    async fn read_thread(
        &self,
        repo: &RepoName,
        thread_id: &str,
        reader: Option<&str>,
    ) -> Result<Option<Thread>, DiscussionError>;
    /// Opens a Discussion as the site itself.
    async fn open_thread(
        &self,
        repo: &RepoName,
        title: &str,
        body: &str,
    ) -> Result<ThreadRef, DiscussionError>;
    async fn add_comment(
        &self,
        reader: &str,
        thread_id: &str,
        reply_to: Option<&str>,
        body: &CommentBody,
    ) -> Result<(), DiscussionError>;
    /// The `owner/name` of the repository a comment lives in; `None` when `comment_id` is not a
    /// Discussion comment.
    async fn comment_repository(
        &self,
        reader: &str,
        comment_id: &str,
    ) -> Result<Option<String>, DiscussionError>;
    async fn edit_comment(
        &self,
        reader: &str,
        comment_id: &str,
        body: &CommentBody,
    ) -> Result<(), DiscussionError>;
    async fn delete_comment(&self, reader: &str, comment_id: &str) -> Result<(), DiscussionError>;
    /// Adds or takes back one reaction on a comment.
    async fn set_reaction(
        &self,
        reader: &str,
        comment_id: &str,
        kind: ReactionKind,
        on: bool,
    ) -> Result<(), DiscussionError>;
}

/// Which Discussion belongs to which post.
#[allow(async_fn_in_trait)]
pub trait ThreadStore {
    async fn find(
        &self,
        document_id: Uuid,
        repo: &RepoName,
    ) -> Result<Option<ThreadRef>, DiscussionError>;
    async fn remember(
        &self,
        document_id: Uuid,
        repo: &RepoName,
        thread: &ThreadRef,
    ) -> Result<(), DiscussionError>;
}
