//! AI settings — admin-only both directions (unlike `theme.rs`'s public `GET`,
//! nothing here is needed to render a public page). `GET` masks the stored API
//! key; `PUT` only overwrites it when a real new value is submitted.
//!
//! Split by concern: `settings` (provider/embedding config + reindex),
//! `compose` (blocks, selection edits and plain-text tasks), `review`. This file
//! holds what's shared — settings loading, rate limiting, input length caps,
//! retrieval, and the directive-syntax reference every system prompt teaches
//! the model. (The ⌘K and editor chats run as assistant turns: `api::agent`.)

mod analytics;
mod budget;
mod compose;
mod directive_evals;
mod edit_fields;
mod extra_models;
mod images;
mod outcomes;
mod post_brief;
mod reply;
mod review;
mod settings;
mod split;
mod start_post;
mod usage;
mod visual;

pub use analytics::ask as ask_analytics;
pub use budget::{availability, get_features, put_features, test_connection, test_extra_model};
pub(in crate::api) use compose::BODY_LIMIT as COMPOSE_BODY_LIMIT;
pub use compose::compose;
pub use directive_evals::{CaseResult, run_directive_evals};
pub use edit_fields::edit_fields;
pub use extra_models::{get_extra_models, put_extra_models};
pub use images::{
    accept as accept_image, generate as generate_images, get_settings as get_image_settings,
    put_settings as put_image_settings,
};
pub use outcomes::{record as record_outcome, summary as outcomes};
pub use reply::draft as draft_reply;
pub use review::{review, sections as review_sections};
pub use settings::{
    get_embedding_settings, get_settings, index_status, offered_models, pause_reindex,
    put_embedding_settings, put_settings, reembed_document, reindex,
};
pub use split::names as split_names;
pub use start_post::{
    facts as start_facts, outlines as start_outlines, promise_check as start_promise_check,
    question as start_question, section as start_section, source as start_source,
};
pub use usage::{
    get_limits, get_prices, log as usage_log, month as usage_month, put_background, put_limits,
    put_price, report as usage_report,
};
pub(in crate::api) use usage::{range_of, zone_of};
pub use visual::{layouts as visual_layouts, pass as visual_pass};

use std::time::Duration;

use axum::http::HeaderMap;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::domain::AiSettings;
use crate::domain::block_ops::outline;
use crate::infra::ai;
use crate::infra::ai_usage::{Call, CallKind};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use agent_ports::stores::PageScope;

