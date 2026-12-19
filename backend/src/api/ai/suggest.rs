//! Single-shot AI suggestions for the editor: apply an instruction to a
//! selection (BubbleMenu), generate new content at a cursor with no selection
//! (`/ai` slash command), or edit the whole document (toolbar "✦ AI", Cmd+K's
//! fixed commands). One request, one response — no chat history.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{
    MAX_CONTEXT_LEN, MAX_DOCUMENT_LEN, MAX_INSTRUCTION_LEN, check_ai_rate_limit, check_max_len,
    directive_reference, load, retrieve_context,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, Role};
use crate::domain::AiFeature;
use crate::infra::ai;
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;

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
///
/// This mode covers everything from "insert one short transition sentence"
/// to "write the next part of my series" — the request shape can't tell
/// those apart, so the prompt has to. Left unstated, models default to a
/// short, generic completion for open-ended "write/continue/generate"
/// instructions (confirmed live: asking for a full next article or series
/// part came back as a couple of thin paragraphs) — the explicit
/// length/depth instruction below and the larger token budget in `suggest`
/// are both aimed at that failure mode specifically.
const SUGGEST_SYSTEM_PROMPT_GENERATE_BASE: &str = "You are a writing assistant embedded in a \
    technical blog's article editor. The author has placed their cursor somewhere in a \
    document (with no text selected) and given an instruction for what to write there. You are \
    optionally given the surrounding document, retrieved excerpts from the rest of the site, \
    and/or the currently-open document's metadata for context/continuity — use them to gauge \
    how long and detailed a real piece on this site actually is. If the instruction asks for \
    something substantial (a full section, a complete article, the next part of a series), \
    write it at FULL length and depth to match that scale — many real paragraphs of genuine \
    explanation, not a short summary or a token gesture. Only stay brief when the instruction \
    clearly wants something short (a single sentence, a transition, a one-line example). When \
    unsure, err toward writing more rather than less. Return ONLY the new markdown content to \
    insert at the cursor — no preamble, no explanation, no markdown code fences, no surrounding \
    quotes. Your entire response is inserted verbatim, so anything else you write becomes part \
    of the published article.";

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
    change(s) requested. If asked to extend, continue, or add to the document, the addition \
    itself must be substantial — matching the length and depth of the document's existing \
    sections (many real paragraphs, not a couple of thin ones) — a short token addition is not \
    a genuine extension. Return ONLY the new document body — no preamble, no explanation, no \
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
    format!("{base}{}", directive_reference())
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
    let feature = match mode {
        SuggestMode::Generate => AiFeature::Continue,
        SuggestMode::EditSnippet | SuggestMode::EditWholeDocument => AiFeature::Rewrite,
    };
    let features = ai_usage::admit(&pool, feature).await?;
    // With "send only the selected block" on, a selection edit goes out without the
    // draft around it; the other modes are about the whole draft by definition.
    let context = match mode {
        SuggestMode::EditSnippet if features.selection_only => None,
        _ => req.context.as_deref(),
    };

    let mut user_content = String::new();
    if let Some(context) = context.filter(|c| !c.trim().is_empty()) {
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

    // A selection edit is scoped to what's selected, so it stays proportionate
    // at 2048 tokens (roughly 1500 words) — no reason for "fix this sentence"
    // to balloon. Whole-document edits and cursor-insert generation both need
    // real room: the latter covers everything from "insert one transition" to
    // "write the next part of my series," and a lower ceiling previously meant
    // a real article-length request came back truncated (silently, read as
    // "the AI barely wrote anything") — a bigger ceiling costs nothing when
    // the model chooses to write less, but forecloses writing more.
    let max_tokens = match mode {
        SuggestMode::EditWholeDocument | SuggestMode::Generate => 8192,
        SuggestMode::EditSnippet => 2048,
    };

    // Whole-document edits and cursor-insert generation both benefit from
    // corpus-wide retrieval — a genuine "next part of a series"/"new article"
    // request needs to see what prior parts/related posts actually say, not
    // just their titles, to calibrate scale and avoid repeating them. A
    // selection edit already has all the context it needs in `user_content`,
    // and embedding every keystroke-driven snippet edit would be pure
    // latency/cost for no benefit.
    let mut system_content = suggest_system_prompt(&mode);
    if matches!(mode, SuggestMode::EditWholeDocument | SuggestMode::Generate) {
        let query = if generating {
            req.instruction.clone()
        } else {
            format!(
                "{} {}",
                req.instruction,
                req.text.chars().take(500).collect::<String>()
            )
        };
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

    let completed = super::within_budget(super::REQUEST_BUDGET, async {
        Ok(ai::complete(&settings, ai_req).await?)
    })
    .await?;
    let scope = match mode {
        SuggestMode::Generate => "at cursor",
        SuggestMode::EditSnippet => "selection",
        SuggestMode::EditWholeDocument => "whole draft",
    };
    let label = format!(
        "{} · {scope}",
        super::leading_chars(req.instruction.trim(), 80)
    );
    ai_usage::record(&pool, CallKind::Feature(feature), &label, &completed.usage).await;
    Ok(Json(SuggestOut {
        suggestion: completed.text,
    }))
}
