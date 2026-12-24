//! Glossary terms suggested from what is published: each published post, wiki page or short note is read once, and again
//! only when its running text changes, and the terms worth defining wait in the inbox for the owner. Nothing reaches the
//! public glossary without that yes.
//!
//! A page costs one call to the fast model. No page is read while the switch, the monthly cap, the glossary itself or
//! suggestions from publishing are off, nor while enough suggestions already wait.

use agent_ports::stores::{ProposalFilter, ProposalState};
use std::time::{Duration, Instant};

use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::inbox_settings;
use super::proposals::{self, GLOSSARY_TERM, GlossaryTermProposal, Source};
use super::stores::Stores;
use crate::app::ports::{AiMessage, AiRequest, Role, SiteSettingsRepository, TextModel};
use crate::domain::AiFeature;
use crate::domain::site_features::SiteFeatures;
use crate::domain::term_harvest::{Asked, MAX_NEW_PER_PAGE, TermSuggestion, judge, keys_of};
use crate::error::AppError;
use crate::infra::ai;
use crate::infra::ai::hold_off::HoldOff;
use crate::infra::ai::model::MeteredModel;
use crate::infra::ai_usage::{Call, CallKind, background};
use crate::infra::repo::PgSiteSettingsRepository;
use crate::infra::search_text::reader_paragraphs;

/// How often one more page is looked for.
const TICK: Duration = Duration::from_secs(60);
/// The most glossary suggestions waiting at once, so reading the back catalogue never fills the inbox.
const MAX_WAITING: usize = 20;
/// As much of a page as is read: past this a long article has introduced its terms.
const MAX_PAGE_CHARS: usize = 32_000;
const MAX_TOKENS: u32 = 1_500;
/// How often the same words are sent before the page is left alone until they change.
const MAX_ATTEMPTS: i16 = 3;

const SYSTEM_PROMPT: &str = "You keep the glossary of a technical site. From one published page, pick the terms a reader \
who can program but does not know this topic would need defined, and that the page itself explains or clearly shows. \
Answer with only a JSON object {\"terms\": [{\"term\": ..., \"definition\": ..., \"quote\": ...}], \"outdated\": [...]}. \
`term` is written as the page writes it, singular, without code formatting or a bracketed abbreviation. `definition` is \
one or two plain sentences, at most 240 characters, saying only what the page supports. `quote` is one sentence copied \
exactly, character for character, from the page that uses the term. At most five terms; fewer is better and none is a \
good answer. Leave out everyday programming words, product and library names, and anything already in the glossary under \
any spelling. `outdated` has the same shape and lists a glossary definition only when this page contradicts it, never \
because you would word it differently.";

/// What one look did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scan {
    /// Suggestions are switched off, or AI is, or the month's cap is spent.
    Off,
    /// Enough suggestions already wait for an answer.
    Full,
    /// Every published page has been read as it stands.
    Idle,
    /// A page was saved without changing its running text, so it was not sent again.
    Unchanged,
    /// A page was read.
    Read { suggested: usize },
}

/// Starts the worker that reads one page a minute while there is one to read.
pub fn spawn(pool: PgPool, stores: Stores) {
    tokio::spawn(async move {
        let mut hold_off = HoldOff::default();
        loop {
            tokio::time::sleep(TICK).await;
            if hold_off.waits(Instant::now()) {
                continue;
            }
            match tick(&pool, &stores).await {
                Ok(_) => hold_off.worked(),
                Err(error) => {
                    let failures = hold_off.failed(Instant::now());
                    tracing::warn!(%error, failures, "a page could not be read for glossary terms");
                }
            }
        }
    });
}

async fn tick(pool: &PgPool, stores: &Stores) -> Result<Scan, AppError> {
    let settings = ai::load_settings(pool).await?.for_small_jobs();
    if ai::resolve_api_key(&settings).is_none() {
        return Ok(Scan::Off);
    }
    let kind = CallKind::Feature(AiFeature::Glossary);
    let call = Call::by_itself(pool, kind, "Looked for glossary terms").judged();
    let model = MeteredModel::new(settings, call.clone());
    let scan = scan_next(pool, stores, &model).await?;
    if let Scan::Read { suggested } = scan {
        call.was_useful(suggested > 0).await;
    }
    Ok(scan)
}

