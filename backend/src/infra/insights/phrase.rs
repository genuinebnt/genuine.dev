//! Optional wording by the model. The detector's fixed sentence is always shown unless a reworded one passes the
//! number check, so the assistant being off, over its cap or rate-limited costs the owner nothing but variety.

use std::time::Duration;

use agent_insights::{Fact, Severity, facts_hash, rank, verify};
use serde::Deserialize;
use sqlx::PgPool;
use time::OffsetDateTime;

use super::store::{InsightRow, PgInsightStore};
use crate::app::ports::{AiMessage, AiRequest, Role};
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai;
use crate::infra::ai_usage::{Call, CallKind, background};

/// The surfaces whose top cards are worth wording; each is a handful of short calls.
const SURFACES: [&str; 1] = ["articles"];
const CARDS_PER_SURFACE: usize = 3;
const MAX_TOKENS: u32 = 300;
const HEADLINE_MAX_CHARS: usize = 90;
const BODY_MAX_CHARS: usize = 170;
/// A free key allows a few calls a minute; a rate limit is waited out, a little longer each time.
const RATE_LIMIT_WAITS: [Duration; 3] = [
    Duration::from_secs(20),
    Duration::from_secs(45),
    Duration::from_secs(70),
];

const SYSTEM_PROMPT: &str = "You reword one short note for the owner of a technical blog, in plain, warm English. \
    Keep every number and every “quoted title” exactly as given; add no other number, title or claim. Do not add \
    advice the note does not already give. Answer with ONLY a JSON object {\"headline\": under 80 characters, \
    \"body\": one sentence under 150 characters}.";

#[derive(Deserialize)]
struct Wording {
    headline: String,
    body: String,
}

/// Rewords the top cards of each surface that have no wording for their current facts. Quiet on failure.
pub async fn phrase_pending(pool: &PgPool) {
    let store = PgInsightStore::new(pool.clone());
    for surface in SURFACES {
        let Ok(rows) = store.live(surface, None, OffsetDateTime::now_utc()).await else {
            return;
        };
        for row in best(rows, CARDS_PER_SURFACE) {
            if row.phrased_for_hash.as_deref() == Some(row.facts_hash.as_str()) {
                continue;
            }
            match phrase_one(pool, &store, &row).await {
                Ok(()) => {}
                // Off, over the cap, no key, or the wait ran out: the fixed sentences stand.
                Err(error) => {
                    tracing::debug!(%error, "insight wording skipped");
                    return;
                }
            }
        }
    }
}

fn best(rows: Vec<InsightRow>, limit: usize) -> Vec<InsightRow> {
    let now = OffsetDateTime::now_utc();
    let scored = rows
        .into_iter()
        .map(|row| {
            let score = rank(
                Severity::from_word(&row.severity),
                row.value,
                row.confidence,
                row.first_seen,
                now,
            );
            (score, row)
        })
        .collect();
    agent_insights::top(scored, limit)
}

async fn phrase_one(
    pool: &PgPool,
    store: &PgInsightStore,
    row: &InsightRow,
) -> Result<(), AppError> {
    background::admit_by_itself(pool, AiFeature::Brief).await?;
    let settings = ai::load_settings(pool).await?;
    let facts = row.facts();
    let note = format!(
        "Headline: {}\nBody: {}\nFacts: {}",
        row.headline,
        row.body,
        facts_text(&facts)
    );
    let mut waits = RATE_LIMIT_WAITS.iter();
    let kind = CallKind::Feature(AiFeature::Brief);
    let call = Call::by_itself(pool, kind, "Worded an insight").judged();
    let completed = loop {
        let request = AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: SYSTEM_PROMPT.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: note.clone(),
                },
            ],
            max_tokens: MAX_TOKENS,
        };
        match ai::complete(&settings, request, &call).await {
            Err(AppError::AiRateLimited(_)) => match waits.next() {
                Some(wait) => tokio::time::sleep(*wait).await,
                None => {
                    return Err(AppError::AiRateLimited(
                        "the provider kept rate-limiting".to_owned(),
                    ));
                }
            },
            other => break other?,
        }
    };
    let wording = accepted(&completed.text, &facts);
    call.was_useful(wording.is_some()).await;
    if let Some(wording) = wording {
        store
            .save_phrasing(
                &row.key,
                &facts_hash(&facts),
                &wording.headline,
                &wording.body,
            )
            .await?;
    }
    Ok(())
}

fn facts_text(facts: &[Fact]) -> String {
    facts
        .iter()
        .map(|fact| format!("{} = {}", fact.name, fact.value))
        .collect::<Vec<_>>()
        .join("; ")
}

/// The model's answer, when it is the JSON asked for, short enough, and uses no number or title the facts lack.
fn accepted(answer: &str, facts: &[Fact]) -> Option<Wording> {
    let start = answer.find('{')?;
    let end = answer.rfind('}')?;
    let wording: Wording = serde_json::from_str(answer.get(start..=end)?).ok()?;
    let fits = wording.headline.chars().count() <= HEADLINE_MAX_CHARS
        && wording.body.chars().count() <= BODY_MAX_CHARS;
    let honest = verify(&wording.headline, facts) && verify(&wording.body, facts);
    (fits && honest && !wording.headline.trim().is_empty()).then_some(wording)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn facts() -> Vec<Fact> {
        vec![
            Fact::new("title", "Raft leader election", "documents.title"),
            Fact::new("days since last edit", 41, "now() - updated_at"),
        ]
    }

    #[test]
    fn wording_that_keeps_the_facts_is_accepted_even_inside_a_code_fence() {
        let answer = "```json\n{\"headline\": \"“Raft leader election” has waited 41 days\", \"body\": \"Worth finishing.\"}\n```";
        assert!(accepted(answer, &facts()).is_some());
    }

    #[test]
    fn wording_with_a_new_number_or_title_is_refused() {
        let invented = "{\"headline\": \"It has waited 45 days\", \"body\": \"Finish it.\"}";
        let renamed = "{\"headline\": \"“Paxos” has waited 41 days\", \"body\": \"Finish it.\"}";
        assert!(accepted(invented, &facts()).is_none());
        assert!(accepted(renamed, &facts()).is_none());
    }
}
