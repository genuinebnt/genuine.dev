//! Optional wording by the model. The detector's fixed sentence is always shown unless a reworded one passes the
//! number check, so the assistant being off, over its cap or rate-limited costs the owner nothing but variety.

use std::time::Duration;

use agent_insights::{Fact, Severity, facts_hash, rank, verify};
use serde::Deserialize;
use sqlx::PgPool;
use time::OffsetDateTime;

use super::store::{InsightRow, PgInsightStore};
use crate::app::ports::{AiMessage, AiRequest, Role, TextModel};
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai::{self, model::MeteredModel};
use crate::infra::ai_usage::{Call, CallKind, background};

/// The surfaces whose top cards are worth wording; each is a handful of short calls.
const SURFACES: [&str; 1] = ["articles"];
const CARDS_PER_SURFACE: usize = 3;
const MAX_TOKENS: u32 = 300;
const HEADLINE_MAX_CHARS: usize = 90;
const BODY_MAX_CHARS: usize = 170;
/// How long a card keeps what one asking brought, a refused wording included. Its facts may change with every hourly look
/// ("41 days since", "120 views"), and the fixed sentence says them just as well.
const ASKED_AGAIN_AFTER: Duration = Duration::from_secs(24 * 60 * 60);

const SYSTEM_PROMPT: &str = "You reword one short note for the owner of a technical blog, in plain, warm English. \
    Keep every number and every “quoted title” exactly as given; add no other number, title or claim. Say the same \
    thing plainly, in sentence case; no slogans. Do not add advice the note does not already give. Answer with ONLY a JSON object {\"headline\": under 80 characters, \
    \"body\": one sentence under 150 characters}.";

#[derive(Deserialize)]
struct Wording {
    headline: String,
    body: String,
}

/// Rewords the top cards of each surface that have no wording for their current facts, each at most once in
/// [`ASKED_AGAIN_AFTER`]. A card that keeps its own words is passed over. Quiet on failure.
pub async fn phrase_pending(pool: &PgPool) {
    let Ok(settings) = ai::load_settings(pool).await else {
        return;
    };
    if ai::resolve_api_key(&settings).is_none()
        || background::admit_by_itself(pool, AiFeature::Brief)
            .await
            .is_err()
    {
        return;
    }
    let kind = CallKind::Feature(AiFeature::Brief);
    let call = Call::by_itself(pool, kind, "Worded insights").judged();
    let model = MeteredModel::new(settings, call.clone());
    let reworded = phrase_with(pool, &model).await;
    call.was_useful(reworded > 0).await;
}

/// [`phrase_pending`] with `model`. Returns how many cards got a new wording.
pub async fn phrase_with<M: TextModel>(pool: &PgPool, model: &M) -> usize {
    let mut reworded = 0;
    let store = PgInsightStore::new(pool.clone());
    for surface in SURFACES {
        let now = OffsetDateTime::now_utc();
        let Ok(rows) = store.live(surface, None, now).await else {
            return reworded;
        };
        let open_to_wording = rows
            .into_iter()
            .filter(|row| !row.keeps_its_words())
            .collect();
        for row in best(open_to_wording, CARDS_PER_SURFACE) {
            if !wants_wording(&row, now) {
                continue;
            }
            match phrase_one(&store, model, &row).await {
                Ok(accepted) => reworded += usize::from(accepted),
                Err(error) => {
                    // The fixed sentences stand, and the cards after this one would be refused too.
                    tracing::debug!(%error, "insight wording skipped");
                    return reworded;
                }
            }
        }
    }
    reworded
}

fn wants_wording(row: &InsightRow, now: OffsetDateTime) -> bool {
    row.phrased_for_hash.as_deref() != Some(row.facts_hash.as_str())
        && row
            .phrased_at
            .is_none_or(|asked| now - asked >= ASKED_AGAIN_AFTER)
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

/// Asks for one card's wording. `false` when what came back was refused.
async fn phrase_one<M: TextModel>(
    store: &PgInsightStore,
    model: &M,
    row: &InsightRow,
) -> Result<bool, AppError> {
    let facts = row.facts();
    let note = format!(
        "Headline: {}\nBody: {}\nFacts: {}",
        row.headline,
        row.body,
        facts_text(&facts)
    );
    let request = AiRequest {
        messages: vec![
            AiMessage {
                role: Role::System,
                content: SYSTEM_PROMPT.to_owned(),
            },
            AiMessage {
                role: Role::User,
                content: note,
            },
        ],
        max_tokens: MAX_TOKENS,
    };
    let answer = model.complete(request).await?;
    let wording = accepted(&answer.text, &facts);
    store
        .save_phrasing(
            &row.key,
            &facts_hash(&facts),
            wording
                .as_ref()
                .map(|wording| (wording.headline.as_str(), wording.body.as_str())),
        )
        .await?;
    Ok(wording.is_some())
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
