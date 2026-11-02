//! The Library's "This week" card: three things worth doing next, written by the model
//! from the same document facts the Library table shows, so no card can name a post the
//! owner can't see.

use std::cmp::Reverse;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Duration as TimeDuration, OffsetDateTime};

use super::{check_ai_rate_limit, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, AnalyticsRepository, ContentRepository, Role};
use crate::domain::{AiFeature, Status, public_path};
use crate::infra::ai;
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::RateLimiter;

const BRIEF_MAX_TOKENS: u32 = 1024;
const CARDS: usize = 3;
/// Published posts the model sees, most read first: enough to say what is working.
const PUBLISHED_SHOWN: usize = 8;

const SYSTEM_PROMPT: &str = "You are the editorial assistant for the owner of genuine.dev, a \
    technical blog. From the document facts below, write the three most useful things for the \
    owner to do this week: a draft that is ready to schedule, drafts left untouched for weeks, \
    a subject worth a new post given what readers read most. Use only the facts given; name \
    documents by their exact title; never invent a number. Answer with ONLY a JSON array of at \
    most three objects, each {\"title\": short headline (under 60 characters), \"tag\": one \
    lowercase word for the kind of card (ready, stale, gap, ...), \"text\": one sentence (under \
    110 characters), \"action\": a short button label such as Schedule, Open or Start a draft, \
    \"slug\": the slug of the document the button opens, or null when no document applies}.";

#[derive(Serialize)]
struct DocumentFact {
    slug: String,
    title: String,
    kind: String,
    status: &'static str,
    days_since_update: i64,
    scheduled_at: Option<String>,
    views_30d: i64,
}

#[derive(Deserialize, Serialize)]
pub struct BriefCard {
    title: String,
    tag: String,
    text: String,
    action: String,
    slug: Option<String>,
}

#[derive(Serialize)]
pub struct BriefOut {
    cards: Vec<BriefCard>,
}

/// Writes the week's cards from the library as it stands now.
pub async fn brief(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<BriefOut>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "brief", 6, Duration::from_secs(60))?;
    ai_usage::admit(&pool, AiFeature::Brief).await?;
    let settings = load(&pool).await?;

    let now = OffsetDateTime::now_utc();
    let views: HashMap<String, i64> = PgAnalyticsRepository::new(pool.clone())
        .views_by_path(now - TimeDuration::days(30), now)
        .await?
        .into_iter()
        .collect();
    let facts = document_facts(&content_repo.list_all().await?, &views, now);
    let facts_json = serde_json::to_string(&facts).map_err(|_| ApiError::Internal)?;

    let completed = ai::complete(
        &settings,
        AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: format!("{SYSTEM_PROMPT}\n\nDocuments:\n{facts_json}"),
                },
                AiMessage {
                    role: Role::User,
                    content: "Write this week's cards.".to_owned(),
                },
            ],
            max_tokens: BRIEF_MAX_TOKENS,
        },
    )
    .await?;
    ai_usage::record(
        &pool,
        CallKind::Feature(AiFeature::Brief),
        "Library · This week",
        &completed.usage,
    )
    .await;

    let known: Vec<&str> = facts.iter().map(|fact| fact.slug.as_str()).collect();
    Ok(Json(BriefOut {
        cards: parse_cards(&completed.text, &known),
    }))
}

/// Every draft and scheduled document, plus the published ones readers opened most.
fn document_facts(
    documents: &[crate::domain::Document],
    views: &HashMap<String, i64>,
    now: OffsetDateTime,
) -> Vec<DocumentFact> {
    let fact = |document: &crate::domain::Document| DocumentFact {
        slug: document.slug.clone(),
        title: document.title.clone(),
        kind: document.kind.as_str().to_owned(),
        status: document.status().as_str(),
        days_since_update: (now - document.updated_at).whole_days(),
        scheduled_at: document.lifecycle.scheduled_at().and_then(|at| {
            at.format(&time::format_description::well_known::Rfc3339)
                .ok()
        }),
        views_30d: public_path(document.kind, &document.slug, &document.metadata)
            .and_then(|path| views.get(&path).copied())
            .unwrap_or(0),
    };
    let (published, unpublished): (Vec<_>, Vec<_>) = documents
        .iter()
        .partition(|document| document.status() == Status::Published);
    let mut published: Vec<DocumentFact> = published.into_iter().map(fact).collect();
    published.sort_by_key(|fact| Reverse(fact.views_30d));
    published.truncate(PUBLISHED_SHOWN);
    unpublished.into_iter().map(fact).chain(published).collect()
}

/// The model's JSON array, tolerating a code fence around it. Cards that point at a
/// document that doesn't exist lose the link rather than showing a dead button.
fn parse_cards(answer: &str, known_slugs: &[&str]) -> Vec<BriefCard> {
    let (Some(start), Some(end)) = (answer.find('['), answer.rfind(']')) else {
        return Vec::new();
    };
    let mut cards: Vec<BriefCard> = serde_json::from_str(&answer[start..=end]).unwrap_or_default();
    cards.truncate(CARDS);
    for card in &mut cards {
        if card
            .slug
            .as_deref()
            .is_some_and(|slug| !known_slugs.contains(&slug))
        {
            card.slug = None;
        }
    }
    cards
}

#[cfg(test)]
mod tests {
    use super::parse_cards;

    #[test]
    fn reads_a_fenced_array_and_drops_links_to_unknown_documents() {
        let answer = "```json\n[{\"title\":\"A\",\"tag\":\"ready\",\"text\":\"t\",\"action\":\"Open\",\"slug\":\"real\"},\
            {\"title\":\"B\",\"tag\":\"gap\",\"text\":\"t\",\"action\":\"Start\",\"slug\":\"made-up\"}]\n```";
        let cards = parse_cards(answer, &["real"]);
        assert_eq!(cards.len(), 2);
        assert_eq!(cards[0].slug.as_deref(), Some("real"));
        assert_eq!(cards[1].slug, None);
    }

    #[test]
    fn answers_with_no_cards_when_the_model_returns_prose() {
        assert!(parse_cards("Nothing to report.", &[]).is_empty());
    }
}