#[derive(FromRow)]
struct Page {
    id: Uuid,
    slug: String,
    title: String,
    body_html: String,
    updated_at: OffsetDateTime,
    read_hash: Option<String>,
}

/// The newest published page not yet read as it stands. A page just saved is left for two minutes, so a run of saves is
/// read once; one that failed is tried again after six hours, [`MAX_ATTEMPTS`] times in all.
async fn next_page(pool: &PgPool) -> Result<Option<Page>, AppError> {
    Ok(sqlx::query_as(
        "select d.id, d.slug, d.title, d.body_html, d.updated_at, \
                case when s.failed then null else s.text_hash end as read_hash \
         from documents d left join glossary_scans s on s.document_id = d.id \
         where d.status = 'published' and d.kind in ('post', 'wiki', 'til') \
           and d.updated_at < now() - interval '2 minutes' \
           and (s.document_id is null or d.updated_at > s.page_updated_at \
                or (s.failed and s.attempts < $1 and s.scanned_at < now() - interval '6 hours')) \
         order by d.published_at desc nulls last limit 1",
    )
    .bind(MAX_ATTEMPTS)
    .fetch_optional(pool)
    .await?)
}

async fn mark(pool: &PgPool, page: &Page, hash: &str, failed: bool) -> Result<(), AppError> {
    sqlx::query(
        "insert into glossary_scans as s (document_id, page_updated_at, text_hash, failed, attempts) \
         values ($1, $2, $3, $4, case when $4 then 1 else 0 end) \
         on conflict (document_id) do update set page_updated_at = excluded.page_updated_at, \
         attempts = case when not excluded.failed then 0 \
                         when s.text_hash = excluded.text_hash then s.attempts + 1 else 1 end, \
         text_hash = excluded.text_hash, failed = excluded.failed, scanned_at = now()",
    )
    .bind(page.id)
    .bind(page.updated_at)
    .bind(hash)
    .bind(failed)
    .execute(pool)
    .await?;
    Ok(())
}

