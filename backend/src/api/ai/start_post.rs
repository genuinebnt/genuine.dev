//! "Start a post" (docs/AGENT-PLAN.md §68.1, N1 N2 N5 N11): the five model calls the flow makes, each one judged by rule before
//! the editor sees its answer. The rule behind all of them is that a draft sentence traces to something the owner said or
//! pasted, so the model only ever gets to *propose* and the checks in `domain::start_post` decide what is kept:
//!
//! - `facts`: pasted material is scrubbed of secrets first; a fact survives only with a quote that really is in its source
//!   and numbers that really are in that quote. A source file is read in batches of its own, and its quotes are whole lines
//!   taken from the file, not from the answer.
//! - `question`: the next interview question, never one already asked.
//! - `outlines`: two or three shapes of the same facts, each section naming the facts it will use.
//! - `section`: one section as sentences that each cite facts. A sentence with no source, or with a number or command that is
//!   not in its sources, becomes a `TODO: you` note instead; code blocks are copied from the material, not written.
//! - `promise_check`: a fresh-context review of the sections against the one-sentence promise; notes, never edits.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use url::Url;

use super::visual::Asked;
use super::{
    check_ai_rate_limit, check_max_len, leading_chars, load, trailing_chars, within_budget,
};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, AiUsage, Role};
use crate::domain::start_post::{
    self, DraftBlock, DraftedSection, MaterialKind, SourceFact, SourceFile,
};
use crate::domain::{AiFeature, AiSettings};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::ai::{self, Completed};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;
use crate::infra::web::Web;

const MAX_ATTEMPTS: usize = 2;
const MAX_TOKENS: u32 = 3_000;
/// A file the editor lets through (32 KB) is always one piece.
const MAX_PIECE_CHARS: usize = 32 * 1024;
/// An interview gives a piece per answer, on top of what is pasted.
const MAX_PIECES: usize = 40;
const MAX_MATERIAL_CHARS: usize = 360_000;
/// How much of one interview answer the next question is asked from; the whole answer is kept as material.
const ANSWER_CHARS: usize = 4_000;
const MAX_FACTS: usize = 60;
const MAX_NEEDS: usize = 12;
/// Source files are read a few at a time, so that a project does not have to fit one answer.
const CODE_BATCH_CHARS: usize = 16_000;
/// The fewest facts a batch is allowed, however many batches share [`MAX_FACTS`].
const MIN_BATCH_FACTS: usize = 2;
/// How many batches of material are read at once.
const BATCHES_AT_ONCE: usize = 4;
const MAX_ADDRESS_CHARS: usize = 2_000;
const MAX_PATH_CHARS: usize = 120;
/// About how many questions an interview asks before it offers the outline.
pub const INTERVIEW_QUESTIONS: usize = 10;
const MIN_SHAPES: usize = 2;
const MAX_SHAPES: usize = 3;
const MIN_SECTIONS: usize = 3;
const MAX_SECTIONS: usize = 8;
/// How much of the draft before a section the model reads.
const PREVIOUS_CHARS: usize = 1_500;
const MAX_TITLE_CHARS: usize = 80;
const MAX_NOTE_CHARS: usize = 160;
/// The longest purpose line, as the Outline holds it (`PURPOSE_LIMIT` in `frontend/lib/editor/purposes.ts`).
const MAX_PURPOSE_CHARS: usize = 160;
/// Past this much of a section the promise check reads only its start: enough to see what it is about.
const SECTION_EXCERPT_CHARS: usize = 600;
const ENDING_EXCERPT_CHARS: usize = 1_200;

const TRACE_RULE: &str = "One rule overrides everything else: every statement you write must come from the material or answers you are given, \
in the author's own words where you can. Never add a fact, number, command, name or cause that is not in them. Where the material has \
nothing for a step, say so as a gap instead of writing something plausible.";

/// The model is asked, its answer is judged, and when it cannot be used it is asked once more with the reason. Generic over
/// what the judge returns, so all five calls share one loop; separate from the handlers so it is tested with scripted answers.
async fn rounds<T>(
    mut messages: Vec<AiMessage>,
    max_attempts: usize,
    mut ask: impl FnMut(Vec<AiMessage>) -> Asked,
    judge: impl Fn(&str) -> Result<T, String>,
) -> Result<(T, Vec<AiUsage>), ApiError> {
    let mut usage = Vec::new();
    let mut reason = String::new();
    for attempt in 1..=max_attempts {
        let completed: Completed = ask(messages.clone()).await?;
        usage.push(completed.usage);
        match judge(&completed.text) {
            Ok(value) => return Ok((value, usage)),
            Err(why) => reason = why,
        }
        if attempt < max_attempts {
            messages.push(AiMessage {
                role: Role::Assistant,
                content: completed.text,
            });
            messages.push(AiMessage {
                role: Role::User,
                content: format!(
                    "That cannot be used: {reason} Answer again with only the JSON object."
                ),
            });
        }
    }
    Err(ApiError::AiProvider(format!(
        "The assistant's answer could not be used: {reason} Ask again."
    )))
}

fn json_object<T: for<'de> Deserialize<'de>>(answer: &str) -> Result<T, String> {
    let (start, end) = (answer.find('{'), answer.rfind('}'));
    match (start, end) {
        (Some(start), Some(end)) if start < end => serde_json::from_str(&answer[start..=end])
            .map_err(|err| format!("the JSON did not fit the shape asked for ({err}).")),
        _ => Err("that was not a JSON object.".to_owned()),
    }
}

/// Everything a handler repeats: limit, admit, load settings, run the judged rounds under the request budget, record the spend.
async fn ask_judged<T: Send>(
    pool: &PgPool,
    limiter: &RateLimiter,
    headers: &HeaderMap,
    label: &'static str,
    system: String,
    user: String,
    judge: impl Fn(&str) -> Result<T, String> + Send,
) -> Result<T, ApiError> {
    let settings = admitted(pool, limiter, headers).await?;
    judged(pool, &settings, label, system, user, judge).await
}

/// The limits of one request, however many model calls it makes.
async fn admitted(
    pool: &PgPool,
    limiter: &RateLimiter,
    headers: &HeaderMap,
) -> Result<Arc<AiSettings>, ApiError> {
    check_ai_rate_limit(
        limiter,
        headers,
        "start-post",
        40,
        std::time::Duration::from_secs(60),
    )?;
    let settings = Arc::new(load(pool).await?);
    ai_usage::admit(pool, AiFeature::Rewrite).await?;
    Ok(settings)
}

async fn judged<T: Send>(
    pool: &PgPool,
    settings: &Arc<AiSettings>,
    label: &'static str,
    system: String,
    user: String,
    judge: impl Fn(&str) -> Result<T, String> + Send,
) -> Result<T, ApiError> {
    let first = vec![
        AiMessage {
            role: Role::System,
            content: system,
        },
        AiMessage {
            role: Role::User,
            content: user,
        },
    ];
    let (value, usage) = within_budget(super::REQUEST_BUDGET, async {
        rounds(
            first,
            MAX_ATTEMPTS,
            |messages| {
                let settings = Arc::clone(settings);
                Box::pin(async move {
                    Ok(ai::complete(
                        &settings,
                        AiRequest {
                            messages,
                            max_tokens: MAX_TOKENS,
                        },
                    )
                    .await?)
                })
            },
            judge,
        )
        .await
    })
    .await?;
    for each in &usage {
        ai_usage::record(pool, CallKind::Feature(AiFeature::Rewrite), label, each).await;
    }
    Ok(value)
}

fn clean_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn check_context(kind: &str, promise: &str, needs: &[String]) -> Result<(), ApiError> {
    check_max_len("kind", kind, 40)?;
    check_max_len("promise", promise, 400)?;
    if needs.len() > MAX_NEEDS
        || needs
            .iter()
            .any(|need| need.chars().count() > MAX_NOTE_CHARS)
    {
        return Err(ApiError::BadRequest(
            "too many things this kind of post needs".to_owned(),
        ));
    }
    Ok(())
}

fn recipe_lines(kind: &str, promise: &str, needs: &[String]) -> String {
    let mut out = String::new();
    if !kind.trim().is_empty() {
        out.push_str(&format!("Kind of post: {}\n", kind.trim()));
    }
    if !promise.trim().is_empty() {
        out.push_str(&format!(
            "The post's promise: after it the reader can {}\n",
            promise.trim()
        ));
    }
    if !needs.is_empty() {
        out.push_str(&format!("This kind of post needs: {}\n", needs.join("; ")));
    }
    out
}

// ── facts ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct FactsReq {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    promise: String,
    /// What the kind of post needs, so a gap can be named against it.
    #[serde(default)]
    needs: Vec<String>,
    pieces: Vec<PieceIn>,
}

#[derive(Deserialize)]
struct PieceIn {
    id: String,
    /// Set for an interview answer: the question it answered.
    #[serde(default)]
    question: Option<String>,
    /// Set for a source file: where it sits in the project.
    #[serde(default)]
    path: Option<String>,
    text: String,
}

#[derive(Serialize)]
pub struct PieceOut {
    id: String,
    kinds: Vec<&'static str>,
    /// The material as it will be used from here on, with secrets masked.
    text: String,
    removed: Vec<RemovedOut>,
}

