//! AI settings — admin-only both directions (unlike `theme.rs`'s public `GET`,
//! nothing here is needed to render a public page). `GET` masks the stored API
//! key; `PUT` only overwrites it when a real new value is submitted.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiOutcome, AiRequest, Role};
use crate::domain::{AiProviderKind, AiSettings, AiSettingsView};
use crate::infra::ai;
use crate::infra::repo;

const KEY: &str = "ai_settings";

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

const SUGGEST_SYSTEM_PROMPT: &str = "You are an editing assistant embedded in a technical blog's \
    article editor. You are given a snippet of markdown prose selected by the author, an \
    instruction for how to change it, and (optionally) the surrounding document for context. \
    Return ONLY the replacement text for the selected snippet — no preamble, no explanation, no \
    markdown code fences, no surrounding quotes. Your entire response is inserted verbatim in \
    place of the selection, so anything else you write becomes part of the published article.";

#[derive(Deserialize)]
pub struct SuggestReq {
    text: String,
    instruction: String,
    #[serde(default)]
    context: Option<String>,
}

#[derive(Serialize)]
pub struct SuggestOut {
    suggestion: String,
}

/// Single-shot "apply this instruction to this selection" — the editor
/// BubbleMenu's AI actions. One request, one response; no chat history.
pub async fn suggest(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<SuggestReq>,
) -> Result<Json<SuggestOut>, ApiError> {
    let settings = load(&pool).await?;

    let mut user_content = String::new();
    if let Some(context) = req.context.as_deref().filter(|c| !c.trim().is_empty()) {
        user_content.push_str("Surrounding document (for context only — do not repeat it back):\n");
        user_content.push_str(context.trim());
        user_content.push_str("\n\n---\n\n");
    }
    user_content.push_str("Instruction: ");
    user_content.push_str(req.instruction.trim());
    user_content.push_str("\n\nSelected text:\n");
    user_content.push_str(&req.text);

    let ai_req = AiRequest {
        messages: vec![
            AiMessage {
                role: Role::System,
                content: SUGGEST_SYSTEM_PROMPT.to_owned(),
            },
            AiMessage {
                role: Role::User,
                content: user_content,
            },
        ],
        max_tokens: 2048,
        tools: Vec::new(),
    };

    match ai::complete(&settings, ai_req).await? {
        AiOutcome::Text(suggestion) => Ok(Json(SuggestOut { suggestion })),
        AiOutcome::ToolCall { .. } => Err(ApiError::AiProvider(
            "the AI provider returned a tool call, which this endpoint doesn't support".to_owned(),
        )),
    }
}
