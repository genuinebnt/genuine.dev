//! Semantic "discover" — pages about the same thing, in different words
//! (ADR-033).
//!
//! Runs two queries per request: nearest neighbours through the `hnsw` index
//! on `document_embeddings`, then the same query with index scans disabled —
//! an exhaustive scan, and therefore the exact answer to score the first
//! against. An ANN index trades recall for speed, so reporting the speed
//! alone reports half of it; both are measured and returned.
//!
//! A search starts from a page or from a typed question, and every result
//! carries the passage that put it there. The same vectors also give the map
//! (every page projected onto a plane) and "surprise me" (pages a neighbour
//! list wouldn't surface).
//!
//! An unconfigured embedding provider is a normal state (it's opt-in), so
//! this degrades to tag overlap (a page) or full text (a question) and says
//! which signal produced the list.

use std::collections::{HashMap, HashSet};
use std::time::Instant;

use serde::Serialize;
use serde_json::Value as JsonValue;
use sqlx::{PgPool, Row};

use crate::domain::search::{any_word_tsquery, question_key};
use crate::domain::{
    EmbeddingSettings, Kind, ReaderQuestion, metadata_tags, metadata_topic, plain_summary,
    project_to_plane, public_path,
};
use crate::error::AppError;
use crate::infra::ai::embeddings;
use crate::infra::ai_usage::{Call, CallKind};
use crate::infra::connect::{Centroid, cosine_distance, load_centroids};
use crate::infra::search::{MATCH_END, MATCH_START};

/// How many chunk neighbours the approximate search asks for before they're
/// collapsed to documents. Higher than `k` because a single document usually
/// owns several of the nearest chunks — asking for exactly `k` chunks would
/// routinely return two documents.
const CHUNK_CANDIDATES: i64 = 40;

/// Postgres' `hnsw.ef_search` for the approximate query — the size of the
/// candidate list the graph walk keeps. It *is* the speed/recall dial, so it
/// is set explicitly here and reported in the response rather than left at
/// whatever the server default happens to be.
const EF_SEARCH: i32 = 40;

/// Where a search starts.
#[derive(Clone, Copy)]
pub enum Origin<'a> {
    /// A page's own position in embedding space. `None` lets the backend pick
    /// (see [`default_source`]).
    Page(Option<&'a str>),
    /// A typed question, embedded the same way the passages were.
    Question(&'a str),
}

/// The passage of a result that made it a result: its nearest chunk.
#[derive(Serialize, Clone)]
pub struct Passage {
    /// 1-based position of the chunk within its page; `None` for a full-text
    /// snippet, which isn't a chunk.
    pub index: Option<i32>,
    /// May carry [`MATCH_START`]/[`MATCH_END`] around the words a question
    /// shares with it.
    pub text: String,
}

#[derive(Serialize)]
pub struct DiscoverResult {
    pub slug: String,
    pub title: String,
    pub href: String,
    pub kind: String,
    pub summary: Option<String>,
    pub topic: String,
    pub tags: Vec<String>,
    /// 0–100, for a bar. Derived from `distance`; the raw distance is right
    /// there beside it so the derivation can't hide a bad match.
    pub score: i32,
    /// Cosine distance, 0 (identical) to 2 (opposite). `None` in the
    /// fallbacks, where there is no vector to measure.
    pub distance: Option<f64>,
    pub shared_tags: Vec<String>,
    pub passage: Option<Passage>,
    /// An authored link joins this page and the source, in either direction.
    /// Always false for a question, which has no source.
    pub linked: bool,
}

/// What the search actually did, in numbers the reader can check.
#[derive(Serialize)]
#[serde(tag = "signal", rename_all = "snake_case")]
pub enum DiscoverInternals {
    Embeddings {
        model: String,
        documents_indexed: i64,
        chunks_indexed: i64,
        /// `hnsw.ef_search` — the dial between the two numbers below.
        ef_search: i32,
        chunk_candidates: i64,
        approximate_micros: u128,
        exact_micros: u128,
        k: usize,
        /// Share of the exact top-`k` that the approximate search also
        /// returned. 1.0 means the index cost nothing in quality this time.
        recall_at_k: f64,
        /// True neighbours the approximate search missed — empty when recall
        /// is 1.0, and the whole reason the exact scan is run.
        missed: Vec<ExactNeighbour>,
        /// Every document ranked by exact distance, so the frontend can plot
        /// the distribution the top-k was drawn from.
        distribution: Vec<ExactNeighbour>,
    },
    Tags {
        /// Why the semantic path wasn't used — shown verbatim to the reader.
        reason: String,
        documents_scanned: i64,
        /// Relevance of every other page (0 = nothing shared), the fallback's
        /// stand-in for the distance distribution the right panel plots.
        scores: Vec<i64>,
    },
    /// A question answered by full-text search, because there are no vectors.
    Words {
        reason: String,
        documents_scanned: i64,
        /// Full-text rank of every page, 0 for pages with no matching word.
        scores: Vec<i64>,
    },
}

#[derive(Serialize, Clone)]
pub struct ExactNeighbour {
    pub slug: String,
    pub title: String,
    pub distance: f64,
}

#[derive(Serialize)]
pub struct DiscoverSource {
    pub slug: String,
    pub title: String,
    pub href: String,
    pub summary: Option<String>,
}

#[derive(Serialize)]
pub struct Discovery {
    /// The page searched from, echoed back because the caller may not have
    /// picked it. `None` for a question.
    pub source: Option<DiscoverSource>,
    pub question: Option<String>,
    pub results: Vec<DiscoverResult>,
    pub internals: DiscoverInternals,
    /// Questions readers asked whose nearest page is this search's: the
    /// source, or a question's top result.
    pub others_asked: Vec<AskedQuestion>,
}

/// A question readers typed into Discover, for "Others asked".
#[derive(Serialize)]
pub struct AskedQuestion {
    /// The latest wording of it.
    pub question: String,
    /// Distinct visitor-days that asked it.
    pub askers: i64,
    /// Asked within the last [`RECENT_DAYS`].
    pub recent: bool,
}

/// A question one visitor typed once is theirs, not the site's, so it isn't
/// listed until a second visitor (or the same one on another day) asks it.
const MIN_ASKERS: i64 = 2;
const OTHERS_ASKED_SHOWN: i64 = 3;
const RECENT_DAYS: i32 = 7;

/// Records that a visitor asked `question` and `nearest_slug` came out on top.
/// Counted once per visitor per day; a slug that isn't a published page is
/// ignored, so the list can't be pointed at pages that don't exist.
pub async fn record_question(
    pool: &PgPool,
    question: &str,
    nearest_slug: &str,
    visitor_hash: &str,
) -> Result<(), AppError> {
    let Some(key) = question_key(question) else {
        return Ok(());
    };
    sqlx::query(
        "insert into discover_question_asks (question_key, question, nearest_slug, visitor_hash) \
         select $1, $2, $3, $4 \
         where exists (select 1 from documents where slug = $3 and status = 'published') \
         on conflict do nothing",
    )
    .bind(&key)
    .bind(question)
    .bind(nearest_slug)
    .bind(visitor_hash)
    .execute(pool)
    .await?;
    Ok(())
}

/// The `limit` questions most readers asked in the last `days`, most asked first, each with the topic of the page that
/// answered it best. Only questions asked by at least [`MIN_ASKERS`] distinct visitor-days, the same bar "Others asked" uses.
pub async fn most_asked_questions(
    pool: &PgPool,
    days: i32,
    limit: i64,
) -> Result<Vec<ReaderQuestion>, AppError> {
    let rows = sqlx::query(
        "select question, askers, d.metadata->>'topic' as topic from ( \
             select question_key, \
                    (array_agg(question order by asked_at desc))[1] as question, \
                    (array_agg(nearest_slug order by asked_at desc))[1] as nearest_slug, \
                    count(*) as askers \
             from discover_question_asks \
             where asked_at > now() - make_interval(days => $1) \
             group by question_key \
         ) asked \
         left join documents d on d.slug = asked.nearest_slug \
         where askers >= $2 \
         order by askers desc, question \
         limit $3",
    )
    .bind(days)
    .bind(MIN_ASKERS)
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .iter()
        .map(|row| ReaderQuestion {
            question: row.get("question"),
            askers: row.get("askers"),
            topic: row.get("topic"),
        })
        .collect())
}