#[derive(Serialize)]
struct RemovedOut {
    kind: &'static str,
    preview: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Fact {
    id: String,
    /// `log`, `numbers`, `list`, `conversation`, `note` for a paste; `answer` for an interview answer; `code` for a source file.
    class: &'static str,
    text: String,
    source: String,
    quote: String,
    line: usize,
    /// The source file the quote is lines of, and its last line.
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    end: Option<usize>,
}

#[derive(Serialize)]
pub struct FactsOut {
    pieces: Vec<PieceOut>,
    facts: Vec<Fact>,
    gaps: Vec<String>,
    /// How many proposed facts were thrown away because their quote or numbers were not in the material.
    dropped: usize,
}

#[derive(Deserialize)]
struct RawFacts {
    #[serde(default)]
    facts: Vec<RawFact>,
    #[serde(default)]
    gaps: Vec<String>,
}

#[derive(Deserialize)]
struct RawFact {
    #[serde(default)]
    text: String,
    #[serde(default)]
    source: String,
    #[serde(default)]
    quote: String,
}

struct Source {
    id: String,
    class: &'static str,
    text: String,
    question: Option<String>,
    path: Option<String>,
}

const FACTS_SYSTEM: &str = "You extract the facts from a technical author's raw material so a post can be written from them. Answer with only a JSON \
object {\"facts\": [{\"text\": ..., \"source\": ..., \"quote\": ...}], \"gaps\": [...]}. Each fact is one plain statement of what the material \
says. `source` is the id in square brackets of the piece it comes from. `quote` is copied exactly, character for character, from that piece, \
and is the shortest span that holds the fact. A number, command or name in `text` must be in `quote`. `gaps` lists, in a few words each, what \
the post needs and the material does not say. Skip anything you would have to guess.";

const CODE_FACTS: &str = "The pieces are source files of one project. A fact says what a part of the code does or decides. Its `quote` is one or \
more whole lines of that file, copied exactly, the fewest that show the fact and never more than 20; name identifiers in `text` only if they are \
in those lines.";

/// Sorts and scrubs the material, then extracts facts with the source span of each.
pub async fn facts(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<FactsReq>,
) -> Result<Json<FactsOut>, ApiError> {
    check_context(&req.kind, &req.promise, &req.needs)?;
    if req.pieces.is_empty() || req.pieces.len() > MAX_PIECES {
        return Err(ApiError::BadRequest(format!(
            "give between 1 and {MAX_PIECES} pieces of material"
        )));
    }
    let given: usize = req
        .pieces
        .iter()
        .map(|piece| piece.text.chars().count())
        .sum();
    if given > MAX_MATERIAL_CHARS {
        return Err(ApiError::BadRequest(format!(
            "all the material together is over {MAX_MATERIAL_CHARS} characters"
        )));
    }
    let mut sources = Vec::new();
    let mut pieces = Vec::new();
    for piece in &req.pieces {
        check_max_len("material", &piece.text, MAX_PIECE_CHARS)?;
        if let Some(path) = &piece.path {
            check_max_len("path", path, MAX_PATH_CHARS)?;
        }
        let scrubbed = start_post::scrub_secrets(&piece.text);
        let kinds: Vec<MaterialKind> = start_post::classify(&scrubbed.text);
        let class = match (&piece.question, &piece.path) {
            (Some(_), _) => "answer",
            (None, Some(_)) => "code",
            (None, None) => kinds.first().map_or("note", |kind| kind.label()),
        };
        sources.push(Source {
            id: piece.id.clone(),
            class,
            text: scrubbed.text.clone(),
            question: piece.question.clone(),
            path: piece.path.clone(),
        });
        pieces.push(PieceOut {
            id: piece.id.clone(),
            // What a paste looks like says nothing about a source file.
            kinds: if class == "code" {
                vec![class]
            } else {
                kinds.iter().map(|kind| kind.label()).collect()
            },
            text: scrubbed.text,
            removed: scrubbed
                .removed
                .into_iter()
                .map(|removed| RemovedOut {
                    kind: removed.kind,
                    preview: removed.preview,
                })
                .collect(),
        });
    }
    let settings = admitted(&pool, &limiter, &headers).await?;
    let found = read_batches(&pool, &settings, &req, batches(sources)).await?;
    Ok(Json(FactsOut {
        pieces,
        facts: found.facts,
        gaps: found.gaps,
        dropped: found.dropped,
    }))
}

/// What one reading of the material found.
#[derive(Debug, Default)]
struct Found {
    facts: Vec<Fact>,
    gaps: Vec<String>,
    dropped: usize,
}

/// The material as the calls that read it: everything written or said together, then the source files in groups small
/// enough that each gets its share of one answer.
fn batches(sources: Vec<Source>) -> Vec<Vec<Source>> {
    let (files, said): (Vec<Source>, Vec<Source>) = sources
        .into_iter()
        .partition(|source| source.class == "code");
    let mut batches: Vec<Vec<Source>> = Vec::new();
    if !said.is_empty() {
        batches.push(said);
    }
    let mut group: Vec<Source> = Vec::new();
    let mut held = 0;
    for file in files {
        let size = file.text.chars().count();
        if !group.is_empty() && held + size > CODE_BATCH_CHARS {
            batches.push(std::mem::take(&mut group));
            held = 0;
        }
        held += size;
        group.push(file);
    }
    if !group.is_empty() {
        batches.push(group);
    }
    batches
}

/// Reads every batch inside one request budget. A batch that cannot be read is named as a gap, so that one slow or
/// stubborn file does not cost the rest; only when nothing at all was read is the request refused.
async fn read_batches(
    pool: &PgPool,
    settings: &Arc<AiSettings>,
    req: &FactsReq,
    batches: Vec<Vec<Source>>,
) -> Result<Found, ApiError> {
    let per_batch = (MAX_FACTS / batches.len().max(1)).max(MIN_BATCH_FACTS);
    let lone = batches.len() == 1;
    // A little short of the budget, so what was read is answered with before the request itself is given up on.
    let deadline = tokio::time::Instant::now() + super::REQUEST_BUDGET.mul_f32(0.95);
    let answers: Vec<(Vec<String>, Result<Found, ApiError>)> = futures_util::stream::iter(batches)
        .map(|batch| async move {
            let names: Vec<String> = batch
                .iter()
                .map(|source| source.path.clone().unwrap_or_else(|| source.id.clone()))
                .collect();
            let code = batch.iter().all(|source| source.class == "code");
            let mut system = format!("{FACTS_SYSTEM} Extract at most {} facts.", per_batch.min(40));
            if code {
                system.push_str("\n\n");
                system.push_str(CODE_FACTS);
            }
            system.push_str("\n\n");
            system.push_str(TRACE_RULE);
            let tries = AtomicUsize::new(0);
            let asked = judged(
                pool,
                settings,
                "start a post: facts",
                system,
                facts_prompt(req, &batch),
                |answer| {
                    let last = tries.fetch_add(1, Ordering::Relaxed) + 1 >= MAX_ATTEMPTS;
                    // Alone, a batch with nothing in it is the whole request failing, and says why.
                    if lone {
                        judge_facts(answer, &batch)
                    } else {
                        judge_batch(answer, &batch, last)
                    }
                },
            );
            let found = tokio::time::timeout_at(deadline, asked)
                .await
                .unwrap_or_else(|_| {
                    Err(ApiError::AiProvider(
                        "The AI did not read all of the material in time. Give fewer files, or ask again.".to_owned(),
                    ))
                });
            (names, found)
        })
        .buffered(BATCHES_AT_ONCE)
        .collect()
        .await;
    merge(answers, per_batch)
}

/// The batches' facts in the order of the material, numbered as one list.
fn merge(
    answers: Vec<(Vec<String>, Result<Found, ApiError>)>,
    per_batch: usize,
) -> Result<Found, ApiError> {
    let mut all = Found::default();
    let mut failed = None;
    for (names, answer) in answers {
        match answer {
            Ok(found) => {
                if found.facts.is_empty() {
                    all.gaps
                        .push(format!("nothing was read from {}", names.join(", ")));
                }
                all.facts.extend(found.facts.into_iter().take(per_batch));
                all.gaps.extend(found.gaps);
                all.dropped += found.dropped;
            }
            Err(error) => {
                all.gaps.push(format!("{} was not read", names.join(", ")));
                failed.get_or_insert(error);
            }
        }
    }
    if all.facts.is_empty() {
        return Err(failed.unwrap_or_else(|| {
            ApiError::AiProvider(
                "The assistant found no fact in the material. Ask again.".to_owned(),
            )
        }));
    }
    all.facts.truncate(MAX_FACTS);
    for (index, fact) in all.facts.iter_mut().enumerate() {
        fact.id = format!("f{}", index + 1);
    }
    all.gaps.dedup();
    Ok(all)
}

fn facts_prompt(req: &FactsReq, sources: &[Source]) -> String {
    let mut out = recipe_lines(&req.kind, &req.promise, &req.needs);
    out.push('\n');
    for source in sources {
        match (&source.question, &source.path) {
            (Some(question), _) => out.push_str(&format!(
                "[{}] (an answer to the question \"{}\") {}\n\n",
                source.id,
                clean_line(question),
                source.text.trim()
            )),
            (None, Some(path)) => out.push_str(&format!(
                "[{}] (the source file {})\n{}\n\n",
                source.id,
                clean_line(path),
                source.text.trim_end()
            )),
            (None, None) => out.push_str(&format!(
                "[{}] ({})\n{}\n\n",
                source.id,
                source.class,
                source.text.trim()
            )),
        }
    }
    out
}

/// Keeps the facts whose quote is in their source and whose numbers are in their quote; the rest are counted, not shown.
fn read_facts(answer: &str, sources: &[Source]) -> Result<Found, String> {
    let raw: RawFacts = json_object(answer)?;
    let by_id: BTreeMap<&str, &Source> = sources
        .iter()
        .map(|source| (source.id.as_str(), source))
        .collect();
    let mut found = Found::default();
    for fact in raw.facts.into_iter().take(MAX_FACTS) {
        let text = clean_line(&fact.text);
        let kept = by_id
            .get(fact.source.as_str())
            .filter(|_| !text.is_empty())
            .and_then(|source| quoted_fact(source, text, &fact.quote));
        match kept {
            Some(kept) => found.facts.push(Fact {
                id: format!("f{}", found.facts.len() + 1),
                ..kept
            }),
            None => found.dropped += 1,
        }
    }
    found.gaps = raw
        .gaps
        .iter()
        .map(|gap| clean_line(gap))
        .filter(|gap| !gap.is_empty() && gap.chars().count() <= MAX_NOTE_CHARS)
        .take(6)
        .collect();
    Ok(found)
}

/// `text` as a fact of `source`, when `quote` is really in it and carries every figure the fact states.
fn quoted_fact(source: &Source, text: String, quote: &str) -> Option<Fact> {
    let (quote, line, end) = match &source.path {
        // The draft shows these lines as code, so they are the file's own and not the answer's copy of them.
        Some(_) => {
            let found = start_post::source_lines(&source.text, quote)?;
            (found.text, found.first, Some(found.last))
        }
        None => (
            quote.trim().to_owned(),
            start_post::locate(&source.text, quote)?,
            None,
        ),
    };
    let mut cited = vec![quote.as_str()];
    cited.extend(source.path.as_deref());
    start_post::unsupported_literals(&text, &cited)
        .is_empty()
        .then(|| Fact {
            id: String::new(),
            class: source.class,
            text,
            source: source.id.clone(),
            quote,
            line,
            path: source.path.clone(),
            end,
        })
}

const NO_QUOTE_FOUND: &str =
    "none of the facts had a quote that is in its piece of material; copy each quote exactly.";

fn judge_facts(answer: &str, sources: &[Source]) -> Result<Found, String> {
    let found = read_facts(answer, sources)?;
    if found.facts.is_empty() {
        return Err(NO_QUOTE_FOUND.to_owned());
    }
    Ok(found)
}

/// [`judge_facts`] for one batch of several. A batch may hold nothing worth a fact, and on the `last` try an answer that
/// cannot be used is read as nothing rather than failing the batches beside it.
fn judge_batch(answer: &str, sources: &[Source], last: bool) -> Result<Found, String> {
    match read_facts(answer, sources) {
        Ok(found) if last || !found.facts.is_empty() || found.dropped == 0 => Ok(found),
        Ok(_) => Err(NO_QUOTE_FOUND.to_owned()),
        Err(_) if last => Ok(Found::default()),
        Err(why) => Err(why),
    }
}

// ── read this source ───────────────────────────────────────────────────────────────────────────────────────────────────

const MAX_CLAIMS: usize = 12;
const MAX_DEFINITIONS: usize = 8;
const MAX_QUOTES: usize = 6;
const MAX_OPEN_QUESTIONS: usize = 5;
const MAX_QUOTE_CHARS: usize = 400;

#[derive(Deserialize)]
pub struct SourceReq {
    /// Pasted text of the paper, RFC, docs page or transcript.
    #[serde(default)]
    text: String,
    /// An arXiv id, a DOI or an address, in place of text.
    #[serde(default)]
    id: String,
}

/// Where a note sits in the source: its line, counted from 1.
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Claim {
    text: String,
    quote: String,
    line: usize,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Definition {
    term: String,
    quote: String,
    line: usize,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct SourceQuote {
    text: String,
    line: usize,
}

#[derive(Serialize, Debug, PartialEq, Eq, Default)]
pub struct ResearchNotes {
    claims: Vec<Claim>,
    definitions: Vec<Definition>,
    /// Passages copied from the source; each was found in it character for character.
    quotes: Vec<SourceQuote>,
    /// The model's own questions the source leaves open; they claim nothing about the source.
    open_questions: Vec<String>,
    dropped: usize,
}

#[derive(Serialize)]
pub struct SourceReference {
    /// `paper` or `article`, as the post's references name them.
    kind: &'static str,
    title: String,
    author: String,
    url: String,
}

#[derive(Serialize)]
pub struct SourceOut {
    /// The text the notes were read from, with secrets masked; notes' lines count in it.
    text: String,
    removed: Vec<RemovedOut>,
    notes: Option<ResearchNotes>,
    /// Set when it was read from a paper or a page, which can be made into a reference.
    reference: Option<SourceReference>,
    /// The page was longer than what one reading holds, so the notes are of its start.
    cut: bool,
    /// Why nothing was read, in the words the card shows; never a guess at what the source says.
    unverifiable: Option<String>,
}

#[derive(Deserialize)]
struct RawNotes {
    #[serde(default)]
    claims: Vec<RawClaim>,
    #[serde(default)]
    definitions: Vec<RawDefinition>,
    #[serde(default)]
    quotes: Vec<String>,
    #[serde(default)]
    open_questions: Vec<String>,
}

#[derive(Deserialize)]
struct RawClaim {
    #[serde(default)]
    text: String,
    #[serde(default)]
    quote: String,
}

#[derive(Deserialize)]
struct RawDefinition {
    #[serde(default)]
    term: String,
    #[serde(default)]
    quote: String,
}

const SOURCE_SYSTEM: &str = "You read one source (a paper, RFC, documentation page or transcript) for a technical author and write research notes from \
it. Answer with only a JSON object {\"claims\": [{\"text\": ..., \"quote\": ...}], \"definitions\": [{\"term\": ..., \"quote\": ...}], \"quotes\": [...], \
\"open_questions\": [...]}. A claim is one thing the source says it shows or states; a definition is a term the source defines. Every `quote` \
is copied exactly, character for character, from the source and is the shortest span that holds the claim or definition; a number in `text` \
must be in its `quote`. `quotes` are up to six passages worth quoting, copied exactly. `open_questions` are up to five things the source leaves \
open. Say only what the source says; never add what you know from elsewhere.";

/// A source that cannot be read is said to be so: the card repeats this instead of guessing.
const DOI_HAS_NO_TEXT: &str = "A DOI names a paper but does not carry its text. Paste the abstract or the passage, or give an arXiv id.";

/// A page as a source: its text, as much as one reading holds, and what a reference to it says.
async fn read_address(web: &dyn Web, address: &str) -> Result<(String, SourceReference), String> {
    let url = Url::parse(address).map_err(|_| "That is not a web address.".to_owned())?;
    let page = web
        .open(&url)
        .await
        .map_err(|why| format!("That page could not be read: {why}. Paste the text instead."))?;
    let title = if page.title.is_empty() {
        url.host_str().unwrap_or(address).to_owned()
    } else {
        page.title
    };
    Ok((
        page.text,
        SourceReference {
            kind: "article",
            title,
            author: page.author,
            url: page.url,
        },
    ))
}

/// Reads pasted text, a public web page or an arXiv abstract into research notes whose every claim, definition and quote is located in it.
pub async fn source(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    State(checker): State<Arc<crate::infra::linkcheck::LinkChecker>>,
    State(domains): State<Arc<AgentDomains>>,
    headers: HeaderMap,
    Json(req): Json<SourceReq>,
) -> Result<Json<SourceOut>, ApiError> {
    check_max_len("source", &req.text, MAX_PIECE_CHARS)?;
    check_max_len("source address", &req.id, MAX_ADDRESS_CHARS)?;
    let (text, reference) = match (req.text.trim(), req.id.trim()) {
        ("", "") => {
            return Err(ApiError::BadRequest(
                "paste some text, or give an address or an arXiv id".to_owned(),
            ));
        }
        (text, "") => (text.to_owned(), None),
        (_, id) => match source_id(id) {
            SourceId::Arxiv(arxiv) => {
                let lookup = crate::api::references::lookup_client(checker)?;
                match lookup.arxiv_abstract(&arxiv).await {
                    Some(paper) => (
                        format!("{}\n\n{}", paper.title, paper.abstract_text),
                        Some(SourceReference {
                            kind: "paper",
                            title: paper.title,
                            author: paper.author,
                            url: paper.url,
                        }),
                    ),
                    None => {
                        return Ok(Json(unread(
                            "arXiv has no abstract for that id, or could not be reached. Paste the text instead.",
                        )));
                    }
                }
            }
            SourceId::Doi => return Ok(Json(unread(DOI_HAS_NO_TEXT))),
            SourceId::Address => match read_address(domains.web(), id).await {
                Ok((text, page)) => (text, Some(page)),
                Err(why) => return Ok(Json(unread(&why))),
            },
            SourceId::Unknown => {
                return Err(ApiError::BadRequest(
                    "that is not an arXiv id, a DOI or an address".to_owned(),
                ));
            }
        },
    };
    let cut = text.chars().count() > MAX_PIECE_CHARS;
    let scrubbed = start_post::scrub_secrets(leading_chars(&text, MAX_PIECE_CHARS));
    let removed: Vec<RemovedOut> = scrubbed
        .removed
        .into_iter()
        .map(|removed| RemovedOut {
            kind: removed.kind,
            preview: removed.preview,
        })
        .collect();
    let read = scrubbed.text;
    let user = format!("[source]\n{}\n", read.trim());
    let notes = ask_judged(
        &pool,
        &limiter,
        &headers,
        "start a post: read a source",
        format!("{SOURCE_SYSTEM}\n\n{TRACE_RULE}"),
        user,
        |answer| judge_notes(answer, &read),
    )
    .await?;
    Ok(Json(SourceOut {
        text: read,
        removed,
        notes: Some(notes),
        reference,
        cut,
        unverifiable: None,
    }))
}

fn unread(why: &str) -> SourceOut {
    SourceOut {
        text: String::new(),
        removed: Vec::new(),
        notes: None,
        reference: None,
        cut: false,
        unverifiable: Some(why.to_owned()),
    }
}

#[derive(Debug, PartialEq, Eq)]
enum SourceId {
    Arxiv(String),
    Doi,
    Address,
    Unknown,
}

fn source_id(id: &str) -> SourceId {
    let id = id.trim();
    let bare = id
        .strip_prefix("arXiv:")
        .or_else(|| id.strip_prefix("arxiv:"))
        .or_else(|| id.strip_prefix("https://arxiv.org/abs/"))
        .unwrap_or(id);
    if crate::infra::reference_lookup::valid_arxiv_id(bare) {
        SourceId::Arxiv(bare.to_owned())
    } else if id.starts_with("http://") || id.starts_with("https://") {
        SourceId::Address
    } else if crate::infra::reference_lookup::valid_doi(id.strip_prefix("doi:").unwrap_or(id)) {
        SourceId::Doi
    } else {
        SourceId::Unknown
    }
}

/// Keeps the notes whose quote is in the source (and whose numbers are in their quote); counts the rest.
fn judge_notes(answer: &str, source: &str) -> Result<ResearchNotes, String> {
    let raw: RawNotes = json_object(answer)?;
    let mut notes = ResearchNotes::default();
    for claim in raw.claims {
        let text = clean_line(&claim.text);
        match start_post::locate(source, &claim.quote) {
            Some(line)
                if !text.is_empty()
                    && start_post::unsupported_literals(&text, &[claim.quote.as_str()])
                        .is_empty()
                    && notes.claims.len() < MAX_CLAIMS =>
            {
                notes.claims.push(Claim {
                    text,
                    quote: claim.quote.trim().to_owned(),
                    line,
                });
            }
            _ => notes.dropped += 1,
        }
    }
    for definition in raw.definitions {
        let term = clean_line(&definition.term);
        match start_post::locate(source, &definition.quote) {
            Some(line)
                if !term.is_empty()
                    && term.chars().count() <= MAX_TITLE_CHARS
                    && notes.definitions.len() < MAX_DEFINITIONS =>
            {
                notes.definitions.push(Definition {
                    term,
                    quote: definition.quote.trim().to_owned(),
                    line,
                });
            }
            _ => notes.dropped += 1,
        }
    }
    for quote in raw.quotes {
        match start_post::locate(source, &quote) {
            Some(line)
                if quote.chars().count() <= MAX_QUOTE_CHARS && notes.quotes.len() < MAX_QUOTES =>
            {
                notes.quotes.push(SourceQuote {
                    text: quote.trim().to_owned(),
                    line,
                });
            }
            _ => notes.dropped += 1,
        }
    }
    notes.open_questions = raw
        .open_questions
        .iter()
        .map(|question| clean_line(question))
        .filter(|question| !question.is_empty() && question.chars().count() <= MAX_NOTE_CHARS)
        .take(MAX_OPEN_QUESTIONS)
        .collect();
    if notes.claims.is_empty() && notes.quotes.is_empty() {
        return Err(
            "no claim or quote could be found in the source; copy each quote exactly.".to_owned(),
        );
    }
    Ok(notes)
}

// ── interview question ─────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct QuestionReq {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    promise: String,
    #[serde(default)]
    needs: Vec<String>,
    asked: Vec<Asked_>,
}

/// One earlier question and what became of it.
#[derive(Deserialize)]
struct Asked_ {
    question: String,
    #[serde(default)]
    answer: Option<String>,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct QuestionOut {
    question: Option<String>,
    done: bool,
}

#[derive(Deserialize)]
struct RawQuestion {
    #[serde(default)]
    question: String,
    #[serde(default)]
    done: bool,
}

/// How to interview is written once, in the skill the chat's interview mode follows too.
const INTERVIEW_SKILL: &str = include_str!("../../infra/agent/domains/interview/interview.md");

const QUESTION_ANSWER: &str = "Here you only ask: give the next question, at most 220 characters, or say done when you have what the post needs. \
Answer with only a JSON object {\"question\": \"...\", \"done\": false}.";

/// The next question of the interview, or that it is done.
pub async fn question(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<QuestionReq>,
) -> Result<Json<QuestionOut>, ApiError> {
    check_context(&req.kind, &req.promise, &req.needs)?;
    if req.asked.len() >= INTERVIEW_QUESTIONS {
        return Ok(Json(QuestionOut {
            question: None,
            done: true,
        }));
    }
    let mut user = recipe_lines(&req.kind, &req.promise, &req.needs);
    user.push_str("\nSo far:\n");
    for turn in &req.asked {
        user.push_str(&asked_line(turn));
    }
    if req.asked.is_empty() {
        user.push_str("(nothing yet: ask the first question)\n");
    }
    let earlier: Vec<String> = req
        .asked
        .iter()
        .map(|turn| turn.question.to_ascii_lowercase())
        .collect();
    let out = ask_judged(
        &pool,
        &limiter,
        &headers,
        "start a post: question",
        format!("{INTERVIEW_SKILL}\n{QUESTION_ANSWER}\n\n{TRACE_RULE}"),
        user,
        |answer| judge_question(answer, &earlier),
    )
    .await?;
    Ok(Json(out))
}

/// One turn as the model reads it: masked like any other material, and cut where a long paste stops helping.
fn asked_line(turn: &Asked_) -> String {
    let said = turn
        .answer
        .as_deref()
        .map_or("(skipped)".to_owned(), |answer| {
            let masked = start_post::scrub_secrets(answer).text;
            clean_line(leading_chars(&masked, ANSWER_CHARS))
        });
    format!("Q: {}\nA: {said}\n", clean_line(&turn.question))
}

fn judge_question(answer: &str, earlier: &[String]) -> Result<QuestionOut, String> {
    let raw: RawQuestion = json_object(answer)?;
    let question = clean_line(&raw.question);
    if raw.done && question.is_empty() {
        return Ok(QuestionOut {
            question: None,
            done: true,
        });
    }
    if question.is_empty() || question.chars().count() > 220 || !question.ends_with('?') {
        return Err("the question must be one sentence of at most 220 characters that ends with a question mark.".to_owned());
    }
    if earlier.contains(&question.to_ascii_lowercase()) {
        return Err("that question was already asked.".to_owned());
    }
    Ok(QuestionOut {
        question: Some(question),
        done: false,
    })
}

// ── outlines ───────────────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct OutlinesReq {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    promise: String,
    #[serde(default)]
    needs: Vec<String>,
    facts: Vec<FactIn>,
}

#[derive(Deserialize)]
struct FactIn {
    id: String,
    text: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Section {
    title: String,
    /// The facts the section will be written from; empty means the section waits for an answer.
    fact_ids: Vec<String>,
    /// What the section is for, kept beside its heading for the author; empty when the answer gave none worth keeping.
    purpose: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Shape {
    name: String,
    sections: Vec<Section>,
    leaves_out: String,
}

#[derive(Serialize)]
pub struct OutlinesOut {
    shapes: Vec<Shape>,
}

#[derive(Deserialize)]
struct RawShapes {
    #[serde(default)]
    shapes: Vec<RawShape>,
}

#[derive(Deserialize)]
struct RawShape {
    #[serde(default)]
    name: String,
    #[serde(default)]
    sections: Vec<RawSection>,
    #[serde(default)]
    leaves_out: String,
}

#[derive(Deserialize)]
struct RawSection {
    #[serde(default)]
    title: String,
    #[serde(default)]
    fact_ids: Vec<String>,
    #[serde(default)]
    purpose: String,
}

const OUTLINES_SYSTEM: &str = "You propose outlines for a technical post from a list of facts the author gave. Offer two or three different shapes of the same \
facts, such as problem first, story in time order, or concept first. Answer with only a JSON object {\"shapes\": [{\"name\": ..., \"sections\": \
[{\"title\": ..., \"purpose\": ..., \"fact_ids\": [...]}], \"leaves_out\": ...}]}. Each shape has 3 to 8 sections; `purpose` is one plain \
sentence under 90 characters that starts with a verb and says what the section does for the reader; `fact_ids` are the ids of the facts that \
section will use (empty when the author still has to say something there); `leaves_out` is one short sentence on what that shape leaves out or moves. Use only \
the fact ids you are given.";

/// Two or three shapes of the same facts, side by side.
pub async fn outlines(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<OutlinesReq>,
) -> Result<Json<OutlinesOut>, ApiError> {
    check_context(&req.kind, &req.promise, &req.needs)?;
    if req.facts.is_empty() || req.facts.len() > MAX_FACTS {
        return Err(ApiError::BadRequest(
            "there are no facts to outline".to_owned(),
        ));
    }
    let mut user = recipe_lines(&req.kind, &req.promise, &req.needs);
    user.push_str("\nFacts:\n");
    for fact in &req.facts {
        user.push_str(&format!("[{}] {}\n", fact.id, clean_line(&fact.text)));
    }
    let known: BTreeMap<String, String> = req
        .facts
        .iter()
        .map(|fact| (fact.id.clone(), fact.text.clone()))
        .collect();
    let shapes = ask_judged(
        &pool,
        &limiter,
        &headers,
        "start a post: outlines",
        format!("{OUTLINES_SYSTEM}\n\n{TRACE_RULE}"),
        user,
        |answer| judge_shapes(answer, &known),
    )
    .await?;
    Ok(Json(OutlinesOut { shapes }))
}

/// `known` is each fact's text by id: a section's title becomes a heading of the draft, so it may not bring a figure the
/// facts do not have.
fn judge_shapes(answer: &str, known: &BTreeMap<String, String>) -> Result<Vec<Shape>, String> {
    let raw: RawShapes = json_object(answer)?;
    let texts: Vec<&str> = known.values().map(String::as_str).collect();
    let mut shapes: Vec<Shape> = Vec::new();
    for shape in raw.shapes.into_iter().take(MAX_SHAPES) {
        let name = clean_line(&shape.name);
        if name.is_empty()
            || name.chars().count() > MAX_TITLE_CHARS
            || shapes
                .iter()
                .any(|seen| seen.name.eq_ignore_ascii_case(&name))
        {
            return Err("each shape needs its own short name.".to_owned());
        }
        if !(MIN_SECTIONS..=MAX_SECTIONS).contains(&shape.sections.len()) {
            return Err(format!(
                "shape \"{name}\" has {} sections; it needs {MIN_SECTIONS} to {MAX_SECTIONS}.",
                shape.sections.len()
            ));
        }
        let mut sections = Vec::new();
        for section in shape.sections {
            let title = clean_line(&section.title);
            if title.is_empty() || title.chars().count() > MAX_TITLE_CHARS {
                return Err(format!(
                    "a section of \"{name}\" needs a title under {MAX_TITLE_CHARS} characters."
                ));
            }
            if let Some(figure) = start_post::unsupported_literals(&title, &texts).first() {
                return Err(format!(
                    "the title \"{title}\" says {figure}, which is in none of the facts."
                ));
            }
            if let Some(unknown) = section.fact_ids.iter().find(|id| !known.contains_key(*id)) {
                return Err(format!("{unknown} is not one of the fact ids."));
            }
            // A purpose is a note to the author, so one that breaks a rule is left out instead of costing the whole answer.
            let purpose = clean_line(&section.purpose);
            let keeps = purpose.chars().count() <= MAX_PURPOSE_CHARS
                && start_post::unsupported_literals(&purpose, &texts).is_empty();
            sections.push(Section {
                title,
                fact_ids: section.fact_ids,
                purpose: if keeps { purpose } else { String::new() },
            });
        }
        shapes.push(Shape {
            name,
            sections,
            leaves_out: clean_line(&shape.leaves_out)
                .chars()
                .take(MAX_NOTE_CHARS)
                .collect(),
        });
    }
    if shapes.len() < MIN_SHAPES {
        return Err(format!("offer at least {MIN_SHAPES} different shapes."));
    }
    Ok(shapes)
}

// ── a section ──────────────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct SectionReq {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    promise: String,
    title: String,
    /// The facts this section may use.
    facts: Vec<SectionFact>,
    /// The draft so far: its end goes to the model, so the section continues it instead of repeating it.
    #[serde(default)]
    previous: String,
}

#[derive(Deserialize)]
struct SectionFact {
    id: String,
    text: String,
    quote: String,
    #[serde(default)]
    class: String,
    /// Set for lines of a source file, which the draft shows as that file's code.
    #[serde(default)]
    path: Option<String>,
}

#[derive(Deserialize)]
struct RawDraft {
    #[serde(default)]
    blocks: Vec<DraftBlock>,
}

const SECTION_SYSTEM: &str = "You write one section of a technical post from facts the author gave, in the author's voice: plain, direct, first person where the \
facts are the author's. Answer with only a JSON object {\"blocks\": [...]}. A block is {\"sentence\": \"...\", \"sources\": [fact ids]} for one \
sentence, {\"code\": fact id} to show that fact's quote as a code block (the quote is copied for you; do not write code yourself) or \
{\"todo\": \"what the author still has to say here\"}. Every sentence names the facts it comes from. A number, command, code name, or the name of a person, product or day in a \
sentence must be in the quote of a fact it names. A log line or command goes in a code block, not pasted into a sentence; what the author \
said in words is never a code block. A fact marked as code is lines of a source file: show it with {\"code\": fact id} and say in sentences what it does, \
naming identifiers in backticks exactly as written. Keep fact ids out of the sentence text. Do not repeat what the earlier text already says. Write the body only, not the heading.";

/// One section of the draft, as sentences that each cite facts.
pub async fn section(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<SectionReq>,
) -> Result<Json<DraftedSection>, ApiError> {
    check_context(&req.kind, &req.promise, &[])?;
    check_max_len("title", &req.title, 200)?;
    if req.facts.len() > MAX_FACTS {
        return Err(ApiError::BadRequest(
            "too many facts for one section".to_owned(),
        ));
    }
    let mut user = recipe_lines(&req.kind, &req.promise, &[]);
    user.push_str(&format!("\nSection to write: {}\n", clean_line(&req.title)));
    let tail = trailing_chars(req.previous.trim(), PREVIOUS_CHARS);
    if !tail.is_empty() {
        user.push_str(&format!("\nThe text before it ends:\n{tail}\n"));
    }
    user.push_str("\nFacts (id, what it says, the exact quote):\n");
    for fact in &req.facts {
        user.push_str(&fact_line(fact));
    }
    let out = ask_judged(
        &pool,
        &limiter,
        &headers,
        "start a post: section",
        format!("{SECTION_SYSTEM}\n\n{TRACE_RULE}"),
        user,
        |answer| judge_section(answer, &req.title, &req.facts),
    )
    .await?;
    Ok(Json(out))
}

/// A fact as the section is written from it. Code keeps its lines: flattened, it cannot be read.
fn fact_line(fact: &SectionFact) -> String {
    match &fact.path {
        Some(path) => format!(
            "[{}] (code in {}) {} | lines:\n{}\n",
            fact.id,
            clean_line(path),
            clean_line(&fact.text),
            fact.quote.trim_end()
        ),
        None => format!(
            "[{}] ({}) {} | quote: {}\n",
            fact.id,
            fact.class,
            clean_line(&fact.text),
            clean_line(&fact.quote)
        ),
    }
}

/// The section as the trace rule leaves it; asked again when nothing in the answer could be used at all.
fn judge_section(
    answer: &str,
    title: &str,
    facts: &[SectionFact],
) -> Result<DraftedSection, String> {
    let raw: RawDraft = json_object(answer)?;
    let fences: Vec<Option<String>> = facts
        .iter()
        .map(|fact| fact.path.as_deref().and_then(render::file_fence_info))
        .collect();
    let sources: Vec<SourceFact> = facts
        .iter()
        .zip(&fences)
        .map(|(fact, fence)| SourceFact {
            id: &fact.id,
            quote: &fact.quote,
            // A path no project could hold is left out, and the quote is shown as plain text.
            file: fact
                .path
                .as_deref()
                .zip(fence.as_deref())
                .map(|(path, fence)| SourceFile { path, fence }),
        })
        .collect();
    let section = start_post::assemble_section(title, raw.blocks, &sources);
    if section.sources.is_empty() && section.todos.is_empty() {
        return Err(
            "the section has no sentence that cites a fact and no note for the author.".to_owned(),
        );
    }
    // What the author's own material holds is theirs; the model may not add anything that runs or calls another site.
    let given: Vec<&str> = facts.iter().map(|fact| fact.quote.as_str()).collect();
    if let Some(what) = render::proposal::problems(&given.join("\n\n"), &section.markdown).first() {
        return Err(format!("the section adds {what}. Leave it out."));
    }
    Ok(section)
}

// ── promise check ──────────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct PromiseReq {
    promise: String,
    sections: Vec<PromiseSection>,
}

#[derive(Deserialize)]
struct PromiseSection {
    /// The section's heading, which is also the anchor the note is shown on.
    anchor: String,
    text: String,
}

#[derive(Serialize, Debug, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Verdict {
    Serving,
    Neutral,
    Drifting,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct SectionNote {
    anchor: String,
    verdict: Verdict,
    /// A span of the section the note is about, only when it really is in the section.
    quote: Option<String>,
    why: String,
    /// `rule` when shared terms settled it, `model` when the reviewer was asked.
    by: &'static str,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct Ending {
    delivers: bool,
    why: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct PromiseOut {
    sections: Vec<SectionNote>,
    /// Steps the reader needs to do what the promise says and never got.
    missing: Vec<String>,
    ending: Option<Ending>,
}

#[derive(Deserialize)]
struct RawReview {
    #[serde(default)]
    sections: Vec<RawNote>,
    #[serde(default)]
    missing: Vec<String>,
    #[serde(default)]
    ending: Option<RawEnding>,
}

#[derive(Deserialize)]
struct RawNote {
    #[serde(default)]
    anchor: String,
    #[serde(default)]
    verdict: String,
    #[serde(default)]
    quote: Option<String>,
    #[serde(default)]
    why: String,
}

#[derive(Deserialize)]
struct RawEnding {
    #[serde(default)]
    delivers: bool,
    #[serde(default)]
    why: String,
}

const PROMISE_SYSTEM: &str = "You review a draft technical post against the one sentence it promised its reader, with no knowledge of what the author meant: you only \
have the promise and the sections. Answer with only a JSON object {\"sections\": [{\"anchor\": ..., \"verdict\": \"serving\"|\"neutral\"|\"drifting\", \
\"quote\": ..., \"why\": ...}], \"missing\": [...], \"ending\": {\"delivers\": true|false, \"why\": ...}}. Give a verdict for each section you are asked \
about. `quote` is a short span copied exactly from that section. `missing` lists steps the reader needs to do what the promise says and never \
gets, each in a few words. `ending` says whether the last section delivers the promise. Do not suggest rewrites.";

/// Reads each section against the promise; notes only, nothing is edited.
pub async fn promise_check(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<PromiseReq>,
) -> Result<Json<PromiseOut>, ApiError> {
    check_max_len("promise", &req.promise, 400)?;
    if req.promise.trim().is_empty() || req.sections.is_empty() || req.sections.len() > 30 {
        return Err(ApiError::BadRequest(
            "write the promise and have at least one section first".to_owned(),
        ));
    }
    for section in &req.sections {
        check_max_len("section", &section.text, 30_000)?;
    }
    let (settled, asking) = split_by_overlap(&req.promise, &req.sections);
    let mut user = format!(
        "The promise: after this post the reader can {}\n\nThe sections, in order:\n",
        clean_line(&req.promise)
    );
    for section in &req.sections {
        user.push_str(&format!("- {}\n", clean_line(&section.anchor)));
    }
    user.push_str("\nAsk about these sections:\n");
    for &index in &asking {
        let section = &req.sections[index];
        let excerpt: String = section
            .text
            .trim()
            .chars()
            .take(SECTION_EXCERPT_CHARS)
            .collect();
        user.push_str(&format!(
            "## {}\n{excerpt}\n\n",
            clean_line(&section.anchor)
        ));
    }
    let ending: String = req
        .sections
        .last()
        .map(|last| {
            last.text
                .trim()
                .chars()
                .take(ENDING_EXCERPT_CHARS)
                .collect()
        })
        .unwrap_or_default();
    user.push_str(&format!(
        "The last section, in full, for the ending:\n{ending}\n"
    ));
    let reviewed = ask_judged(
        &pool,
        &limiter,
        &headers,
        "start a post: promise check",
        PROMISE_SYSTEM.to_owned(),
        user,
        |answer| judge_review(answer, &req.sections, &asking),
    )
    .await?;
    Ok(Json(assemble_review(&req.sections, settled, reviewed)))
}

/// The sections whose words overlap the promise's enough to count as serving it without asking, and the indexes that still need a reader.
fn split_by_overlap(promise: &str, sections: &[PromiseSection]) -> (BTreeSet<usize>, Vec<usize>) {
    let mut settled = BTreeSet::new();
    let mut asking = Vec::new();
    for (index, section) in sections.iter().enumerate() {
        if start_post::shared_terms(promise, &format!("{} {}", section.anchor, section.text)) >= 2 {
            settled.insert(index);
        } else {
            asking.push(index);
        }
    }
    (settled, asking)
}

type Reviewed = (Vec<SectionNote>, Vec<String>, Option<Ending>);

fn judge_review(
    answer: &str,
    sections: &[PromiseSection],
    asking: &[usize],
) -> Result<Reviewed, String> {
    let raw: RawReview = json_object(answer)?;
    let mut notes = Vec::new();
    for note in raw.sections {
        let anchor = clean_line(&note.anchor);
        let Some(&index) = asking
            .iter()
            .find(|&&index| clean_line(&sections[index].anchor) == anchor)
        else {
            continue;
        };
        let verdict = match note.verdict.as_str() {
            "serving" => Verdict::Serving,
            "neutral" => Verdict::Neutral,
            "drifting" => Verdict::Drifting,
            other => {
                return Err(format!(
                    "\"{other}\" is not a verdict; use serving, neutral or drifting."
                ));
            }
        };
        let quote = note
            .quote
            .map(|quote| clean_line(&quote))
            .filter(|quote| start_post::locate(&sections[index].text, quote).is_some());
        notes.push(SectionNote {
            anchor,
            verdict,
            quote,
            why: clean_line(&note.why).chars().take(MAX_NOTE_CHARS).collect(),
            by: "model",
        });
    }
    let missing = raw
        .missing
        .iter()
        .map(|step| clean_line(step))
        .filter(|step| !step.is_empty() && step.chars().count() <= MAX_NOTE_CHARS)
        .take(5)
        .collect();
    let ending = raw.ending.map(|ending| Ending {
        delivers: ending.delivers,
        why: clean_line(&ending.why).chars().take(200).collect(),
    });
    Ok((notes, missing, ending))
}

fn assemble_review(
    sections: &[PromiseSection],
    settled: BTreeSet<usize>,
    (mut notes, missing, ending): Reviewed,
) -> PromiseOut {
    let mut all = Vec::with_capacity(sections.len());
    for (index, section) in sections.iter().enumerate() {
        let anchor = clean_line(&section.anchor);
        if settled.contains(&index) {
            all.push(SectionNote {
                anchor,
                verdict: Verdict::Serving,
                quote: None,
                why: "shares its terms with the promise".to_owned(),
                by: "rule",
            });
        } else if let Some(at) = notes.iter().position(|note| note.anchor == anchor) {
            all.push(notes.remove(at));
        } else {
            all.push(SectionNote {
                anchor,
                verdict: Verdict::Neutral,
                quote: None,
                why: "the reviewer did not rate it".to_owned(),
                by: "model",
            });
        }
    }
    PromiseOut {
        sections: all,
        missing,
        ending,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::web::WebPage;
    use agent_ports::BoxFuture;
    use std::sync::Mutex;

    #[test]
    fn an_interview_answer_reaches_the_model_masked_and_cut_instead_of_stopping_the_interview() {
        let key = format!("ghp_{}", "a1B2".repeat(9));
        let turn = Asked_ {
            question: "What broke?".to_owned(),
            answer: Some(format!("The token {key} leaked. {}", "x".repeat(9_000))),
        };
        let line = asked_line(&turn);
        assert!(!line.contains(&key), "{line}");
        assert!(line.starts_with("Q: What broke?\nA: The token "));
        assert!(line.chars().count() < ANSWER_CHARS + 100);
    }

    const PAPER: &str = "Hazard pointers let a thread announce what it reads.\nReclamation waits until no announcement names the node.\nOur scan took 46 ms at 8 threads.";

    #[test]
    fn notes_keep_only_what_is_found_in_the_source_with_its_line() {
        let answer = r#"{"claims":[
            {"text":"A scan took 46 ms with 8 threads","quote":"Our scan took 46 ms at 8 threads."},
            {"text":"The scan took 40 ms","quote":"Our scan took 46 ms at 8 threads."},
            {"text":"Hazard pointers are lock free","quote":"Hazard pointers are lock free."}],
          "definitions":[{"term":"hazard pointer","quote":"Hazard pointers let a thread announce what it reads."}],
          "quotes":["Reclamation waits until no announcement names the node.","Not in the paper."],
          "open_questions":["Does it hold on ARM?"]}"#;
        let notes = judge_notes(answer, PAPER).unwrap();
        assert_eq!(notes.claims.len(), 1);
        assert_eq!(notes.claims[0].line, 3);
        assert_eq!(notes.definitions[0].line, 1);
        assert_eq!(notes.quotes.len(), 1);
        assert_eq!(notes.quotes[0].line, 2);
        assert_eq!(notes.dropped, 3);
        assert_eq!(notes.open_questions, vec!["Does it hold on ARM?"]);
    }

    #[test]
    fn notes_with_no_claim_and_no_quote_in_the_source_are_asked_again() {
        let answer = r#"{"claims":[{"text":"X","quote":"Invented."}],"quotes":["Also invented."]}"#;
        assert!(
            judge_notes(answer, PAPER)
                .unwrap_err()
                .contains("copy each quote")
        );
    }

    /// One page, or why it could not be read.
    struct OnePage(Result<WebPage, String>);

    impl Web for OnePage {
        fn search<'a>(
            &'a self,
            _: &'a str,
            _: crate::infra::web::Field,
        ) -> BoxFuture<'a, Result<crate::infra::web::Hits, String>> {
            Box::pin(async { Err("not searched here".to_owned()) })
        }

        fn open<'a>(&'a self, _: &'a Url) -> BoxFuture<'a, Result<WebPage, String>> {
            Box::pin(async { self.0.clone() })
        }
    }

