//! AI settings — admin-only both directions (unlike `theme.rs`'s public `GET`,
//! nothing here is needed to render a public page). `GET` masks the stored API
//! key; `PUT` only overwrites it when a real new value is submitted.
//!
//! Split by concern: `settings` (provider/embedding config + reindex),
//! `suggest` (single-shot editor suggestions), `chat` (Cmd+K persistent
//! conversations). This file holds what's shared across all three —
//! settings loading, rate limiting, input length caps, retrieval, and the
//! directive-syntax reference every system prompt teaches the model.

mod budget;
mod chat;
mod settings;
mod suggest;

pub use budget::{get_features, put_features, test_connection, usage};
pub use chat::{
    add_message, create_conversation, delete_conversation, get_conversation, list_conversations,
    regenerate_last,
};
pub use settings::{
    get_embedding_settings, get_settings, index_status, pause_reindex, put_embedding_settings,
    put_settings, reembed_document, reindex,
};
pub use suggest::suggest;

use std::time::Duration;

use axum::http::HeaderMap;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::AiSettings;
use crate::infra::ai;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::PgSiteSettingsRepository;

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
    limiter
        .check(&format!("ai:{bucket}:{}", client_ip(headers)), max, window)
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })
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

async fn load(pool: &PgPool) -> Result<AiSettings, ApiError> {
    let Some(value) = PgSiteSettingsRepository::new(pool.clone()).get(KEY).await? else {
        return Ok(AiSettings::default_unconfigured());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match AiSettings shape, using default: {err}");
        AiSettings::default_unconfigured()
    }))
}

/// How many chunks a retrieval call pulls in — enough for the model to ground
/// an answer in a few different posts' worth of context without dominating
/// the prompt.
const RETRIEVAL_TOP_K: i64 = 6;

/// A source the model was actually shown for a given reply — surfaced in the
/// Cmd+K chat UI so "is this grounded in real content or hallucinated" is
/// verifiable, not just asserted by the system prompt.
#[derive(Debug, Clone, Serialize)]
pub struct SourceRef {
    title: String,
    slug: String,
}

/// Real retrieval over the corpus (RAG Phase 4) — embeds `query`, pulls the
/// top-k most similar stored chunks, and formats them with enough source
/// attribution (title + slug) for the model to reference or link to them.
/// Never fails the caller's request: an unconfigured/failing embedding
/// provider degrades to "no site context", not a broken chat/suggest call —
/// retrieval is an enhancement, not a dependency.
async fn retrieve_context(pool: &PgPool, query: &str) -> (String, Vec<SourceRef>) {
    if query.trim().is_empty() {
        return ("(no query to search against)".to_owned(), Vec::new());
    }

    let settings = ai::embeddings::load_settings(pool).await;
    let chunks = match ai::embeddings::search_similar(pool, &settings, query, RETRIEVAL_TOP_K).await
    {
        Ok(chunks) => chunks,
        Err(err) => {
            tracing::debug!("retrieval search failed, continuing without site context: {err}");
            return (
                "(no site context available — embedding provider not configured, or the \
                 search itself failed)"
                    .to_owned(),
                Vec::new(),
            );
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
        // Extra signal the model can actually reason with — recency, series
        // position, tags — rather than just enough to attribute the quote.
        // Draft status especially: without it, a chunk from an unpublished
        // draft (embeddings are generated on every save, published or not)
        // would read exactly like live content.
        let mut meta_bits = Vec::new();
        if chunk.document_status == "draft" {
            meta_bits.push("UNPUBLISHED DRAFT".to_owned());
        }
        if let Some(date) = chunk
            .published_at
            .as_deref()
            .and_then(|d| d.split('T').next())
        {
            meta_bits.push(date.to_owned());
        }
        if !chunk.tags.is_empty() {
            meta_bits.push(format!("tags: {}", chunk.tags.join(", ")));
        }
        if let (Some(name), Some(part)) = (&chunk.series_name, chunk.series_part) {
            meta_bits.push(format!("series \"{name}\", part {part}"));
        }
        if let Some(book) = &chunk.wiki_book {
            meta_bits.push(format!("wiki book \"{book}\""));
        }
        let meta_str = if meta_bits.is_empty() {
            String::new()
        } else {
            format!(" [{}]", meta_bits.join(" · "))
        };

        out.push_str(&format!(
            "- from \"{}\" (/{}){meta_str}: {}\n",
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