/// The most-asked questions whose nearest page is `slug`, leaving out the one
/// being asked now. A side panel, so a failure is logged and shows nothing
/// rather than failing the search.
async fn others_asked_near(
    pool: &PgPool,
    slug: &str,
    excluding_key: Option<&str>,
) -> Vec<AskedQuestion> {
    let rows = sqlx::query(
        "select question, askers, recent from ( \
             select question_key, \
                    (array_agg(question order by asked_at desc))[1] as question, \
                    count(*) as askers, \
                    max(asked_at) > now() - make_interval(days => $3) as recent \
             from discover_question_asks \
             where nearest_slug = $1 and question_key is distinct from $2 \
             group by question_key \
         ) asked \
         where askers >= $4 \
         order by askers desc, question \
         limit $5",
    )
    .bind(slug)
    .bind(excluding_key)
    .bind(RECENT_DAYS)
    .bind(MIN_ASKERS)
    .bind(OTHERS_ASKED_SHOWN)
    .fetch_all(pool)
    .await;
    match rows {
        Ok(rows) => rows
            .iter()
            .map(|row| AskedQuestion {
                question: row.get("question"),
                askers: row.get("askers"),
                recent: row.get("recent"),
            })
            .collect(),
        Err(err) => {
            tracing::warn!(error = %err, slug, "loading others-asked failed");
            Vec::new()
        }
    }
}

/// What a search produced, before it's paired with where it started.
struct SearchOutcome {
    results: Vec<DiscoverResult>,
    internals: DiscoverInternals,
}

/// A published document, with everything needed to present it as a result.
struct Candidate {
    slug: String,
    title: String,
    kind: Kind,
    summary: Option<String>,
    metadata: JsonValue,
}

impl Candidate {
    fn tags(&self) -> Vec<String> {
        metadata_tags(&self.metadata)
    }

    fn topic(&self) -> String {
        metadata_topic(&self.metadata)
    }

    fn href(&self) -> Option<String> {
        public_path(self.kind, &self.slug, &self.metadata)
    }