    #[tokio::test]
    async fn a_page_is_cited_by_where_it_ended_up_and_by_its_site_when_it_has_no_title() {
        let web = OnePage(Ok(WebPage {
            url: "https://docs.example.org/wal".to_owned(),
            text: PAPER.to_owned(),
            ..WebPage::default()
        }));
        let (text, page) = read_address(&web, "https://example.org/wal")
            .await
            .expect("read");
        assert_eq!(text, PAPER);
        assert_eq!(
            (page.title.as_str(), page.url.as_str()),
            ("example.org", "https://docs.example.org/wal")
        );
    }

    #[tokio::test]
    async fn a_page_that_cannot_be_read_says_why_and_what_to_do_instead() {
        let web = OnePage(Err("it asks for a sign-in (403)".to_owned()));
        let Err(why) = read_address(&web, "https://example.org/paid").await else {
            panic!("it was read");
        };
        assert_eq!(
            why,
            "That page could not be read: it asks for a sign-in (403). Paste the text instead."
        );
    }

    #[test]
    fn a_source_id_is_an_arxiv_id_a_doi_an_address_or_nothing_we_know() {
        assert_eq!(
            source_id("arXiv:1706.03762"),
            SourceId::Arxiv("1706.03762".to_owned())
        );
        assert_eq!(
            source_id("https://arxiv.org/abs/1706.03762"),
            SourceId::Arxiv("1706.03762".to_owned())
        );
        assert_eq!(source_id("10.1145/3292500.3330701"), SourceId::Doi);
        assert_eq!(source_id("https://example.com/paper"), SourceId::Address);
        assert_eq!(source_id("my notes"), SourceId::Unknown);
    }

