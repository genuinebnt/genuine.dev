//! Grammar/spell-check endpoints (admin-only, local — no `AiProvider` involved).

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::error::AppError;
use crate::infra::grammar::{GrammarIssue, HarperChecker, rule_descriptions};
use crate::infra::grammar_settings::PgGrammarSettings;

#[derive(Deserialize)]
pub struct GrammarCheckReq {
    text: String,
}

/// Checks arbitrary prose for grammar/spelling issues with the owner's words and rule
/// switches applied. Harper is CPU-bound, so it runs off the async workers.
pub async fn check(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<GrammarCheckReq>,
) -> Result<Json<Vec<GrammarIssue>>, ApiError> {
    let profile = PgGrammarSettings::new(pool).profile().await?;
    let issues =
        tokio::task::spawn_blocking(move || HarperChecker::check_with(&req.text, &profile))
            .await
            .map_err(|_| AppError::Validation("grammar check was interrupted".to_owned()))?;
    Ok(Json(issues))
}

#[derive(Serialize)]
pub struct RuleOut {
    name: String,
    description: String,
    enabled: bool,
}

#[derive(Serialize)]
pub struct GrammarSettingsOut {
    words: Vec<String>,
    rules: Vec<RuleOut>,
}

/// The "Checks" list and the personal dictionary.
pub async fn settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<GrammarSettingsOut>, ApiError> {
    let store = PgGrammarSettings::new(pool);
    let disabled = store.disabled_rules().await?;
    let rules = tokio::task::spawn_blocking(rule_descriptions)
        .await
        .map_err(|_| AppError::Validation("grammar settings were interrupted".to_owned()))?
        .into_iter()
        .map(|(name, description)| RuleOut {
            enabled: !disabled.contains(&name),
            name,
            description,
        })
        .collect();
    Ok(Json(GrammarSettingsOut {
        words: store.words().await?,
        rules,
    }))
}

#[derive(Deserialize)]
pub struct WordIn {
    word: String,
}

pub async fn add_word(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted { body: req, journal }): Json<Noted<WordIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let word = req.word.trim();
    if word.is_empty() || word.chars().any(char::is_whitespace) {
        return Err(AppError::Validation("a dictionary entry is one word".to_owned()).into());
    }
    PgGrammarSettings::new(pool)
        .add_word(word, note.as_ref())
        .await?;
    Ok(StatusCode::CREATED)
}

pub async fn remove_word(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(word): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    PgGrammarSettings::new(pool)
        .remove_word(&word, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct RuleIn {
    enabled: bool,
}

pub async fn set_rule(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(rule): Path<String>,
    headers: HeaderMap,
    Json(Noted { body: req, journal }): Json<Noted<RuleIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    PgGrammarSettings::new(pool)
        .set_rule_enabled(&rule, req.enabled, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