    fn view(&self) -> DiscoverSource {
        DiscoverSource {
            slug: self.slug.clone(),
            title: self.title.clone(),
            href: self.href().unwrap_or_default(),
            summary: self.summary.clone(),
        }
    }
}

/// Pages near `origin`, semantic if the corpus is embedded and by tag overlap
/// (a page) or full text (a question) if it isn't. `Ok(None)` means the named
/// page isn't a published document, distinct from an error, so the web edge
/// answers 404.
pub async fn discover(
    pool: &PgPool,
    origin: Origin<'_>,
    k: usize,
) -> Result<Option<Discovery>, AppError> {
    let candidates = load_candidates(pool).await?;
    match origin {
        Origin::Page(slug) => from_page(pool, slug, &candidates, k).await,
        Origin::Question(question) => from_question(pool, question, &candidates, k)
            .await
            .map(Some),
    }
}

async fn from_page(
    pool: &PgPool,
    slug: Option<&str>,
    candidates: &[Candidate],
    k: usize,
) -> Result<Option<Discovery>, AppError> {
    let source_slug = match slug {
        Some(slug) => slug.to_owned(),
        None => match default_source(pool).await? {
            Some(slug) => slug,
            None => return Ok(None),
        },
    };
    let Some(source) = candidates.iter().find(|c| c.slug == source_slug) else {
        return Ok(None);
    };

    let settings = embeddings::load_settings(pool).await;
    let centroid = page_centroid(pool, &source.slug, &settings.model).await?;
    let semantic = match centroid {
        Some(centroid) => {
            semantic(
                pool,
                &centroid,
                Some(source),
                candidates,
                k,
                &settings.model,
            )
            .await
        }
        None => Ok(None),
    };
    let mut outcome = match semantic {
        Ok(Some(outcome)) => outcome,
        Ok(None) => by_tag_overlap(
            source,
            candidates,
            k,
            "This document has no embeddings yet — no embedding provider is \
             configured, or it hasn't been indexed since one was."
                .to_owned(),
        ),
        // Retrieval is a nice-to-have on a page that must still render: a
        // pgvector failure degrades to the lexical signal rather than 500ing
        // the whole Discover page.
        Err(err) => {
            tracing::warn!(error = %err, slug = source_slug, "semantic discover failed");
            by_tag_overlap(
                source,
                candidates,
                k,
                "Semantic search is unavailable right now.".to_owned(),
            )
        }
    };
    mark_linked(pool, &source.slug, &mut outcome.results).await?;
    Ok(Some(Discovery {
        source: Some(source.view()),
        question: None,
        results: outcome.results,
        internals: outcome.internals,
        others_asked: others_asked_near(pool, &source.slug, None).await,
    }))
}

async fn from_question(
    pool: &PgPool,
    question: &str,
    candidates: &[Candidate],
    k: usize,
) -> Result<Discovery, AppError> {
    let settings = embeddings::load_settings(pool).await;
    let outcome = match semantic_question(pool, question, candidates, k, &settings).await {
        Ok(Some(outcome)) => outcome,
        Ok(None) => {
            by_words(
                pool,
                question,
                candidates,
                k,
                "No embedding provider is configured, so this matched the words \
                 you typed rather than their meaning."
                    .to_owned(),
            )
            .await?
        }
        Err(err) => {
            tracing::warn!(error = %err, "semantic discover question failed");
            by_words(
                pool,
                question,
                candidates,
                k,
                "Semantic search is unavailable right now, so this matched the \
                 words you typed."
                    .to_owned(),
            )
            .await?
        }
    };
    let others_asked = match outcome.results.first() {
        Some(nearest) => {
            others_asked_near(pool, &nearest.slug, question_key(question).as_deref()).await
        }
        None => Vec::new(),
    };
    Ok(Discovery {
        source: None,
        question: Some(question.to_owned()),
        results: outcome.results,
        internals: outcome.internals,
        others_asked,
    })
}

/// `Ok(None)` when there's nothing to search with: no provider, or nothing
/// embedded in the current model.
async fn semantic_question(
    pool: &PgPool,
    question: &str,
    candidates: &[Candidate],
    k: usize,
    settings: &EmbeddingSettings,
) -> Result<Option<SearchOutcome>, AppError> {
    if embeddings::resolve_api_key(settings).is_none() {
        return Ok(None);
    }
    let call = Call::by_reader(pool, CallKind::Embeddings, "Question in Discover");
    let vector = pgvector::Vector::from(embeddings::embed_query(settings, question, &call).await?);
    let Some(mut outcome) = semantic(pool, &vector, None, candidates, k, &settings.model).await?
    else {
        return Ok(None);
    };
    mark_question_words(pool, question, &mut outcome.results).await?;
    Ok(Some(outcome))
}

/// The page to show when the visitor hasn't picked one.
///
/// The newest *embedded* post, not simply the newest post. Discover's whole
/// point is the semantic path, and landing a first-time visitor on a document
/// that happens to have no vectors yet shows them the fallback — an honest
/// answer to a question they didn't ask. Falls back to the newest published
/// post when nothing is embedded at all, which is the correct landing state
/// for an install with no embedding provider configured.
async fn default_source(pool: &PgPool) -> Result<Option<String>, AppError> {
    let embedded: Option<String> = sqlx::query_scalar(
        "select d.slug from documents d \
         where d.status = 'published' and d.kind = 'post' \
           and exists (select 1 from document_embeddings e where e.document_id = d.id) \
         order by d.published_at desc nulls last limit 1",
    )
    .fetch_optional(pool)
    .await?;
    if embedded.is_some() {
        return Ok(embedded);
    }

    Ok(sqlx::query_scalar(
        "select slug from documents where status = 'published' and kind = 'post' \
         order by published_at desc nulls last limit 1",
    )
    .fetch_optional(pool)
    .await?)
}

