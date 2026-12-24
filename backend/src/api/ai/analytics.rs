//! "Ask your analytics": a question about readers, answered from the same figures
//! the Readers view shows, so the answer can't cite numbers the owner can't see.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::{check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::analytics::{ReadersQuery, load_readers};
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, Role};
use crate::domain::AiFeature;
use crate::infra::agent::findings::TookIn;
use crate::infra::agent::stores::Stores;
use crate::infra::agent::threads::{self, Ending};
use crate::infra::ai;
use crate::infra::ai_usage::{self, Call};
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::RateLimiter;

const MAX_QUESTION_LEN: usize = 500;
const ANSWER_MAX_TOKENS: u32 = 1024;

#[derive(Deserialize)]
pub struct AskReq {
    question: String,
    range: Option<String>,
    topic: Option<String>,
    tz: Option<String>,
}

#[derive(Serialize)]
pub struct AskOut {
    answer: String,
    /// The assistant conversation holding this exchange, so the owner can open it in the dock and carry on.
    thread: Uuid,
}

const SYSTEM_PROMPT: &str = "You answer the owner of genuine.dev, a technical blog, about their \
    readers. Answer only from the analytics JSON below: page views, visitors, how far people read \
    (read_to_end and the depth funnel are shares of measured views), where readers come from, when \
    they read, the newsletter and likes. If the data can't answer the question, say what is \
    missing (for example, shares are not tracked) and answer the nearest question it can. Name \
    posts by title. Be brief: a few sentences or a short list, and a small Markdown table when comparing posts.";

/// Answers a question about the Readers view's current range and topic.
pub async fn ask(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<AskReq>,
) -> Result<Json<AskOut>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "analytics", 10, Duration::from_secs(60))?;
    check_max_len("question", &req.question, MAX_QUESTION_LEN)?;
    if req.question.trim().is_empty() {
        return Err(ApiError::BadRequest("ask a question".to_owned()));
    }
    let question = req.question.trim();
    ai_usage::admit(&pool, AiFeature::Analytics).await?;
    let settings = load(&pool).await?;
    let readers = load_readers(
        &pool,
        &content_repo,
        ReadersQuery {
            range: req.range,
            compare: true,
            topic: req.topic,
            tz: req.tz,
        },
    )
    .await?;
    let figures = serde_json::to_string(&readers).map_err(|_| ApiError::Internal)?;
    let completed = ai::complete(
        &settings,
        AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: format!("{SYSTEM_PROMPT}\n\nAnalytics:\n{figures}"),
                },
                AiMessage {
                    role: Role::User,
                    content: question.to_owned(),
                },
            ],
            max_tokens: ANSWER_MAX_TOKENS,
        },
        &Call::owners(&pool, AiFeature::Analytics, "Question about the numbers"),
    )
    .await?;
    let thread = threads::create(&stores, &threads::title_from(question)).await?;
    let turn = Uuid::now_v7();
    threads::begin_turn(&stores, thread, turn, question).await?;
    // The figures name the sites readers came from and what they searched for: text strangers chose.
    let took_in = TookIn {
        outside_text: true,
        ..TookIn::default()
    };
    threads::end_turn(&stores, turn, &completed.text, Ending::Finished, &took_in).await?;
    Ok(Json(AskOut {
        answer: completed.text,
        thread,
    }))
}