/// Whether the owner lets pages be read now.
async fn allowed(pool: &PgPool) -> Result<bool, AppError> {
    match background::admit_by_itself(pool, AiFeature::Glossary).await {
        Ok(_) => {}
        Err(AppError::AiPaused(_)) => return Ok(false),
        Err(error) => return Err(error),
    }
    let features: SiteFeatures = PgSiteSettingsRepository::new(pool.clone())
        .get(SiteFeatures::SETTINGS_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default();
    Ok(features.glossary && inbox_settings::load(pool).await.publishing)
}

/// Whether the inbox has room for what one page may suggest.
async fn has_room(pool: &PgPool, stores: &Stores) -> Result<bool, AppError> {
    let waiting = stores.proposals.list(&ProposalFilter::pending()).await?;
    let terms = waiting
        .iter()
        .filter(|proposal| proposal.asked.kind == GLOSSARY_TERM)
        .count();
    let cap = inbox_settings::load(pool).await.cap as usize;
    let room = cap
        .saturating_sub(waiting.len())
        .min(MAX_WAITING.saturating_sub(terms));
    Ok(room >= cap.min(MAX_NEW_PER_PAGE))
}

/// What was suggested before. A stale suggestion was never answered, so it may be made again.
async fn asked(stores: &Stores) -> Result<Asked, AppError> {
    let terms = ProposalFilter {
        kind: Some(GLOSSARY_TERM.to_owned()),
        states: vec![
            ProposalState::Pending,
            ProposalState::Accepted,
            ProposalState::Rejected,
        ],
        ..ProposalFilter::default()
    };
    let mut asked = Asked::default();
    for proposal in stores.proposals.list(&terms).await? {
        let text = |field: &str| proposal.asked.payload.get(field).and_then(Value::as_str);
        match text("replaces") {
            None => asked
                .terms
                .extend(keys_of(text("term").unwrap_or_default())),
            Some(term) => {
                if proposal.state == ProposalState::Pending {
                    asked.changing.extend(keys_of(term));
                }
                asked.quotes.extend(text("quote").map(str::to_owned));
            }
        }
    }
    Ok(asked)
}

fn request(title: &str, paragraphs: &[String], glossary: &[(String, String)]) -> AiRequest {
    let mut user = String::from("The glossary now:\n");
    if glossary.is_empty() {
        user.push_str("(empty)\n");
    }
    for (term, definition) in glossary {
        user.push_str(&format!("- {term}: {definition}\n"));
    }
    user.push_str(&format!("\nThe page “{title}”:\n---\n"));
    let mut room = MAX_PAGE_CHARS;
    for paragraph in paragraphs {
        let length = paragraph.chars().count();
        if length > room {
            break;
        }
        room -= length;
        user.push_str(paragraph);
        user.push_str("\n\n");
    }
    user.push_str("---\n");
    AiRequest {
        messages: vec![
            AiMessage {
                role: Role::System,
                content: SYSTEM_PROMPT.to_owned(),
            },
            AiMessage {
                role: Role::User,
                content: user,
            },
        ],
        max_tokens: MAX_TOKENS,
    }
}

/// Keeps the suggestions, stopping quietly if the owner switched them off while the model was answering.
async fn keep(
    pool: &PgPool,
    stores: &Stores,
    page: &Page,
    found: &[TermSuggestion],
) -> Result<usize, AppError> {
    let mut kept = 0;
    for suggestion in found {
        let proposal = GlossaryTermProposal {
            slug: &page.slug,
            page: &page.title,
            suggestion,
        };
        match proposals::submit_term(pool, stores, &proposal).await {
            Ok(()) => kept += 1,
            Err(AppError::Validation(reason)) => {
                tracing::info!(%reason, source = ?Source::Publishing, "a term was not suggested");
                break;
            }
            Err(error) => return Err(error),
        }
    }
    Ok(kept)
}

/// Reads the next page that needs it with `model` and leaves what it suggests in the inbox.
pub async fn scan_next<M: TextModel>(
    pool: &PgPool,
    stores: &Stores,
    model: &M,
) -> Result<Scan, AppError> {
    if !allowed(pool).await? {
        return Ok(Scan::Off);
    }
    if !has_room(pool, stores).await? {
        return Ok(Scan::Full);
    }
    let Some(page) = next_page(pool).await? else {
        return Ok(Scan::Idle);
    };
    let paragraphs = reader_paragraphs(&page.body_html);
    let hash: String = Sha256::digest(paragraphs.join("\n").as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if page.read_hash.as_deref() == Some(hash.as_str()) || paragraphs.is_empty() {
        mark(pool, &page, &hash, false).await?;
        return Ok(Scan::Unchanged);
    }

    let glossary: Vec<(String, String)> =
        sqlx::query_as("select term, definition from glossary_terms order by lower(term)")
            .fetch_all(pool)
            .await?;
    let answer = match model
        .complete(request(&page.title, &paragraphs, &glossary))
        .await
    {
        Ok(answer) => answer,
        // The provider's limit says nothing about this page: it is read when there is room again.
        Err(error @ AppError::AiRateLimited(_)) => return Err(error),
        Err(error) => {
            mark(pool, &page, &hash, true).await?;
            return Err(error);
        }
    };

    let Some(found) = judge(&answer.text, &paragraphs, &glossary, &asked(stores).await?) else {
        mark(pool, &page, &hash, true).await?;
        return Ok(Scan::Read { suggested: 0 });
    };
    let suggested = keep(pool, stores, &page, &found).await?;
    mark(pool, &page, &hash, false).await?;
    Ok(Scan::Read { suggested })
}