async fn load_candidates(pool: &PgPool) -> Result<Vec<Candidate>, AppError> {
    let rows = sqlx::query(
        "select slug, kind, title, summary, metadata from documents \
         where status = 'published' and kind in ('post', 'wiki')",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .filter_map(|row| {
            Some(Candidate {
                kind: Kind::parse(row.get::<String, _>("kind").as_str())?,
                slug: row.get("slug"),
                title: row.get("title"),
                summary: row.get::<Option<String>, _>("summary").map(plain_summary),
                metadata: row.get("metadata"),
            })
        })
        .collect())
}

/// A page's own position in embedding space: the centroid of its chunks.
/// Cosine distance ignores magnitude, so an unnormalized mean is the right
/// centre — no need to re-normalize it.
async fn page_centroid(
    pool: &PgPool,
    slug: &str,
    model: &str,
) -> Result<Option<pgvector::Vector>, AppError> {
    Ok(sqlx::query_scalar(
        "select avg(e.embedding)::vector from document_embeddings e \
         join documents d on d.id = e.document_id \
         where d.slug = $1 and e.model = $2",
    )
    .bind(slug)
    .bind(model)
    .fetch_optional(pool)
    .await?
    .flatten())
}

/// The nearest chunk of a document, carried with its distance.
struct ChunkHit {
    slug: String,
    distance: f64,
    chunk_index: i32,
    chunk_text: String,
}

/// `Ok(None)` means nothing is embedded in `model` — a configuration state,
/// not a failure, and the caller's cue to fall back.
async fn semantic(
    pool: &PgPool,
    query: &pgvector::Vector,
    source: Option<&Candidate>,
    candidates: &[Candidate],
    k: usize,
    model: &str,
) -> Result<Option<SearchOutcome>, AppError> {
    let (chunks_indexed, documents_indexed): (i64, i64) = sqlx::query_as(
        "select count(*), count(distinct document_id) from document_embeddings where model = $1",
    )
    .bind(model)
    .fetch_one(pool)
    .await?;
    if chunks_indexed == 0 {
        return Ok(None);
    }
    let exclude = source.map(|s| s.slug.as_str());

    // Both queries run in their own transaction so `set local` can't leak into
    // another request sharing the pooled connection.
    let mut tx = pool.begin().await?;
    // `set_config(..., is_local => true)` rather than `SET LOCAL`: the value is
    // a bind parameter, so this never becomes a formatted SQL string.
    sqlx::query("select set_config('hnsw.ef_search', $1, true)")
        .bind(EF_SEARCH.to_string())
        .execute(&mut *tx)
        .await?;
    let started = Instant::now();
    let approximate =
        nearest_chunks(&mut tx, query, exclude, model, Some(CHUNK_CANDIDATES)).await?;
    let approximate_micros = started.elapsed().as_micros();
    tx.commit().await?;

    let mut tx = pool.begin().await?;
    // Turning off index scans is what makes this exhaustive rather than
    // approximate: without the hnsw index Postgres has to touch every row, so
    // the answer is exact by construction — that's the baseline recall is
    // measured against, and also the honest cost of *not* having the index.
    sqlx::query("set local enable_indexscan = off")
        .execute(&mut *tx)
        .await?;
    sqlx::query("set local enable_bitmapscan = off")
        .execute(&mut *tx)
        .await?;
    let started = Instant::now();
    let exact = nearest_chunks(&mut tx, query, exclude, model, None).await?;
    let exact_micros = started.elapsed().as_micros();
    tx.commit().await?;

    let by_slug: HashMap<&str, &Candidate> =
        candidates.iter().map(|c| (c.slug.as_str(), c)).collect();
    let visible = |slug: &str| by_slug.contains_key(slug);

    let approximate_top: Vec<ChunkHit> = collapse_to_documents(approximate)
        .into_iter()
        .filter(|hit| visible(&hit.slug))
        .take(k)
        .collect();
    let exact_ranked: Vec<ExactNeighbour> = collapse_to_documents(exact)
        .into_iter()
        .filter(|hit| visible(&hit.slug))
        .map(|hit| ExactNeighbour {
            title: by_slug[hit.slug.as_str()].title.clone(),
            slug: hit.slug,
            distance: hit.distance,
        })
        .collect();

    let exact_top: Vec<&ExactNeighbour> = exact_ranked.iter().take(k).collect();
    let returned: HashSet<&str> = approximate_top
        .iter()
        .map(|hit| hit.slug.as_str())
        .collect();
    let missed: Vec<ExactNeighbour> = exact_top
        .iter()
        .filter(|n| !returned.contains(n.slug.as_str()))
        .map(|n| (*n).clone())
        .collect();
    let recall_at_k = if exact_top.is_empty() {
        1.0
    } else {
        (exact_top.len() - missed.len()) as f64 / exact_top.len() as f64
    };

    let source_tags = source.map(Candidate::tags).unwrap_or_default();
    let returned: Vec<&str> = approximate_top
        .iter()
        .map(|hit| hit.slug.as_str())
        .collect();
    let bodies = bodies_of(pool, &returned).await?;
    let results = approximate_top
        .into_iter()
        .filter_map(|hit| {
            let candidate = by_slug.get(hit.slug.as_str())?;
            let mut result = result_of(candidate, &source_tags, Some(hit.distance));
            result.passage = readable_passage(
                hit.chunk_index,
                &hit.chunk_text,
                bodies.get(&hit.slug)?,
                candidate.summary.as_deref(),
            );
            Some(result)
        })
        .collect();

    Ok(Some(SearchOutcome {
        results,
        internals: DiscoverInternals::Embeddings {
            model: model.to_owned(),
            documents_indexed,
            chunks_indexed,
            ef_search: EF_SEARCH,
            chunk_candidates: CHUNK_CANDIDATES,
            approximate_micros,
            exact_micros,
            k,
            recall_at_k,
            missed,
            distribution: exact_ranked,
        },
    }))
}

