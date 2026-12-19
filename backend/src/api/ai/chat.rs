//! Cmd+K's open-ended AI chat — multi-turn, persisted server-side
//! (`ai_conversations`/`ai_messages`), grounded in the corpus via retrieval
//! plus whichever document the owner has open in the editor.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use super::{
    MAX_CHAT_MESSAGE_LEN, MAX_DOCUMENT_LEN, MAX_TITLE_LEN, SourceRef, check_ai_rate_limit,
    check_max_len, directive_reference, load, retrieve_context,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiChatRepository, AiMessage, AiRequest, MessageRow, Role};
use crate::domain::AiFeature;
use crate::infra::ai;
use crate::infra::ai_chat::PgAiChatRepository;
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;

fn ai_chat_repo(pool: &PgPool) -> PgAiChatRepository {
    PgAiChatRepository::new(pool.clone())
}

const CHAT_MAX_TOKENS: u32 = 2048;

/// The document currently open in the editor, if the chat was opened from an
/// editor page — sent fresh per-request from the client's live editor state,
/// never persisted to `ai_messages` (unlike the rest of the turn): re-sending
/// the whole document on every historical message would bloat storage for no
/// benefit, since only the *current* state of the doc being discussed matters.
/// Everything past `title`/`body` is `#[serde(default)]` so an older cached
/// frontend build (no metadata fields yet) still deserializes.
#[derive(Deserialize)]
pub struct DocContext {
    title: String,
    body: String,
    #[serde(default)]
    kind: String,
    #[serde(default)]
    status: String,
    #[serde(default)]
    tags: String,
    #[serde(default)]
    series_name: String,
    #[serde(default)]
    series_part: String,
    #[serde(default)]
    wiki_book: String,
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
        let mut meta_bits = vec![format!(
            "kind: {}",
            if doc.kind.is_empty() {
                "post"
            } else {
                &doc.kind
            }
        )];
        if !doc.status.is_empty() {
            meta_bits.push(format!("status: {}", doc.status));
        }
        if !doc.tags.is_empty() {
            meta_bits.push(format!("tags: {}", doc.tags));
        }
        if !doc.series_name.is_empty() {
            meta_bits.push(format!(
                "series: \"{}\", part {}",
                doc.series_name,
                if doc.series_part.is_empty() {
                    "?"
                } else {
                    &doc.series_part
                }
            ));
        }
        if !doc.wiki_book.is_empty() {
            meta_bits.push(format!("wiki book: {}", doc.wiki_book));
        }
        prompt.push_str(&format!(
            "\n\nThe owner currently has this document open in the editor — when they say \
             \"this\"/\"this doc\"/\"this article\" without naming something else, assume \
             they mean it. Use its length, depth, and structure as a calibration point for \
             any \"extend this\"/\"write the next part\" request — match the scale of the \
             owner's actual writing, not a short generic completion.\n\n\
             Title: {}\n({})\n\n{}",
            doc.title,
            meta_bits.join(" · "),
            doc.body
        ));
    }
    prompt.push_str(directive_reference());
    prompt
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
    let rows = ai_chat_repo(pool).list_messages(id).await?;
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
    let rows = ai_chat_repo(&pool).list_conversations(100).await?;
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
    let convo = ai_chat_repo(&pool)
        .get_conversation(id)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(conversation_detail(&pool, id, convo.title).await?))
}

pub async fn delete_conversation(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    ai_chat_repo(&pool).delete_conversation(id).await?;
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
    ai_usage::admit(pool, AiFeature::Ask).await?;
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

    let completed = super::within_budget(super::REQUEST_BUDGET, async {
        Ok(ai::chat_complete_with_tools(
            &settings,
            pool,
            AiRequest {
                messages,
                max_tokens: CHAT_MAX_TOKENS,
            },
        )
        .await?)
    })
    .await?;
    ai_usage::record(
        pool,
        CallKind::Feature(AiFeature::Ask),
        &format!("ask · \"{}\"", query.trim()),
        &completed.usage,
    )
    .await;

    ai_chat_repo(pool)
        .append_message(
            conversation_id,
            role_to_stored(Role::Assistant),
            &completed.text,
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
    let convo = ai_chat_repo(&pool).create_conversation(&title).await?;
    let user_message = ai_chat_repo(&pool)
        .append_message(convo.id, role_to_stored(Role::User), &req.message)
        .await?;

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
    let convo = ai_chat_repo(&pool)
        .get_conversation(id)
        .await?
        .ok_or(ApiError::NotFound)?;
    ai_chat_repo(&pool)
        .append_message(id, role_to_stored(Role::User), &req.message)
        .await?;

    let history = ai_chat_repo(&pool).list_messages(id).await?;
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
    let convo = ai_chat_repo(&pool)
        .get_conversation(id)
        .await?
        .ok_or(ApiError::NotFound)?;

    let mut history = ai_chat_repo(&pool).list_messages(id).await?;
    let Some(last) = history.last() else {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    };
    if last.role != role_to_stored(Role::Assistant) {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    }
    let Some(stale) = history.pop() else {
        return Ok(Json(conversation_detail(&pool, id, convo.title).await?));
    };
    ai_chat_repo(&pool).delete_message(stale.id).await?;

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
