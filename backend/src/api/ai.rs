//! AI settings — admin-only both directions (unlike `theme.rs`'s public `GET`,
//! nothing here is needed to render a public page). `GET` masks the stored API
//! key; `PUT` only overwrites it when a real new value is submitted.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, ContentRepository, EmbeddingProvider, Role};
use crate::domain::{
    AiProviderKind, AiSettings, AiSettingsView, EmbeddingProviderKind, EmbeddingSettings,
    EmbeddingSettingsView,
};
use crate::infra::ai;
use crate::infra::ai_chat::{self, MessageRow};
use crate::infra::embeddings_repo;
use crate::infra::notifications::{NotificationHub, insert_notification};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::{self, PgContentRepository};

/// Every AI call site is admin-only already, but "authenticated" isn't "free
/// to hammer" — each request costs real money against a real provider, and
/// `reindex` in particular re-embeds the whole corpus. Keyed by IP (same
/// convention as the public rate-limited endpoints) rather than a fixed key,
/// so one runaway client/tab doesn't starve a legitimate second session.
fn check_ai_rate_limit(
    limiter: &RateLimiter,
    headers: &HeaderMap,
    bucket: &str,
    max: usize,
    window: Duration,
) -> Result<(), ApiError> {
    if limiter.allow(&format!("ai:{bucket}:{}", client_ip(headers)), max, window) {
        Ok(())
    } else {
        Err(ApiError::TooManyRequests)
    }
}

/// A whole document (edit-whole-document `suggest`, or a doc-context payload
/// from the editor) can legitimately be long, but an unbounded body is still
/// a free way to inflate the request forwarded to the configured AI provider
/// (cost) or to wedge the request past whatever the provider itself accepts.
/// ~100k chars covers a genuinely long article with room to spare.
const MAX_DOCUMENT_LEN: usize = 100_000;
/// An instruction/chat message/context snippet is meant to be a sentence or
/// two, not a second document — caps well above realistic use.
const MAX_INSTRUCTION_LEN: usize = 4_000;
const MAX_CONTEXT_LEN: usize = 20_000;
const MAX_CHAT_MESSAGE_LEN: usize = 8_000;
const MAX_TITLE_LEN: usize = 500;

fn check_max_len(field: &str, value: &str, max: usize) -> Result<(), ApiError> {
    if value.chars().count() > max {
        Err(ApiError::BadRequest(format!(
            "{field} must be at most {max} characters"
        )))
    } else {
        Ok(())
    }
}

const KEY: &str = "ai_settings";

#[derive(Serialize)]
pub struct ReindexOut {
    documents: usize,
    failed: usize,
}

/// Re-chunks and re-embeds every document — needed once, for content that
/// existed before RAG shipped (afterwards, `admin::save`'s own hook keeps
/// each document's embeddings current as it's edited). Synchronous, not
/// fire-and-forget: unlike a single save, the caller here is explicitly
/// waiting to know it finished and how many documents failed.
pub async fn reindex(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<ReindexOut>, ApiError> {
    // Re-embeds the whole corpus at real provider cost — a much tighter
    // budget than the per-message endpoints below.
    check_ai_rate_limit(&limiter, &headers, "reindex", 2, Duration::from_secs(3600))?;
    let settings = ai::embeddings::load_settings(&pool).await;
    let docs = PgContentRepository::new(pool.clone()).list_all().await?;

    let mut failed = 0;
    for doc in &docs {
        if let Err(err) =
            ai::pipeline::reembed_document(&pool, &settings, doc.id, &doc.body_markdown).await
        {
            tracing::warn!(document_id = %doc.id, error = %err, "reindex: failed to embed document");
            failed += 1;
        }
    }

    // A summary notification, not one per document — the synchronous response
    // already gives the caller the aggregate count; per-document failures stay
    // log-only (see the `tracing::warn!` above) so a bad run doesn't spam the
    // notification panel.
    let summary_body = format!("{} documents, {failed} failed", docs.len());
    if let Err(err) = insert_notification(
        &pool,
        &hub,
        "reindex_complete",
        "Reindex finished",
        &summary_body,
        Some("/admin/settings/ai"),
        None,
    )
    .await
    {
        tracing::warn!(error = %err, "failed to record reindex-complete notification");
    }

    Ok(Json(ReindexOut {
        documents: docs.len(),
        failed,
    }))
}

async fn load(pool: &PgPool) -> Result<AiSettings, ApiError> {
    let Some(value) = repo::get_setting(pool, KEY).await? else {
        return Ok(AiSettings::default_unconfigured());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match AiSettings shape, using default: {err}");
        AiSettings::default_unconfigured()
    }))
}