/// Fewer characters of prose than this say nothing on their own, such as the one line between two listings.
const SHORTEST_PASSAGE: usize = 60;

/// A chunk as a person can read it: its prose without the Markdown, or the page's summary where the chunk is a listing or a
/// drawing. `None` when there is neither.
fn readable_passage(
    chunk_index: i32,
    chunk_text: &str,
    body: &str,
    summary: Option<&str>,
) -> Option<Passage> {
    let prose = render::claims::plain_text_of_part(body, chunk_text)
        .filter(|text| text.chars().count() >= SHORTEST_PASSAGE);
    if let Some(text) = prose {
        return Some(Passage {
            index: Some(chunk_index + 1),
            text,
        });
    }
    summary
        .filter(|text| !text.trim().is_empty())
        .map(|text| Passage {
            index: None,
            text: text.to_owned(),
        })
}

/// The Markdown of each of these pages.
async fn bodies_of(pool: &PgPool, slugs: &[&str]) -> Result<HashMap<String, String>, AppError> {
    let rows: Vec<(String, String)> =
        sqlx::query_as("select slug, body_markdown from documents where slug = any($1)")
            .bind(slugs)
            .fetch_all(pool)
            .await?;
    Ok(rows.into_iter().collect())
}

/// Chunks by distance to `query`. With a `limit` the `hnsw` index answers;
/// without one the caller has turned index scans off and this is the exact
/// scan. Collapsing to documents happens afterwards, by best chunk: a document
/// is as close as its closest passage, not as close as its average one — a
/// long post with one deeply relevant section is a good suggestion, and
/// averaging would bury it.
async fn nearest_chunks(
    tx: &mut sqlx::PgConnection,
    query: &pgvector::Vector,
    exclude_slug: Option<&str>,
    model: &str,
    limit: Option<i64>,
) -> Result<Vec<ChunkHit>, AppError> {
    let rows = sqlx::query(
        "select d.slug, e.embedding <=> $1 as distance, e.chunk_index, e.chunk_text \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         where e.model = $2 and d.status = 'published' \
           and ($3::text is null or d.slug <> $3) \
         order by e.embedding <=> $1 \
         limit $4",
    )
    .bind(query)
    .bind(model)
    .bind(exclude_slug)
    .bind(limit)
    .fetch_all(&mut *tx)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| ChunkHit {
            slug: row.get("slug"),
            distance: row.get("distance"),
            chunk_index: row.get("chunk_index"),
            chunk_text: row.get("chunk_text"),
        })
        .collect())
}

/// Hits arrive sorted by distance, so the first one for a slug is that
/// document's best chunk and every later one can be dropped.
fn collapse_to_documents(hits: Vec<ChunkHit>) -> Vec<ChunkHit> {
    let mut seen = HashSet::new();
    hits.into_iter()
        .filter(|hit| seen.insert(hit.slug.clone()))
        .collect()
}

/// `ts_headline` options for a passage: the stretch of it that shares the
/// most words with the question, trimmed to a few lines.
fn headline_options() -> String {
    format!(
        "StartSel={MATCH_START}, StopSel={MATCH_END}, MaxWords=40, MinWords=18, \
         ShortWord=2, MaxFragments=1, FragmentDelimiter= … "
    )
}

/// Marks the question's words inside each passage, so the reader sees where it
/// touches the question. The match was by meaning; this only shows the overlap
/// in wording, and a passage that shares no words is left unmarked.
async fn mark_question_words(
    pool: &PgPool,
    question: &str,
    results: &mut [DiscoverResult],
) -> Result<(), AppError> {
    let Some(tsquery) = any_word_tsquery(question) else {
        return Ok(());
    };
    let texts: Vec<String> = results
        .iter()
        .map(|r| {
            r.passage
                .as_ref()
                .map(|p| p.text.clone())
                .unwrap_or_default()
        })
        .collect();
    let marked: Vec<String> = sqlx::query_scalar(
        "select ts_headline('english', u.text, to_tsquery('english', $1), $2) \
         from unnest($3::text[]) with ordinality as u(text, position) \
         order by u.position",
    )
    .bind(tsquery)
    .bind(headline_options())
    .bind(&texts)
    .fetch_all(pool)
    .await?;
    for (result, text) in results.iter_mut().zip(marked) {
        if let Some(passage) = result.passage.as_mut() {
            passage.text = text;
        }
    }
    Ok(())
}