    fn scripted(
        answers: Vec<&'static str>,
    ) -> (Arc<Mutex<usize>>, impl FnMut(Vec<AiMessage>) -> Asked) {
        let calls = Arc::new(Mutex::new(0));
        let counter = Arc::clone(&calls);
        let mut answers = answers.into_iter();
        let ask = move |_: Vec<AiMessage>| -> Asked {
            *counter.lock().unwrap() += 1;
            let text = answers.next().unwrap_or("{}").to_owned();
            Box::pin(async move {
                Ok(Completed {
                    text,
                    usage: AiUsage::default(),
                })
            })
        };
        (calls, ask)
    }

    fn source(id: &str, class: &'static str, text: &str) -> Source {
        Source {
            id: id.to_owned(),
            class,
            text: text.to_owned(),
            question: None,
            path: None,
        }
    }

    #[tokio::test]
    async fn an_unusable_answer_is_asked_again_once_with_the_reason_then_an_error_names_it() {
        let (calls, ask) = scripted(vec![
            "no json here",
            r#"{"question":"What broke?","done":false}"#,
        ]);
        let (out, usage) = rounds(vec![], 2, ask, |answer| judge_question(answer, &[]))
            .await
            .unwrap();
        assert_eq!(out.question.as_deref(), Some("What broke?"));
        assert_eq!((*calls.lock().unwrap(), usage.len()), (2, 2));

        let (_, ask) = scripted(vec!["x", "y"]);
        let Err(ApiError::AiProvider(message)) =
            rounds(vec![], 2, ask, |answer| judge_question(answer, &[]))
                .await
                .map(|_| ())
        else {
            panic!("expected an error")
        };
        assert!(message.contains("not a JSON object"), "{message}");
    }

