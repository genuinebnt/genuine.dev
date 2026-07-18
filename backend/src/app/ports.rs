//! Ports — the seams where implementations are swapped (storage, rendering).

use crate::domain::Document;
use crate::error::AppError;

/// Something the renderer understood well enough to render, but not the way the
/// author probably meant. Directives have no error path of their own: a malformed
/// block still produces HTML, so without these the author gets no signal at all.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Diagnostic {
    /// 1-based line in the source markdown.
    pub line: usize,
    pub message: String,
}

/// Output of rendering markdown.
pub struct Rendered {
    pub html: String,
    pub reading_min: i32,
    /// Empty when the document is clean. Never fatal — always rendered anyway.
    pub diagnostics: Vec<Diagnostic>,
}

/// Renders markdown to HTML. The registry of rich blocks/directives grows here.
pub trait Renderer: Send + Sync {
    fn render(&self, markdown: &str) -> Rendered;
}

/// Sends transactional email. Dev uses a logging impl; prod swaps a provider.
#[allow(async_fn_in_trait)]
pub trait Mailer: Send + Sync {
    async fn send(&self, to: &str, subject: &str, body: &str) -> Result<(), AppError>;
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

/// Turns text into vectors for similarity search (RAG). Independent of
/// `AiProvider`: Anthropic has no embeddings API, so chat and embeddings are
/// already separate knobs — this lets the two be configured, and swapped,
/// independently (see `domain::EmbeddingSettings`).
#[allow(async_fn_in_trait)]
pub trait EmbeddingProvider: Send + Sync {
    /// Batched — embedding every chunk of a document in one call, not N round trips.
    async fn embed(&self, texts: Vec<String>) -> Result<Vec<Vec<f32>>, AppError>;
}

/// Persistence for content. Swappable (read replica / cache) behind this port.
/// `async fn` in trait is intentional — this is an internal port (static dispatch).
#[allow(async_fn_in_trait)]
pub trait ContentRepository {
    async fn create(&self, doc: &Document) -> Result<(), AppError>;
    /// Insert or update by slug (admin save). Preserves an existing `published_at`.
    async fn upsert(&self, doc: &Document) -> Result<(), AppError>;
    async fn delete(&self, slug: &str) -> Result<(), AppError>;
    /// All documents incl. drafts (admin dashboard).
    async fn list_all(&self) -> Result<Vec<Document>, AppError>;
    /// By slug, any status (admin edit — drafts included).
    async fn get_by_slug(&self, slug: &str) -> Result<Option<Document>, AppError>;
    async fn get_published_by_slug(&self, slug: &str) -> Result<Option<Document>, AppError>;
    async fn list_published_posts(&self) -> Result<Vec<Document>, AppError>;
    /// Newest-first, capped at `limit` in the query itself — for callers that
    /// only ever want a handful (e.g. the chat agent's `list_recent_posts`
    /// tool), rather than fetching every published post to discard most of
    /// them in application code.
    async fn list_recent_published_posts(&self, limit: i64) -> Result<Vec<Document>, AppError>;
    async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError>;
    async fn search_published(&self, query: &str) -> Result<Vec<Document>, AppError>;
    async fn count(&self) -> Result<i64, AppError>;
}