/// Sets `linked` on every result an authored link joins to `source`.
async fn mark_linked(
    pool: &PgPool,
    source: &str,
    results: &mut [DiscoverResult],
) -> Result<(), AppError> {
    let slugs: Vec<&str> = results.iter().map(|r| r.slug.as_str()).collect();
    let linked: Vec<String> = sqlx::query_scalar(
        "select case when d.slug = $1 then l.to_slug else d.slug end \
         from document_links l join documents d on d.id = l.from_document_id \
         where (d.slug = $1 and l.to_slug = any($2)) or (l.to_slug = $1 and d.slug = any($2))",
    )
    .bind(source)
    .bind(&slugs)
    .fetch_all(pool)
    .await?;
    let linked: HashSet<String> = linked.into_iter().collect();
    for result in results {
        result.linked = linked.contains(&result.slug);
    }
    Ok(())
}

/// The fallback signal: tags in common, then a shared topic as a tiebreak.
/// Deliberately not dressed up as a similarity score — it returns `distance:
/// null`, and the panel beside it says which signal produced the list.
fn by_tag_overlap(
    source: &Candidate,
    candidates: &[Candidate],
    k: usize,
    reason: String,
) -> SearchOutcome {
    let source_tags = source.tags();
    let source_topic = source.topic();

    let every_page: Vec<(usize, &Candidate)> = candidates
        .iter()
        .filter(|c| c.slug != source.slug)
        .map(|c| {
            let shared = c.tags().iter().filter(|t| source_tags.contains(t)).count();
            let topic_bonus = usize::from(!source_topic.is_empty() && c.topic() == source_topic);
            (shared * 2 + topic_bonus, c)
        })
        .collect();
    let scores = every_page.iter().map(|(score, _)| *score as i64).collect();
    let mut scored: Vec<(usize, &Candidate)> = every_page
        .into_iter()
        .filter(|(score, _)| *score > 0)
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.slug.cmp(&b.1.slug)));

    let results = scored
        .into_iter()
        .take(k)
        .map(|(_, candidate)| result_of(candidate, &source_tags, None))
        .collect();

    SearchOutcome {
        results,
        internals: DiscoverInternals::Tags {
            reason,
            documents_scanned: candidates.len() as i64,
            scores,
        },
    }
}

/// A question's fallback: full-text search over the same weighted index ⌘K
/// uses, matching any of the question's words, ranked by `ts_rank_cd`.
async fn by_words(
    pool: &PgPool,
    question: &str,
    candidates: &[Candidate],
    k: usize,
    reason: String,
) -> Result<SearchOutcome, AppError> {
    let documents_scanned = candidates.len() as i64;
    let Some(tsquery) = any_word_tsquery(question) else {
        return Ok(SearchOutcome {
            results: Vec::new(),
            internals: DiscoverInternals::Words {
                reason,
                documents_scanned,
                scores: vec![0; candidates.len()],
            },
        });
    };
    let rows = sqlx::query(
        "with q as (select to_tsquery('english', $1) as query) \
         select slug, ts_rank_cd(search_tsv, q.query, 1)::float8 as rank, \
                ts_headline('english', search_text, q.query, $2) as snippet \
         from documents, q \
         where status = 'published' and search_tsv @@ q.query \
         order by rank desc, published_at desc",
    )
    .bind(tsquery)
    .bind(headline_options())
    .fetch_all(pool)
    .await?;

    let by_slug: HashMap<&str, &Candidate> =
        candidates.iter().map(|c| (c.slug.as_str(), c)).collect();
    let matched: Vec<(&Candidate, f64, String)> = rows
        .iter()
        .filter_map(|row| {
            let candidate = by_slug.get(row.get::<String, _>("slug").as_str())?;
            Some((*candidate, row.get("rank"), row.get("snippet")))
        })
        .collect();
    let mut scores: Vec<i64> = matched
        .iter()
        .map(|(_, rank, _)| (rank * 1000.0).round() as i64)
        .collect();
    scores.resize(candidates.len().max(scores.len()), 0);
    let internals = DiscoverInternals::Words {
        reason,
        documents_scanned,
        scores,
    };
    let hits: Vec<(&Candidate, f64, String)> = matched.into_iter().take(k).collect();
    let best = hits
        .first()
        .map(|hit| hit.1)
        .unwrap_or(1.0)
        .max(f64::EPSILON);
    let results = hits
        .into_iter()
        .map(|(candidate, rank, snippet)| {
            let mut result = result_of(candidate, &[], None);
            result.score = ((rank / best) * 100.0).clamp(4.0, 100.0) as i32;
            result.passage = Some(Passage {
                index: None,
                text: snippet,
            });
            result
        })
        .collect();
    Ok(SearchOutcome { results, internals })
}