    #[test]
    fn a_fact_survives_only_with_a_quote_in_its_source_and_numbers_in_that_quote() {
        let sources = [source(
            "m1",
            "log",
            "thread panicked at src/reclaim.rs:88\nretire_list.len() = 41207 (expected < 512)\nepoch 912",
        )];
        let answer = r#"{"facts":[
            {"text":"The retire list reached 41207 entries","source":"m1","quote":"retire_list.len() = 41207"},
            {"text":"The retire list reached 50000 entries","source":"m1","quote":"retire_list.len() = 41207"},
            {"text":"The thread panicked","source":"m1","quote":"it panicked loudly"},
            {"text":"From nowhere","source":"m9","quote":"epoch 912"}],
            "gaps":["what you did at 09:40"]}"#;
        let Found {
            facts,
            gaps,
            dropped,
        } = judge_facts(answer, &sources).unwrap();
        assert_eq!(facts.len(), 1);
        assert_eq!(
            (facts[0].id.as_str(), facts[0].class, facts[0].line),
            ("f1", "log", 2)
        );
        assert_eq!(dropped, 3);
        assert_eq!(gaps, vec!["what you did at 09:40"]);
    }

    #[test]
    fn facts_that_all_fail_are_refused_so_the_model_is_asked_again() {
        let sources = [source("m1", "note", "one thing")];
        let answer = r#"{"facts":[{"text":"x","source":"m1","quote":"another"}]}"#;
        assert!(judge_facts(answer, &sources).unwrap_err().contains("quote"));
    }

    #[test]
    fn an_answer_quote_becomes_a_fact_of_class_answer() {
        let sources = [source("a1", "answer", "I blamed the allocator for a day.")];
        let answer = r#"{"facts":[{"text":"The author blamed the allocator for a day","source":"a1","quote":"blamed the allocator for a day"}]}"#;
        assert_eq!(
            judge_facts(answer, &sources).unwrap().facts[0].class,
            "answer"
        );
    }

    fn file(id: &str, path: &str, text: &str) -> Source {
        Source {
            path: Some(path.to_owned()),
            ..source(id, "code", text)
        }
    }

    const LOCK: &str = "fn lock(&self) {\n    while self.taken.swap(true, Acquire) {\n        spin_loop();\n    }\n}";

    #[test]
    fn a_fact_about_a_file_holds_the_files_own_lines_and_where_they_are() {
        let sources = [file("c1", "src/lock.rs", LOCK)];
        // Unindented by the model; the second quotes a line the file does not have.
        let answer = r#"{"facts":[
            {"text":"`lock` in src/lock.rs spins until the flag is free","source":"c1","quote":"while self.taken.swap(true, Acquire) {\nspin_loop();"},
            {"text":"It parks the thread","source":"c1","quote":"thread::park();"}]}"#;
        let found = judge_facts(answer, &sources).unwrap();
        assert_eq!(found.dropped, 1);
        let fact = &found.facts[0];
        assert_eq!(
            fact.quote,
            "    while self.taken.swap(true, Acquire) {\n        spin_loop();"
        );
        assert_eq!(
            (fact.class, fact.path.as_deref(), fact.line, fact.end),
            ("code", Some("src/lock.rs"), 2, Some(3))
        );
    }

    #[test]
    fn what_was_said_is_read_together_and_files_in_groups_that_fit_one_call() {
        let big = "x".repeat(CODE_BATCH_CHARS - 5);
        let batches = batches(vec![
            file("c1", "a.rs", "fn a() {}"),
            source("m1", "log", "panicked"),
            file("c2", "b.rs", &big),
            file("c3", "c.rs", "fn c() {}"),
            source("m2", "note", "one thing"),
        ]);
        let ids: Vec<Vec<&str>> = batches
            .iter()
            .map(|batch| batch.iter().map(|source| source.id.as_str()).collect())
            .collect();
        assert_eq!(
            ids,
            vec![vec!["m1", "m2"], vec!["c1"], vec!["c2"], vec!["c3"]]
        );
    }

    fn found(source: &str, count: usize) -> Found {
        let sources = [self::source(source, "note", "one thing")];
        let facts =
            vec![format!(r#"{{"text":"a thing","source":"{source}","quote":"one thing"}}"#); count];
        read_facts(&format!(r#"{{"facts":[{}]}}"#, facts.join(",")), &sources).unwrap()
    }

    #[test]
    fn batches_are_numbered_as_one_list_and_an_unread_file_is_named_as_a_gap() {
        let merged = merge(
            vec![
                (vec!["a.rs".to_owned()], Ok(found("c1", 3))),
                (
                    vec!["b.rs".to_owned()],
                    Err(ApiError::AiProvider("too slow".to_owned())),
                ),
                (vec!["c.rs".to_owned()], Ok(found("c3", 1))),
                (vec!["d.rs".to_owned()], Ok(Found::default())),
            ],
            2,
        )
        .unwrap();
        let ids: Vec<(&str, &str)> = merged
            .facts
            .iter()
            .map(|fact| (fact.id.as_str(), fact.source.as_str()))
            .collect();
        assert_eq!(ids, vec![("f1", "c1"), ("f2", "c1"), ("f3", "c3")]);
        assert_eq!(
            merged.gaps,
            vec!["b.rs was not read", "nothing was read from d.rs"]
        );
    }

    #[test]
    fn when_no_batch_could_be_read_the_first_reason_is_the_answer() {
        let failed = merge(
            vec![(
                vec!["a.rs".to_owned()],
                Err(ApiError::AiProvider("too slow".to_owned())),
            )],
            8,
        );
        assert!(matches!(failed, Err(ApiError::AiProvider(why)) if why == "too slow"));
    }

    #[test]
    fn a_batch_among_several_is_asked_again_once_and_then_read_as_holding_nothing() {
        let sources = [file("c1", "a.rs", "fn a() {}")];
        let wrong = r#"{"facts":[{"text":"x","source":"c1","quote":"fn b() {}"}]}"#;
        assert!(judge_batch(wrong, &sources, false).is_err());
        assert_eq!(judge_batch(wrong, &sources, true).unwrap().dropped, 1);
        assert!(judge_batch("no json", &sources, false).is_err());
        assert!(
            judge_batch("no json", &sources, true)
                .unwrap()
                .facts
                .is_empty()
        );
        assert!(
            judge_batch(r#"{"facts":[]}"#, &sources, false)
                .unwrap()
                .facts
                .is_empty()
        );
    }

    #[test]
    fn a_repeated_or_unfinished_question_is_refused() {
        let earlier = vec!["what broke first?".to_owned()];
        assert!(
            judge_question(r#"{"question":"What broke first?"}"#, &earlier)
                .unwrap_err()
                .contains("already asked")
        );
        assert!(
            judge_question(r#"{"question":"Tell me more"}"#, &earlier)
                .unwrap_err()
                .contains("question mark")
        );
        assert_eq!(
            judge_question(r#"{"question":"","done":true}"#, &earlier).unwrap(),
            QuestionOut {
                question: None,
                done: true
            }
        );
    }

    fn known() -> BTreeMap<String, String> {
        ["f1", "f2", "f3"]
            .iter()
            .map(|id| ((*id).to_owned(), "the list reached 512".to_owned()))
            .collect()
    }

    fn shape(name: &str, ids: &str) -> String {
        format!(
            r#"{{"name":"{name}","leaves_out":"x","sections":[{{"title":"A","fact_ids":[{ids}]}},{{"title":"B","fact_ids":[]}},{{"title":"C","fact_ids":["f2"]}}]}}"#
        )
    }

    #[test]
    fn a_purpose_with_a_figure_no_fact_has_is_left_out_and_the_shape_stays() {
        let two = format!(
            r#"{{"shapes":[{},{}]}}"#,
            shape("Problem first", r#""f1""#),
            shape("Story", r#""f3""#)
        );
        let with_purposes = two
            .replacen(
                r#""title":"A""#,
                r#""title":"A","purpose":"Show the lock.""#,
                1,
            )
            .replacen(
                r#""title":"B""#,
                r#""title":"B","purpose":"Show the 40% drop.""#,
                1,
            );
        let shapes = judge_shapes(&with_purposes, &known()).unwrap();
        let purposes: Vec<&str> = shapes[0]
            .sections
            .iter()
            .map(|section| section.purpose.as_str())
            .collect();
        assert_eq!(purposes, ["Show the lock.", "", ""]);
    }

    #[test]
    fn two_shapes_over_known_facts_are_taken_and_an_unknown_fact_id_is_refused() {
        let two = format!(
            r#"{{"shapes":[{},{}]}}"#,
            shape("Problem first", r#""f1""#),
            shape("Story", r#""f3""#)
        );
        assert_eq!(judge_shapes(&two, &known()).unwrap().len(), 2);
        let invented = format!(
            r#"{{"shapes":[{},{}]}}"#,
            shape("Problem first", r#""f9""#),
            shape("Story", "")
        );
        assert!(
            judge_shapes(&invented, &known())
                .unwrap_err()
                .contains("f9")
        );
        let figure = two.replacen(r#""title":"A""#, r#""title":"The 40% drop""#, 1);
        assert!(judge_shapes(&figure, &known()).unwrap_err().contains("40%"));
        let one = format!(r#"{{"shapes":[{}]}}"#, shape("Only", ""));
        assert!(
            judge_shapes(&one, &known())
                .unwrap_err()
                .contains("at least 2")
        );
    }

    fn fact(id: &str, quote: &str) -> SectionFact {
        SectionFact {
            id: id.to_owned(),
            text: quote.to_owned(),
            quote: quote.to_owned(),
            class: "log".to_owned(),
            path: None,
        }
    }

    #[test]
    fn a_section_shows_a_files_lines_as_code_in_its_language_under_its_path() {
        let facts = [SectionFact {
            id: "f1".to_owned(),
            text: "lock spins".to_owned(),
            quote: "    while self.taken.swap(true, Acquire) {".to_owned(),
            class: "code".to_owned(),
            path: Some("src/lock.rs".to_owned()),
        }];
        assert_eq!(
            fact_line(&facts[0]),
            "[f1] (code in src/lock.rs) lock spins | lines:\n    while self.taken.swap(true, Acquire) {\n"
        );
        let answer = r#"{"blocks":[{"sentence":"The loop swaps `taken` until it is free.","sources":["f1"]},{"code":"f1"}]}"#;
        let out = judge_section(answer, "Locking", &facts).unwrap();
        assert!(
            out.markdown.ends_with(
                "```rust filename=\"src/lock.rs\"\n    while self.taken.swap(true, Acquire) {\n```"
            ),
            "{}",
            out.markdown
        );
    }

    #[test]
    fn a_sentence_with_a_number_that_is_not_in_its_sources_becomes_a_todo_for_the_author() {
        let facts = [
            fact("f1", "retire_list.len() = 41207"),
            fact("f2", "epoch 912, oldest pinned 14"),
        ];
        let answer = r#"{"blocks":[
            {"sentence":"The retire list reached 41,207 entries.","sources":["f1"]},
            {"sentence":"Throughput dropped 12% as a result.","sources":["f1"]},
            {"sentence":"Then it got worse.","sources":[]},
            {"code":"f2"},
            {"todo":"say what you did at 09:40"}]}"#;
        let out = judge_section(answer, "Timeline", &facts).unwrap();
        assert!(
            out.markdown
                .starts_with("## Timeline\n\nThe retire list reached 41,207 entries."),
            "{}",
            out.markdown
        );
        assert!(
            out.markdown
                .contains("```text\nepoch 912, oldest pinned 14\n```")
        );
        assert!(
            !out.markdown.contains("12%"),
            "an unsupported number reached the draft"
        );
        assert_eq!(out.todos.len(), 3);
        assert!(out.markdown.contains("TODO: you say what you did at 09:40"));
        assert_eq!(
            out.refused
                .iter()
                .map(|refused| refused.why.as_str())
                .collect::<Vec<_>>(),
            vec!["12% is not in your material", "no source in your material"]
        );
        assert_eq!(out.sources, vec!["f1", "f2"]);
    }

    #[test]
    fn a_section_citing_a_fact_it_was_not_given_is_refused_as_unsourced() {
        let facts = [fact("f1", "one")];
        let out = judge_section(
            r#"{"blocks":[{"sentence":"Something.","sources":["f7"]}]}"#,
            "T",
            &facts,
        )
        .unwrap();
        assert_eq!(out.refused.len(), 1);
        assert!(out.sources.is_empty());
    }

    #[test]
    fn a_section_may_not_add_a_picture_from_another_site_unless_the_material_has_it() {
        let answer = r#"{"blocks":[{"sentence":"See ![it](https://elsewhere.test/a.png).","sources":["f1"]}]}"#;
        let quoted = [fact("f1", "See ![it](https://elsewhere.test/a.png).")];
        assert!(judge_section(answer, "T", &quoted).is_ok());
        let plain = [fact("f1", "See it at https://elsewhere.test/a.png")];
        assert!(judge_section(answer, "T", &plain).is_err());
    }

    #[test]
    fn an_empty_section_is_refused() {
        assert!(judge_section(r#"{"blocks":[]}"#, "T", &[]).is_err());
    }

    fn sections() -> Vec<PromiseSection> {
        vec![
            PromiseSection {
                anchor: "Hazard pointers".into(),
                text: "A hazard pointer marks a stale pointer as still live.".into(),
            },
            PromiseSection {
                anchor: "Lunch".into(),
                text: "We had lunch.".into(),
            },
        ]
    }

    #[test]
    fn overlap_settles_obvious_sections_and_leaves_the_rest_for_the_reviewer() {
        let (settled, asking) =
            split_by_overlap("tell a stale hazard pointer from a live one", &sections());
        assert_eq!(settled.into_iter().collect::<Vec<_>>(), vec![0]);
        assert_eq!(asking, vec![1]);
    }

    #[test]
    fn a_review_note_keeps_a_quote_only_when_it_is_in_the_section_and_cannot_rate_a_section_it_was_not_asked_about()
     {
        let secs = sections();
        let answer = r#"{"sections":[
            {"anchor":"Lunch","verdict":"drifting","quote":"We had lunch.","why":"unrelated"},
            {"anchor":"Hazard pointers","verdict":"serving","quote":"x","why":"already settled"}],
            "missing":["how to find the leak"],"ending":{"delivers":false,"why":"it stops before the fix"}}"#;
        let reviewed = judge_review(answer, &secs, &[1]).unwrap();
        assert_eq!(reviewed.0.len(), 1);
        assert_eq!(reviewed.0[0].quote.as_deref(), Some("We had lunch."));
        let out = assemble_review(&secs, BTreeSet::from([0]), reviewed);
        assert_eq!(
            out.sections
                .iter()
                .map(|note| (note.verdict, note.by))
                .collect::<Vec<_>>(),
            vec![(Verdict::Serving, "rule"), (Verdict::Drifting, "model")]
        );
        assert_eq!(out.missing, vec!["how to find the leak"]);
        assert!(!out.ending.unwrap().delivers);
        let invented = r#"{"sections":[{"anchor":"Lunch","verdict":"drifting","quote":"We skipped lunch.","why":"x"}]}"#;
        assert_eq!(
            judge_review(invented, &secs, &[1]).unwrap().0[0].quote,
            None
        );
        assert!(
            judge_review(
                r#"{"sections":[{"anchor":"Lunch","verdict":"bad"}]}"#,
                &secs,
                &[1]
            )
            .is_err()
        );
    }
}