/// Every AI call site is admin-only already, but "authenticated" isn't "free
/// to hammer" — each request costs real money against a real provider, and
/// `reindex` in particular re-embeds the whole corpus. Keyed by IP (same
/// convention as the public rate-limited endpoints) rather than a fixed key,
/// so one runaway client/tab doesn't starve a legitimate second session.
pub(in crate::api) fn check_ai_rate_limit(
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

/// A whole document (a `compose` document, or a doc-context payload
/// from the editor) can legitimately be long, but an unbounded body is still
/// a free way to inflate the request forwarded to the configured AI provider
/// (cost) or to wedge the request past whatever the provider itself accepts.
/// ~100k chars covers a genuinely long article with room to spare.
const MAX_DOCUMENT_LEN: usize = 100_000;
/// An instruction is a task with its rules, and what was wrong with the last answer to it; not a second document.
const MAX_INSTRUCTION_LEN: usize = 8_000;
pub(super) const MAX_CONTEXT_LEN: usize = 20_000;

pub(in crate::api) fn check_max_len(field: &str, value: &str, max: usize) -> Result<(), ApiError> {
    if value.chars().count() > max {
        Err(ApiError::BadRequest(format!(
            "{field} must be at most {max} characters"
        )))
    } else {
        Ok(())
    }
}

const KEY: &str = crate::infra::ai::SETTINGS_KEY;

pub(in crate::api) async fn load(pool: &PgPool) -> Result<AiSettings, ApiError> {
    Ok(crate::infra::ai::load_settings(pool).await?)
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
/// provider degrades to "no site context", not a broken compose call —
/// retrieval is an enhancement, not a dependency.
/// The most of a request used to search the site: enough to find what it is about, and within every embedding
/// provider's input limit however long the request is.
const MAX_SEARCH_QUERY_CHARS: usize = 1_000;

/// The draft around a field task is only background ("do not repeat it back"), and the editor sends all of it.
/// A long post (a 24-minute read is over 30,000 characters) used to be refused outright, which failed every
/// title, summary, tag and tighten request on exactly the posts that need them most. What is kept is what
/// those tasks read: the start (title, intro, voice), every heading of the part left out, and the end
/// (where the conclusion is). No model call is needed to choose, so a free provider key is not spent on it.
pub(in crate::api) fn fit_context(context: &str) -> std::borrow::Cow<'_, str> {
    if context.chars().count() <= MAX_CONTEXT_LEN {
        return context.into();
    }
    let head = leading_chars(context, CONTEXT_HEAD_CHARS);
    let tail = trailing_chars(context, CONTEXT_TAIL_CHARS);
    let line_at = |byte: usize| context[..byte].matches('\n').count() + 1;
    let (cut_from, cut_to) = (line_at(head.len()), line_at(context.len() - tail.len()));
    let (_, mut left_out) = outline(context);
    left_out.retain(|section| section.line > cut_from && section.line <= cut_to);
    let headings: String = left_out
        .iter()
        .map(|section| {
            format!(
                "{} {}\n",
                "#".repeat(usize::from(section.level)),
                section.title
            )
        })
        .collect();
    let headings = leading_chars(&headings, CONTEXT_OUTLINE_CHARS);
    // The end begins inside a section whose heading was left out: unnamed, its words are taken for another section's.
    let inside = left_out
        .last()
        .map(|section| format!(", inside “{}”", section.title))
        .unwrap_or_default();
    format!(
        "{head}\n\n[… the middle of the draft is left out. Its headings:]\n{headings}\n[… the draft continues{inside}:]\n\n{tail}"
    )
    .into()
}

const CONTEXT_HEAD_CHARS: usize = 9_000;
const CONTEXT_TAIL_CHARS: usize = 7_000;
const CONTEXT_OUTLINE_CHARS: usize = 3_000;

/// The end of `text`, at most `max` characters, cut on a character boundary.
pub(in crate::api) fn trailing_chars(text: &str, max: usize) -> &str {
    let total = text.chars().count();
    if total <= max {
        return text;
    }
    let start = text
        .char_indices()
        .nth(total - max)
        .map_or(0, |(index, _)| index);
    &text[start..]
}

/// The start of `text`, at most `max` characters, cut on a character boundary.
pub(in crate::api) fn leading_chars(text: &str, max: usize) -> &str {
    text.char_indices()
        .nth(max)
        .map_or(text, |(end, _)| &text[..end])
}

/// The longest one request may wait for the model. The site sits behind Cloudflare, which
/// gives up on a silent request after 100 s and answers 524 with no body, so the editor could only
/// say "took too long". Answering first, with a sentence that says what happened, keeps the cause visible.
pub(in crate::api) const REQUEST_BUDGET: Duration = Duration::from_secs(85);

/// Runs `work` and turns a missed [`REQUEST_BUDGET`] into an `AiProvider` error whose message the
/// editor shows as it is.
pub(in crate::api) async fn within_budget<T>(
    budget: Duration,
    work: impl std::future::Future<Output = Result<T, ApiError>>,
) -> Result<T, ApiError> {
    tokio::time::timeout(budget, work)
        .await
        .unwrap_or_else(|_| {
            Err(ApiError::AiProvider(format!(
                "The AI did not finish within {} seconds. Try a shorter selection, or ask again.",
                budget.as_secs()
            )))
        })
}

async fn retrieve_context(pool: &PgPool, query: &str) -> (String, Vec<SourceRef>) {
    let query = leading_chars(query.trim(), MAX_SEARCH_QUERY_CHARS);
    if query.is_empty() {
        return ("(no query to search against)".to_owned(), Vec::new());
    }

    let settings = ai::embeddings::load_settings(pool).await;
    let chunks = match ai::embeddings::search_similar(
        pool,
        &settings,
        query,
        RETRIEVAL_TOP_K,
        PageScope::EveryPage,
        &Call::by_owner(pool, CallKind::Embeddings, "Looked up related posts"),
    )
    .await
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
        // draft (a saved page is indexed, published or not)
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

/// Shared across every AI system prompt (compose, review, the assistant) so directive syntax is taught once.
/// It is generated from the render crate's catalogue, whose tests prove every example renders and every
/// directive the renderer accepts has an entry, so it cannot drift from what the site understands.
/// Built once: the order is fixed, which keeps a provider's prompt cache valid.
fn directive_reference() -> &'static str {
    static REFERENCE: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    REFERENCE.get_or_init(|| {
        format!(
            "\n\n{}",
            render::catalogue::prompt_reference(render::catalogue::Scope::Content)
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn instruction_limit_admits_the_limit_and_refuses_one_more() {
        assert!(
            check_max_len(
                "instruction",
                &"a".repeat(MAX_INSTRUCTION_LEN),
                MAX_INSTRUCTION_LEN
            )
            .is_ok()
        );
        assert!(
            check_max_len(
                "instruction",
                &"a".repeat(MAX_INSTRUCTION_LEN + 1),
                MAX_INSTRUCTION_LEN
            )
            .is_err()
        );
    }

    #[test]
    fn a_long_draft_keeps_its_start_its_headings_and_its_end_within_the_window() {
        let long = format!(
            "# Title\n\nintro\n\n{}\n\n## Hidden heading\n\n{}\n\n## Conclusion\n\nthe ending",
            "word ".repeat(4_000),
            "more ".repeat(6_000),
        );
        let fitted = fit_context(&long);
        assert!(fitted.chars().count() <= MAX_CONTEXT_LEN);
        assert!(fitted.starts_with("# Title"));
        assert!(fitted.contains("## Hidden heading"));
        assert!(fitted.contains("the draft continues, inside “Hidden heading”:"));
        assert!(fitted.ends_with("the ending"));
        assert_eq!(fit_context("short"), "short");
    }

    #[test]
    fn trailing_chars_cuts_on_a_character_boundary() {
        assert_eq!(trailing_chars("héllo wörld", 5), "wörld");
        assert_eq!(trailing_chars("short", 80), "short");
    }

    #[test]
    fn leading_chars_cuts_on_a_character_boundary() {
        assert_eq!(leading_chars("héllo wörld", 5), "héllo");
        assert_eq!(leading_chars("short", 80), "short");
        assert_eq!(leading_chars("", 3), "");
    }

    #[tokio::test]
    async fn a_missed_budget_says_how_long_it_waited() {
        let slow = within_budget(Duration::from_millis(20), async {
            tokio::time::sleep(Duration::from_secs(5)).await;
            Ok::<_, ApiError>(())
        })
        .await;
        match slow {
            Err(ApiError::AiProvider(message)) => {
                assert!(message.contains("did not finish within 0 seconds"))
            }
            _ => panic!("expected the budget error"),
        }
        assert!(
            within_budget(Duration::from_secs(1), async { Ok::<_, ApiError>(1) })
                .await
                .is_ok()
        );
    }
}