fn result_of(
    candidate: &Candidate,
    source_tags: &[String],
    distance: Option<f64>,
) -> DiscoverResult {
    let tags = candidate.tags();
    let shared_tags: Vec<String> = tags
        .iter()
        .filter(|tag| source_tags.contains(tag))
        .cloned()
        .collect();
    DiscoverResult {
        href: candidate.href().unwrap_or_default(),
        slug: candidate.slug.clone(),
        title: candidate.title.clone(),
        kind: candidate.kind.as_str().to_owned(),
        summary: candidate.summary.clone(),
        topic: candidate.topic(),
        score: score_from(distance, &shared_tags),
        distance,
        tags,
        shared_tags,
        passage: None,
        linked: false,
    }
}

/// Cosine distance to a 0–100 bar. Distances in a single-author corpus cluster
/// in a narrow band well below 1, so the scale is stretched over 0..0.6 —
/// mapping the full 0..2 range would render every real result as a near-empty
/// bar and make the strongest match indistinguishable from the weakest.
fn score_from(distance: Option<f64>, shared_tags: &[String]) -> i32 {
    match distance {
        Some(distance) => (((0.6 - distance) / 0.6) * 100.0).clamp(4.0, 100.0) as i32,
        // The fallback has no distance; the bar reflects tag overlap instead,
        // saturating at three shared tags.
        None => ((shared_tags.len().min(3) as f64 / 3.0) * 100.0).max(20.0) as i32,
    }
}

// ── the map ─────────────────────────────────────────────────────────────────

/// One page, placed by meaning.
#[derive(Serialize)]
pub struct MapPoint {
    pub slug: String,
    pub title: String,
    pub href: String,
    pub kind: String,
    pub topic: String,
    /// 0–1 across the map's width and height.
    pub x: f64,
    pub y: f64,
}

#[derive(Serialize)]
pub struct DiscoverMap {
    pub model: String,
    pub points: Vec<MapPoint>,
}

/// Every embedded page, projected onto a plane
/// ([`project_to_plane`]). `None` when nothing is embedded: without vectors
/// there is no meaning to place pages by.
pub async fn map(pool: &PgPool) -> Result<Option<DiscoverMap>, AppError> {
    let model = embeddings::load_settings(pool).await.model;
    let candidates = load_candidates(pool).await?;
    let by_slug: HashMap<&str, &Candidate> =
        candidates.iter().map(|c| (c.slug.as_str(), c)).collect();
    let centroids: Vec<Centroid> = load_centroids(pool, &model)
        .await?
        .into_iter()
        .filter(|c| by_slug.contains_key(c.slug.as_str()))
        .collect();
    if centroids.is_empty() {
        return Ok(None);
    }
    let vectors: Vec<Vec<f32>> = centroids
        .iter()
        .map(|c| c.embedding.as_slice().to_vec())
        .collect();
    let points = centroids
        .iter()
        .zip(project_to_plane(&vectors))
        .map(|(centroid, (x, y))| {
            let candidate = by_slug[centroid.slug.as_str()];
            MapPoint {
                slug: candidate.slug.clone(),
                title: candidate.title.clone(),
                href: candidate.href().unwrap_or_default(),
                kind: candidate.kind.as_str().to_owned(),
                topic: candidate.topic(),
                x,
                y,
            }
        })
        .collect();
    Ok(Some(DiscoverMap { model, points }))
}

// ── surprise ────────────────────────────────────────────────────────────────

/// Pages nearer than this rank are what Passages already shows; "far, but
/// related" starts after them.
const SURPRISE_SKIP_NEAREST: usize = 5;
/// How many pages past the nearest ones "Another" cycles through.
const SURPRISE_BAND: usize = 6;

/// One step of the route from the source to a surprise.
#[derive(Serialize)]
pub struct BridgeStep {
    pub slug: String,
    pub title: String,
    /// `authored`, `tag` or `semantic`: why this step follows the last.
    pub hop: &'static str,
}

#[derive(Serialize)]
pub struct FarPick {
    pub result: DiscoverResult,
    /// From the source to the pick, source excluded, pick included. Empty when
    /// nothing joins them but the distance itself.
    pub bridge: Vec<BridgeStep>,
}

#[derive(Serialize)]
pub struct SameIdea {
    pub result: DiscoverResult,
    /// The two passages, one from each page, that sit closest together.
    pub source_passage: Passage,
    pub passage: Passage,
}

#[derive(Serialize)]
pub struct Surprise {
    pub source: DiscoverSource,
    pub far: Option<FarPick>,
    pub same_idea: Option<SameIdea>,
}