pub async fn get_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<AiSettingsView>, ApiError> {
    let settings = load(&pool).await?;
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct AiSettingsUpdate {
    provider: AiProviderKind,
    model: String,
    /// `None`/omitted → keep the currently stored key untouched. `Some("")` →
    /// clear it. `Some(key)` → set it. A save that only changes `provider`/`model`
    /// never has to resend the real key, so it never has to leave the client again.
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    base_url: Option<String>,
}

pub async fn put_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AiSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let api_key = match req.api_key {
        Some(key) if !key.trim().is_empty() => Some(key),
        Some(_) => None,
        None => load(&pool).await?.api_key,
    };

    let settings = AiSettings {
        provider: req.provider,
        model: req.model,
        api_key,
        base_url: req.base_url,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode AI settings".to_owned()))?;
    repo::put_setting(&pool, KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_embedding_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<EmbeddingSettingsView>, ApiError> {
    let settings = ai::embeddings::load_settings(&pool).await;
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct EmbeddingSettingsUpdate {
    provider: EmbeddingProviderKind,
    model: String,
    /// Same "omit to keep, empty to clear, value to set" contract as
    /// `AiSettingsUpdate::api_key`.
    #[serde(default)]
    api_key: Option<String>,
}

pub async fn put_embedding_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<EmbeddingSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let api_key = match req.api_key {
        Some(key) if !key.trim().is_empty() => Some(key),
        Some(_) => None,
        None => ai::embeddings::load_settings(&pool).await.api_key,
    };

    let settings = EmbeddingSettings {
        provider: req.provider,
        model: req.model,
        api_key,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode embedding settings".to_owned()))?;
    repo::put_setting(&pool, ai::embeddings::SETTINGS_KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Shared across every AI system prompt (suggest + chat) so directive syntax
/// is taught once, consistently, rather than drifting across call sites.
/// Sourced from `frontend/components/editor/insertTemplates.ts` — the
/// author-facing "Insert block" menu's own template strings are the
/// authoritative syntax, not a re-derived description of it. Covers every
/// directive the editor's own "Insert block" menu offers, split into general
/// content (any post/wiki chapter) and portfolio/case-study-only (project
/// pages) so the model doesn't reach for a `:::hero` in a blog post.
const DIRECTIVE_REFERENCE: &str = r#"

This site also supports ":::name ... :::" directive blocks for richer content beyond plain
markdown. Use them where they genuinely fit, and preserve any that already exist in text you're
editing rather than flattening them to plain markdown.

General content directives (any post or wiki chapter):
- :::callout "Title"
  Body text.
  ::: — a highlighted note/warning box
- :::aside 🦀 "Title"
  Body text.
  ::: — a character/personal-note aside (emoji + display name)
- :::quote "Attribution"
  Quoted text.
  ::: — a pull quote
- :::details "Summary"
  Hidden body.
  ::: — a collapsible spoiler/details block
- :::timeline
  YEAR Title — description (one entry per line)
  :::
- :::cards
  :::card color "name" "subtitle"
  - bullet point
  Description sentence.
  :::
  ::: — a grid of cards (color is one of: blue, teal, green, purple, amber, pink)
- :::grid
  :::gitem "Component"
  What it does.
  :::
  ::: — a coverage grid of short item/description pairs
- :::signals
  :::signal "Decision"
  Why it was made.
  :::
  ::: — a list of labeled design signals/decisions
- :::accordion N "Phase title" "subtitle"
  :::decision "Decision"
  Reasoning.
  :::
  ::: — expandable phase sections, N is a 1-based step number
- :::tabs
  :::tab "Tab label"
  :::concept micro "Concept name"
  Explanation.
  :::
  :::
  ::: — tabbed concept groups (micro is a short domain tag)
- :::matrix
  | From → To | Protocol | Notes |
  |---|---|---|
  | a → b | gRPC | note |
  ::: — a markdown table wrapped as a "communication matrix"
- :::stack
  crate-or-tool | one-line role
  ::: — a tech-stack list, one "name | role" per line
- :::meta-pills
  Label | Value
  ::: — small labeled fact pills, one "label | value" per line
- :::mermaid
  graph TD
    A[Client] --> B[Gateway]
  ::: — a Mermaid diagram (any valid Mermaid syntax as the body)
- :::diagram
  <svg ...>...</svg>
  ::: — a hand-authored inline SVG diagram
- :::diagram-sequence
  :::step "Step 1"
  <svg ...>...</svg>
  :::
  :::step "Step 2"
  <svg ...>...</svg>
  :::
  ::: — a multi-step, navigable diagram sequence (each step its own SVG)
- :::section name here
  ::: — a plain section-label divider (no title quoting, just the label text)

Portfolio/case-study-page-only directives (only use these if the document is
already a project page — i.e. it already uses one of these — never introduce
them into a regular post/wiki chapter):
- :::hero "Eyebrow text" "Title — [[accented half]]"
  One-paragraph summary.
  ---
  Label | Value
  ::: — the page hero; also switches the page to the wide portfolio layout
- :::rainbow
  ::: — a decorative gradient divider
- :::comm-table
  from → to | protocol | mode | pattern | failure behavior
  ::: — a structured service-communication table, one row per line
- :::signal-list
  :::sig category kind
  Explanation.
  :::
  ::: — tagged signal callouts (kind is one of: db, warn, info, …)
- :::footer-links
  Label | href
  ::: — case-study footer navigation links, one "label | href" per line
"#;

const SUGGEST_SYSTEM_PROMPT_EDIT_BASE: &str = "You are an editing assistant embedded in a \
    technical blog's article editor. You are given a SNIPPET of markdown prose selected by the \
    author (a sentence or a few paragraphs, not the whole document), an instruction for how to \
    change it, and (optionally) the surrounding document for context. Return ONLY the \
    replacement text for the selected snippet — no preamble, no explanation, no markdown code \
    fences, no surrounding quotes. Your entire response is inserted verbatim in place of the \
    selection, so anything else you write becomes part of the published article.";

/// Used when `SuggestReq::text` is empty — no selection exists to transform,
/// only a cursor position, so the model is generating new content rather
/// than editing existing content. A distinct prompt rather than reusing the
/// edit one with an empty "Selected text:" section, which invited the model
/// to treat the empty snippet as something to preserve/reference.
const SUGGEST_SYSTEM_PROMPT_GENERATE_BASE: &str = "You are a writing assistant embedded in a \
    technical blog's article editor. The author has placed their cursor somewhere in a \
    document (with no text selected) and given an instruction for what to write there. You are \
    optionally given the surrounding document for context/continuity. Return ONLY the new \
    markdown content to insert at the cursor — no preamble, no explanation, no markdown code \
    fences, no surrounding quotes. Your entire response is inserted verbatim, so anything else \
    you write becomes part of the published article.";

/// Used when `SuggestReq::whole_document` is true — `text` is the ENTIRE
/// document, not a snippet. A real, distinct failure mode this guards
/// against (seen live): reusing the snippet-edit prompt here caused the
/// model to treat the whole document as something replaceable-by-summary,
/// and a hardcoded 2048-token budget silently truncated whatever it did
/// generate — together, "improve this doc" on a real article came back as a
/// few lines replacing the entire piece. This prompt states explicitly that
/// unrelated sections must be preserved verbatim, and the caller gives this
/// mode a much larger token budget (see `suggest`).
const SUGGEST_SYSTEM_PROMPT_WHOLE_DOC_BASE: &str = "You are an editing assistant embedded in a \
    technical blog's article editor. You are given the ENTIRE current document — not a snippet \
    — and an instruction for how to change it. Your response must be the COMPLETE replacement \
    document: every section, paragraph, and directive block not specifically targeted by the \
    instruction must be preserved verbatim. Do not summarize, shorten, condense, or omit any \
    part of the document the instruction didn't ask you to change — only make the specific \
    change(s) requested. Return ONLY the new document body — no preamble, no explanation, no \
    markdown code fences, no surrounding quotes, no meta-commentary about what you changed. \
    Your entire response replaces the whole document verbatim.";

enum SuggestMode {
    Generate,
    EditSnippet,
    EditWholeDocument,
}

fn suggest_system_prompt(mode: &SuggestMode) -> String {
    let base = match mode {
        SuggestMode::Generate => SUGGEST_SYSTEM_PROMPT_GENERATE_BASE,
        SuggestMode::EditSnippet => SUGGEST_SYSTEM_PROMPT_EDIT_BASE,
        SuggestMode::EditWholeDocument => SUGGEST_SYSTEM_PROMPT_WHOLE_DOC_BASE,
    };
    format!("{base}{DIRECTIVE_REFERENCE}")
}

#[derive(Deserialize)]
pub struct SuggestReq {
    #[serde(default)]
    text: String,
    instruction: String,
    #[serde(default)]
    context: Option<String>,
    /// True for the toolbar "✦ AI" button and Cmd+K's "Fix grammar"/"Improve
    /// this doc" — `text` is the whole document, not a selected snippet.
    /// Changes both the system prompt (must preserve untouched sections
    /// verbatim, not summarize) and the token budget (a whole document needs
    /// far more room than a snippet or a cursor-insert).
    #[serde(default)]
    whole_document: bool,
}

#[derive(Serialize)]
pub struct SuggestOut {
    suggestion: String,
}

/// Single-shot: apply an instruction to a selection (BubbleMenu), generate
/// new content at a cursor with no selection (`/ai` slash command, `text`
/// empty), or edit the whole document (toolbar "✦ AI", Cmd+K's fixed
/// commands, `whole_document: true`) — see `SuggestMode`. One request, one
/// response; no chat history.
pub async fn suggest(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<SuggestReq>,
) -> Result<Json<SuggestOut>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "suggest", 30, Duration::from_secs(60))?;
    check_max_len("text", &req.text, MAX_DOCUMENT_LEN)?;
    check_max_len("instruction", &req.instruction, MAX_INSTRUCTION_LEN)?;
    if let Some(context) = req.context.as_deref() {
        check_max_len("context", context, MAX_CONTEXT_LEN)?;
    }
    let settings = load(&pool).await?;
    let generating = req.text.trim().is_empty();
    let mode = if generating {
        SuggestMode::Generate
    } else if req.whole_document {
        SuggestMode::EditWholeDocument
    } else {
        SuggestMode::EditSnippet
    };

    let mut user_content = String::new();
    if let Some(context) = req.context.as_deref().filter(|c| !c.trim().is_empty()) {
        user_content.push_str("Surrounding document (for context only — do not repeat it back):\n");
        user_content.push_str(context.trim());
        user_content.push_str("\n\n---\n\n");
    }
    user_content.push_str("Instruction: ");
    user_content.push_str(req.instruction.trim());
    if !generating {
        let label = if req.whole_document {
            "Document"
        } else {
            "Selected text"
        };
        user_content.push_str(&format!("\n\n{label}:\n"));
        user_content.push_str(&req.text);
    }

    // A snippet or a cursor-insert rarely needs more than a paragraph or two;
    // a whole-document edit needs enough room to reproduce every untouched
    // section plus whatever the instruction adds — 2048 tokens (roughly
    // 1500 words) previously meant a real article got silently truncated,
    // which read as "the AI deleted my document."
    let max_tokens = match mode {
        SuggestMode::EditWholeDocument => 8192,
        SuggestMode::Generate | SuggestMode::EditSnippet => 2048,
    };

    // Only a whole-document edit benefits from corpus-wide retrieval — a
    // selection or cursor-insert already has all the context it needs in
    // `user_content`, and embedding every keystroke-driven suggest call would
    // be pure latency/cost for no benefit.
    let mut system_content = suggest_system_prompt(&mode);
    if matches!(mode, SuggestMode::EditWholeDocument) {
        let query = format!(
            "{} {}",
            req.instruction,
            req.text.chars().take(500).collect::<String>()
        );
        let (site_context, _sources) = retrieve_context(&pool, &query).await;
        system_content.push_str(&format!(
            "\n\nRelevant excerpts from the rest of the site (for consistency/cross-referencing \
             only — may be incomplete or empty):\n{site_context}"
        ));
    }

    let ai_req = AiRequest {
        messages: vec![
            AiMessage {
                role: Role::System,
                content: system_content,
            },
            AiMessage {
                role: Role::User,
                content: user_content,
            },
        ],
        max_tokens,
    };

    let suggestion = ai::complete(&settings, ai_req).await?;
    Ok(Json(SuggestOut { suggestion }))
}

// ── Cmd+K AI chat (persistent conversations) ────────────────────────────────

const CHAT_MAX_TOKENS: u32 = 2048;
/// How many chunks a retrieval call pulls in — enough for the model to ground
/// an answer in a few different posts' worth of context without dominating
/// the prompt.
const RETRIEVAL_TOP_K: i64 = 6;

/// The document currently open in the editor, if the chat was opened from an
/// editor page — sent fresh per-request from the client's live editor state,
/// never persisted to `ai_messages` (unlike the rest of the turn): re-sending
/// the whole document on every historical message would bloat storage for no
/// benefit, since only the *current* state of the doc being discussed matters.
#[derive(Deserialize)]
pub struct DocContext {
    title: String,
    body: String,
}

fn chat_system_prompt(site_context: &str, doc_context: Option<&DocContext>) -> String {
    let mut prompt = format!(
        "You are an AI assistant embedded in the admin panel of genuine.dev, a technical \
         blog/portfolio/wiki CMS. You help the owner brainstorm article ideas, answer \
         questions about their own existing content, and think through writing/editing \
         decisions. Answer concisely and practically — this is a working tool, not a \
         chat companion. When relevant, reference the owner's existing posts/wiki chapters \
         by title rather than suggesting something that duplicates them.\n\n\
         Relevant excerpts from the site, retrieved for this question (may be incomplete or \
         empty — don't claim something doesn't exist on the site just because it's absent \
         here):\n{site_context}"
    );
    if let Some(doc) = doc_context {
        prompt.push_str(&format!(
            "\n\nThe owner currently has this document open in the editor — when they say \
             \"this\"/\"this doc\"/\"this article\" without naming something else, assume \
             they mean it:\n\nTitle: {}\n\n{}",
            doc.title, doc.body
        ));
    }
    prompt.push_str(DIRECTIVE_REFERENCE);
    prompt
}

/// Real retrieval over the corpus (RAG Phase 4) — embeds `query`, pulls the
/// top-k most similar stored chunks, and formats them with enough source
/// attribution (title + slug) for the model to reference or link to them.
/// Never fails the caller's request: an unconfigured/failing embedding
/// provider degrades to "no site context", not a broken chat/suggest call —
/// retrieval is an enhancement, not a dependency.
/// A source the model was actually shown for a given reply — surfaced in the
/// Cmd+K chat UI so "is this grounded in real content or hallucinated" is
/// verifiable, not just asserted by the system prompt.
#[derive(Debug, Clone, Serialize)]
pub struct SourceRef {
    title: String,
    slug: String,
}

async fn retrieve_context(pool: &PgPool, query: &str) -> (String, Vec<SourceRef>) {
    if query.trim().is_empty() {
        return ("(no query to search against)".to_owned(), Vec::new());
    }

    let settings = ai::embeddings::load_settings(pool).await;
    let provider = ai::embeddings::RigEmbeddingProvider::new(settings.clone());
    let query_embedding = match provider.embed(vec![query.to_owned()]).await {
        Ok(mut vectors) => vectors.pop(),
        Err(err) => {
            tracing::debug!("retrieval embedding failed, continuing without site context: {err}");
            None
        }
    };
    let Some(query_embedding) = query_embedding else {
        return (
            "(no site context available — embedding provider not configured)".to_owned(),
            Vec::new(),
        );
    };

    let chunks = match embeddings_repo::search_similar(
        pool,
        query_embedding,
        &settings.model,
        RETRIEVAL_TOP_K,
    )
    .await
    {
        Ok(chunks) => chunks,
        Err(err) => {
            tracing::warn!("retrieval search failed, continuing without site context: {err}");
            return ("(no site context available)".to_owned(), Vec::new());
        }
    };
    if chunks.is_empty() {
        return (
            "(no relevant content found — corpus may not be indexed yet; try \
             POST /admin/ai/reindex)"
                .to_owned(),
            Vec::new(),
        );
    }

    let mut out = String::new();
    let mut sources = Vec::new();
    for chunk in chunks {
        out.push_str(&format!(
            "- from \"{}\" (/{}): {}\n",
            chunk.document_title,
            chunk.document_slug,
            chunk.chunk_text.trim()
        ));
        if !sources
            .iter()
            .any(|s: &SourceRef| s.slug == chunk.document_slug)
        {
            sources.push(SourceRef {
                title: chunk.document_title,
                slug: chunk.document_slug,
            });
        }
    }
    (out, sources)
}

fn role_from_stored(role: &str) -> Role {
    match role {
        "system" => Role::System,
        "assistant" => Role::Assistant,
        // Every row was written by this same module with one of the three
        // known values, so "user" and anything unexpected both default to
        // it — that default should never actually be hit.
        _ => Role::User,
    }
}

fn role_to_stored(role: Role) -> &'static str {
    match role {
        Role::System => "system",
        Role::User => "user",
        Role::Assistant => "assistant",
    }
}

/// First few words of the opening message — good enough as a resumable-list
/// label; the owner isn't going to rename conversations for a v1 chat.
fn derive_title(message: &str) -> String {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return "New chat".to_owned();
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() > 60 {
        let truncated: String = chars[..60].iter().collect();
        format!("{}…", truncated.trim_end())
    } else {
        trimmed.to_owned()
    }
}

#[derive(Serialize)]
pub struct ConversationSummary {
    id: Uuid,
    title: String,
    updated_at: String,
}

#[derive(Serialize)]
pub struct ChatMessageOut {
    role: String,
    content: String,
    /// Which posts retrieval actually drew on for this reply — only ever
    /// populated for the assistant message a live turn just produced (see
    /// `attach_sources`), never persisted or reconstructed for history
    /// reloaded from `ai_messages`. Empty, not `null`, when there's nothing
    /// to attribute (no retrieval config, or a plain non-content question).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    sources: Vec<SourceRef>,
}

#[derive(Serialize)]
pub struct ConversationDetail {
    id: Uuid,
    title: String,
    messages: Vec<ChatMessageOut>,
}

fn format_timestamp(ts: time::OffsetDateTime) -> String {
    ts.format(&Rfc3339).unwrap_or_default()
}

async fn conversation_detail(
    pool: &PgPool,
    id: Uuid,
    title: String,
) -> Result<ConversationDetail, ApiError> {
    let rows = ai_chat::list_messages(pool, id).await?;
    Ok(ConversationDetail {
        id,
        title,
        messages: rows.into_iter().map(message_out).collect(),
    })
}

/// Attaches `sources` to the last message in an otherwise-freshly-reloaded
/// `ConversationDetail` — that last message is always the assistant reply
/// `run_chat_turn` just appended, so this is the one place a live turn's
/// retrieval sources actually reach the response.
fn attach_sources(mut detail: ConversationDetail, sources: Vec<SourceRef>) -> ConversationDetail {
    if let Some(last) = detail.messages.last_mut() {
        last.sources = sources;
    }
    detail
}

fn message_out(row: MessageRow) -> ChatMessageOut {
    ChatMessageOut {
        role: row.role,
        content: row.content,
        sources: Vec::new(),
    }
}

pub async fn list_conversations(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<ConversationSummary>>, ApiError> {
    let rows = ai_chat::list_conversations(&pool, 100).await?;
    Ok(Json(
        rows.into_iter()
            .map(|r| ConversationSummary {
                id: r.id,
                title: r.title,
                updated_at: format_timestamp(r.updated_at),
            })
            .collect(),
    ))
}

pub async fn get_conversation(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<ConversationDetail>, ApiError> {
    let convo = ai_chat::get_conversation(&pool, id)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(conversation_detail(&pool, id, convo.title).await?))
}

pub async fn delete_conversation(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    ai_chat::delete_conversation(&pool, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct ChatMessageReq {
    message: String,
    #[serde(default)]
    doc_context: Option<DocContext>,
}

fn check_chat_message_req(req: &ChatMessageReq) -> Result<(), ApiError> {
    check_max_len("message", &req.message, MAX_CHAT_MESSAGE_LEN)?;
    if let Some(doc) = &req.doc_context {
        check_max_len("doc_context.title", &doc.title, MAX_TITLE_LEN)?;
        check_max_len("doc_context.body", &doc.body, MAX_DOCUMENT_LEN)?;
    }
    Ok(())
}

/// Runs one AI turn against `history` (already includes the just-appended
/// user message) plus the site-context system prompt, and appends the reply.
/// `query` drives retrieval — the just-sent user message, not the whole
/// history, since that's what the owner actually wants grounded right now.
async fn run_chat_turn(
    pool: &PgPool,
    conversation_id: Uuid,
    history: Vec<MessageRow>,
    doc_context: Option<&DocContext>,
    query: &str,
) -> Result<Vec<SourceRef>, ApiError> {
    let settings = load(pool).await?;
    let (site_context, sources) = retrieve_context(pool, query).await;

    let mut messages = vec![AiMessage {
        role: Role::System,
        content: chat_system_prompt(&site_context, doc_context),
    }];
    messages.extend(history.into_iter().map(|m| AiMessage {
        role: role_from_stored(&m.role),
        content: m.content,
    }));

    let reply = ai::chat_complete_with_tools(
        &settings,
        pool,
        AiRequest {
            messages,
            max_tokens: CHAT_MAX_TOKENS,
        },
    )
    .await?;

    ai_chat::append_message(
        pool,
        conversation_id,
        role_to_stored(Role::Assistant),
        &reply,
    )
    .await?;
    Ok(sources)
}

/// Starts a new conversation from an opening message and runs the first AI turn.
pub async fn create_conversation(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<ChatMessageReq>,
) -> Result<Json<ConversationDetail>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "chat", 20, Duration::from_secs(60))?;
    check_chat_message_req(&req)?;
    let title = derive_title(&req.message);
    let convo = ai_chat::create_conversation(&pool, &title).await?;
    let user_message =
        ai_chat::append_message(&pool, convo.id, role_to_stored(Role::User), &req.message).await?;

    let sources = run_chat_turn(
        &pool,
        convo.id,
        vec![user_message],
        req.doc_context.as_ref(),
        &req.message,
    )
    .await?;

    let detail = conversation_detail(&pool, convo.id, title).await?;
    Ok(Json(attach_sources(detail, sources)))
}

/// Appends a message to an existing conversation and runs the next AI turn
/// against the full stored history.
pub async fn add_message(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(req): Json<ChatMessageReq>,
) -> Result<Json<ConversationDetail>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "chat", 20, Duration::from_secs(60))?;
    check_chat_message_req(&req)?;
    let convo = ai_chat::get_conversation(&pool, id)
        .await?
        .ok_or(ApiError::NotFound)?;
    ai_chat::append_message(&pool, id, role_to_stored(Role::User), &req.message).await?;

    let history = ai_chat::list_messages(&pool, id).await?;
    let sources = run_chat_turn(&pool, id, history, req.doc_context.as_ref(), &req.message).await?;

    let detail = conversation_detail(&pool, id, convo.title).await?;
    Ok(Json(attach_sources(detail, sources)))
}

/// Drops the last assistant reply and runs a fresh turn against the same
/// history — a retry, not a new question, so it must not duplicate the
/// user's message that prompted it. No-op-ish (just returns current state)
/// if the conversation doesn't end in an assistant message, since there's
/// nothing to regenerate.
pub async fn regenerate_last(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<ConversationDetail>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "chat", 20, Duration::from_secs(60))?;
    let convo = ai_chat::get_conversation(&pool, id)
        .await?
        .ok_or(ApiError::NotFound)?;

    let mut history = ai_chat::list_messages(&pool, id).await?;
    let Some(last) = history.last() else {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    };
    if last.role != role_to_stored(Role::Assistant) {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    }
    let Some(stale) = history.pop() else {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    };
    ai_chat::delete_message(&pool, stale.id).await?;

    let query = history
        .iter()
        .rev()
        .find(|m| m.role == role_to_stored(Role::User))
        .map(|m| m.content.clone())
        .unwrap_or_default();

    let sources = run_chat_turn(&pool, id, history, None, &query).await?;

    let detail = conversation_detail(&pool, id, convo.title).await?;
    Ok(Json(attach_sources(detail, sources)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derive_title_uses_the_whole_message_when_short() {
        assert_eq!(
            derive_title("What should I write about next?"),
            "What should I write about next?"
        );
    }

    #[test]
    fn derive_title_falls_back_for_blank_input() {
        assert_eq!(derive_title("   "), "New chat");
    }

    #[test]
    fn derive_title_truncates_a_long_message_at_a_char_boundary() {
        let long = "x".repeat(120);
        let title = derive_title(&long);
        assert_eq!(title.chars().count(), 61); // 60 chars + the "…" marker
        assert!(title.ends_with('…'));
    }

    #[test]
    fn derive_title_truncates_correctly_with_multibyte_characters() {
        // Regression check: an earlier version compared byte lengths against a
        // char-truncated string, which is only coincidentally correct for ASCII —
        // a `café`-laden message has more bytes than chars, so a byte-length
        // comparison would under-truncate. `trim_end` inside `derive_title` can
        // additionally drop trailing whitespace, so this only pins "truncated,
        // valid UTF-8, marked with the ellipsis" rather than an exact length.
        let long = "café1".repeat(30);
        let title = derive_title(&long);
        assert!(title.chars().count() <= 61);
        assert!(title.ends_with('…'));
        assert!(title.chars().count() < long.chars().count());
    }

    #[test]
    fn role_round_trips_through_its_stored_string_form() {
        for role in [Role::System, Role::User, Role::Assistant] {
            assert_eq!(role_from_stored(role_to_stored(role)), role);
        }
    }
}
