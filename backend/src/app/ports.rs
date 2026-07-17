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

/// A tool an `AiProvider` may call. Always empty until a future MCP phase —
/// the field exists now so `complete`'s signature never has to change to add
/// tool-calling later; every call site today just leaves this `Vec::new()`.
#[derive(Debug, Clone)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub input_schema: serde_json::Value,
}

#[derive(Debug, Clone)]
pub struct AiRequest {
    pub messages: Vec<AiMessage>,
    pub max_tokens: u32,
    pub tools: Vec<ToolDefinition>,
}

/// What an `AiProvider` call produced. `ToolCall` has no real caller yet (see
/// `ToolDefinition`) but exists in the shape now so adding one later is
/// additive rather than a breaking change to every Phase 3-5 call site.
#[derive(Debug, Clone)]
pub enum AiOutcome {
    Text(String),
    ToolCall {
        name: String,
        input: serde_json::Value,
        call_id: String,
    },
}

/// A swappable AI backend (Anthropic, OpenAI, an OpenAI-compatible self-hosted
/// model). Not stored as `dyn AiProvider` in `AppState`: `complete` is `async fn`
/// in a trait, which isn't object-safe on stable Rust without boxing every
/// future, and the provider to use is chosen per-request from stored settings
/// rather than fixed at startup — see `infra::ai::complete`, which matches on
/// the configured provider kind instead.
#[allow(async_fn_in_trait)]
pub trait AiProvider: Send + Sync {
    async fn complete(&self, req: AiRequest) -> Result<AiOutcome, AppError>;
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
    async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError>;
    async fn search_published(&self, query: &str) -> Result<Vec<Document>, AppError>;
    async fn count(&self) -> Result<i64, AppError>;
}