/// Two picks a neighbour list wouldn't show: a page in another topic past the
/// nearest few (`turn` cycles through them), and the nearest page that shares
/// neither topic nor tags with the source. `Ok(None)` when the source isn't
/// published or isn't embedded.
pub async fn surprise(
    pool: &PgPool,
    source_slug: &str,
    turn: usize,
) -> Result<Option<Surprise>, AppError> {
    let model = embeddings::load_settings(pool).await.model;
    let candidates = load_candidates(pool).await?;
    let Some(source) = candidates.iter().find(|c| c.slug == source_slug) else {
        return Ok(None);
    };
    let centroids = load_centroids(pool, &model).await?;
    let Some(origin) = centroids.iter().find(|c| c.slug == source.slug) else {
        return Ok(None);
    };
    let by_slug: HashMap<&str, &Candidate> =
        candidates.iter().map(|c| (c.slug.as_str(), c)).collect();
    let mut ranked: Vec<(&Candidate, f64)> = centroids
        .iter()
        .filter(|c| c.slug != source.slug)
        .filter_map(|c| {
            let candidate = by_slug.get(c.slug.as_str())?;
            let distance = cosine_distance(origin.embedding.as_slice(), c.embedding.as_slice());
            Some((*candidate, distance))
        })
        .collect();
    ranked.sort_by(|a, b| a.1.total_cmp(&b.1));

    let source_topic = source.topic();
    let source_tags = source.tags();
    let far_band: Vec<&(&Candidate, f64)> = ranked
        .iter()
        .skip(SURPRISE_SKIP_NEAREST)
        .filter(|(c, _)| c.topic() != source_topic)
        .take(SURPRISE_BAND)
        .collect();
    let far_pick = (!far_band.is_empty()).then(|| far_band[turn % far_band.len()]);
    let same_idea_pick = ranked.iter().find(|(c, _)| {
        c.topic() != source_topic
            && !c.tags().iter().any(|t| source_tags.contains(t))
            && far_pick.is_none_or(|(far, _)| far.slug != c.slug)
    });

    let far = match far_pick {
        Some((candidate, distance)) => Some(FarPick {
            result: result_of(candidate, &source_tags, Some(*distance)),
            bridge: bridge(pool, &source.slug, &candidate.slug, &candidates).await?,
        }),
        None => None,
    };
    let same_idea = match same_idea_pick {
        Some((candidate, distance)) => closest_passages(pool, source, candidate, &model)
            .await?
            .map(|(source_passage, passage)| SameIdea {
                result: result_of(candidate, &source_tags, Some(*distance)),
                source_passage,
                passage,
            }),
        None => None,
    };
    Ok(Some(Surprise {
        source: source.view(),
        far,
        same_idea,
    }))
}

async fn bridge(
    pool: &PgPool,
    from: &str,
    to: &str,
    pages: &[Candidate],
) -> Result<Vec<BridgeStep>, AppError> {
    let (route, _) = crate::infra::connect::connect(pool, from, to).await?;
    Ok(route
        .into_iter()
        .map(|step| BridgeStep {
            title: pages
                .iter()
                .find(|page| page.slug == step.to)
                .map(|page| page.title.clone())
                .unwrap_or_else(|| step.to.clone()),
            slug: step.to,
            hop: step.hop.as_str(),
        })
        .collect())
}

/// The pair of chunks, one from each page, with the smallest distance between
/// them: where two pages in different topics say the same thing.
async fn closest_passages(
    pool: &PgPool,
    a: &Candidate,
    b: &Candidate,
    model: &str,
) -> Result<Option<(Passage, Passage)>, AppError> {
    let row = sqlx::query(
        "select ea.chunk_index as a_index, ea.chunk_text as a_text, \
                eb.chunk_index as b_index, eb.chunk_text as b_text \
         from document_embeddings ea join documents da on da.id = ea.document_id \
         cross join document_embeddings eb join documents db on db.id = eb.document_id \
         where da.slug = $1 and db.slug = $2 and ea.model = $3 and eb.model = $3 \
         order by ea.embedding <=> eb.embedding \
         limit 1",
    )
    .bind(&a.slug)
    .bind(&b.slug)
    .bind(model)
    .fetch_optional(pool)
    .await?;
    let Some(row) = row else { return Ok(None) };
    let bodies = bodies_of(pool, &[&a.slug, &b.slug]).await?;
    let passage_of = |page: &Candidate, index: &str, text: &str| {
        readable_passage(
            row.get(index),
            row.get(text),
            bodies.get(&page.slug)?,
            page.summary.as_deref(),
        )
    };
    Ok(passage_of(a, "a_index", "a_text").zip(passage_of(b, "b_index", "b_text")))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candidate(slug: &str, metadata: JsonValue) -> Candidate {
        Candidate {
            slug: slug.to_owned(),
            title: slug.to_owned(),
            kind: Kind::Post,
            summary: None,
            metadata,
        }
    }

    #[test]
    fn tag_fallback_ranks_by_overlap_and_excludes_the_source() {
        let source = candidate("source", serde_json::json!({ "tags": ["rust", "async"] }));
        let candidates = vec![
            candidate("source", serde_json::json!({ "tags": ["rust", "async"] })),
            candidate("both", serde_json::json!({ "tags": ["rust", "async"] })),
            candidate("one", serde_json::json!({ "tags": ["rust"] })),
            candidate("none", serde_json::json!({ "tags": ["css"] })),
        ];
        let discovery = by_tag_overlap(&source, &candidates, 5, "test".to_owned());
        let slugs: Vec<&str> = discovery.results.iter().map(|r| r.slug.as_str()).collect();
        assert_eq!(slugs, ["both", "one"]);
    }

    #[test]
    fn a_closer_distance_scores_higher_and_stays_within_the_bar() {
        assert!(score_from(Some(0.05), &[]) > score_from(Some(0.4), &[]));
        assert!(score_from(Some(0.0), &[]) <= 100);
        // Beyond the stretched range the bar bottoms out rather than going
        // negative and rendering as an inverted fill.
        assert!(score_from(Some(1.9), &[]) >= 4);
    }
}
