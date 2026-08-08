//! Semantic "discover" — pages about the same thing, in different words
//! (ADR-033).
//!
//! Runs two queries per request: nearest neighbours through the `hnsw` index
//! on `document_embeddings`, then the same query with index scans disabled —
//! an exhaustive scan, and therefore the exact answer to score the first
//! against. An ANN index trades recall for speed, so reporting the speed
//! alone reports half of it; both are measured and returned.
//!
//! An unconfigured embedding provider is a normal state (it's opt-in), so
//! this degrades to tag overlap and says which signal produced the list.

use std::collections::HashMap;
use std::time::Instant;

use serde::Serialize;
use serde_json::Value as JsonValue;
use sqlx::{PgPool, Row};

use crate::domain::{Kind, public_path};
use crate::error::AppError;
use crate::infra::ai::embeddings;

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
    /// Cosine distance, 0 (identical) to 2 (opposite). `None` in the tag
    /// fallback, where there is no vector to measure.
    pub distance: Option<f64>,
    pub shared_tags: Vec<String>,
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
    /// Echoed back because the caller may not have picked it — see
    /// [`default_source`].
    pub source: DiscoverSource,
    pub results: Vec<DiscoverResult>,
    pub internals: DiscoverInternals,
}

/// What a search produced, before it's paired with the source it started from.
/// The two search paths build this; only `discover` knows the source.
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
        self.metadata
            .get("tags")
            .and_then(JsonValue::as_array)
            .map(|tags| {
                tags.iter()
                    .filter_map(JsonValue::as_str)
                    .map(|tag| tag.trim().to_lowercase())
                    .filter(|tag| !tag.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    }

    fn topic(&self) -> String {
        self.metadata
            .get("topic")
            .and_then(JsonValue::as_str)
            .map(|t| t.trim().to_lowercase())
            .filter(|t| !t.is_empty())
            .or_else(|| self.tags().first().cloned())
            .unwrap_or_default()
    }

    fn href(&self) -> Option<String> {
        public_path(self.kind, &self.slug, &self.metadata)
    }
}

/// Neighbours of `source_slug`, semantic if the corpus is embedded and by tag
/// overlap if it isn't. A `None` slug means "pick a good one" (see
/// [`default_source`]); `Ok(None)` means the named slug isn't a published
/// document — distinct from an error, so the web edge answers 404.
pub async fn discover(
    pool: &PgPool,
    source_slug: Option<&str>,
    k: usize,
) -> Result<Option<Discovery>, AppError> {
    let candidates = load_candidates(pool).await?;
    let source_slug = match source_slug {
        Some(slug) => slug.to_owned(),
        None => match default_source(pool).await? {
            Some(slug) => slug,
            None => return Ok(None),
        },
    };
    let Some(source) = candidates.iter().find(|c| c.slug == source_slug) else {
        return Ok(None);
    };
    let source_view = DiscoverSource {
        slug: source.slug.clone(),
        title: source.title.clone(),
        href: source.href().unwrap_or_default(),
        summary: source.summary.clone(),
    };

    let settings = embeddings::load_settings(pool).await;
    let outcome = match semantic(pool, source, &candidates, k, &settings.model).await {
        Ok(Some(outcome)) => outcome,
        Ok(None) => by_tag_overlap(
            source,
            &candidates,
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
                &candidates,
                k,
                "Semantic search is unavailable right now.".to_owned(),
            )
        }
    };
    Ok(Some(Discovery {
        source: source_view,
        results: outcome.results,
        internals: outcome.internals,
    }))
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
         where status = 'published' and kind in ('post', 'project', 'wiki')",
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
                summary: row.get("summary"),
                metadata: row.get("metadata"),
            })
        })
        .collect())
}

/// `Ok(None)` means "the source document isn't embedded" — a configuration
/// state, not a failure, and the caller's cue to fall back.
async fn semantic(
    pool: &PgPool,
    source: &Candidate,
    candidates: &[Candidate],
    k: usize,
    model: &str,
) -> Result<Option<SearchOutcome>, AppError> {
    // The document's own position in embedding space: the centroid of its
    // chunks. Cosine distance ignores magnitude, so an unnormalized mean is
    // the right centre — no need to re-normalize it.
    let centroid: Option<pgvector::Vector> = sqlx::query_scalar(
        "select avg(e.embedding)::vector from document_embeddings e \
         join documents d on d.id = e.document_id \
         where d.slug = $1 and e.model = $2",
    )
    .bind(&source.slug)
    .bind(model)
    .fetch_optional(pool)
    .await?
    .flatten();

    let Some(centroid) = centroid else {
        return Ok(None);
    };

    let (chunks_indexed, documents_indexed): (i64, i64) = sqlx::query_as(
        "select count(*), count(distinct document_id) from document_embeddings where model = $1",
    )
    .bind(model)
    .fetch_one(pool)
    .await?;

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
    let approximate = nearest_documents(&mut tx, &centroid, &source.slug, model).await?;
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
    let exact = exact_documents(&mut tx, &centroid, &source.slug, model).await?;
    let exact_micros = started.elapsed().as_micros();
    tx.commit().await?;

    let by_slug: HashMap<&str, &Candidate> =
        candidates.iter().map(|c| (c.slug.as_str(), c)).collect();
    let visible = |slug: &str| by_slug.contains_key(slug);

    let approximate_top: Vec<(String, f64)> = approximate
        .into_iter()
        .filter(|(slug, _)| visible(slug))
        .take(k)
        .collect();
    let exact_ranked: Vec<ExactNeighbour> = exact
        .into_iter()
        .filter(|(slug, _)| visible(slug))
        .map(|(slug, distance)| ExactNeighbour {
            title: by_slug[slug.as_str()].title.clone(),
            slug,
            distance,
        })
        .collect();

    let exact_top: Vec<&ExactNeighbour> = exact_ranked.iter().take(k).collect();
    let returned: std::collections::HashSet<&str> = approximate_top
        .iter()
        .map(|(slug, _)| slug.as_str())
        .collect();
    let hits = exact_top
        .iter()
        .filter(|n| returned.contains(n.slug.as_str()))
        .count();
    let missed: Vec<ExactNeighbour> = exact_top
        .iter()
        .filter(|n| !returned.contains(n.slug.as_str()))
        .map(|n| (*n).clone())
        .collect();
    let recall_at_k = if exact_top.is_empty() {
        1.0
    } else {
        hits as f64 / exact_top.len() as f64
    };

    let source_tags = source.tags();
    let results = approximate_top
        .into_iter()
        .filter_map(|(slug, distance)| {
            let candidate = by_slug.get(slug.as_str())?;
            Some(result_of(candidate, &source_tags, Some(distance)))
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

/// Nearest documents through the `hnsw` index. Chunk-level results collapse to
/// their document by best chunk: a document is as close as its closest passage,
/// not as close as its average one — a long post with one deeply relevant
/// section is a good suggestion, and averaging would bury it.
async fn nearest_documents(
    tx: &mut sqlx::PgConnection,
    centroid: &pgvector::Vector,
    exclude_slug: &str,
    model: &str,
) -> Result<Vec<(String, f64)>, AppError> {
    let rows = sqlx::query(
        "select d.slug, e.embedding <=> $1 as distance \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         where e.model = $2 and d.status = 'published' and d.slug <> $3 \
         order by e.embedding <=> $1 \
         limit $4",
    )
    .bind(centroid)
    .bind(model)
    .bind(exclude_slug)
    .bind(CHUNK_CANDIDATES)
    .fetch_all(&mut *tx)
    .await?;

    Ok(collapse_to_documents(rows))
}

async fn exact_documents(
    tx: &mut sqlx::PgConnection,
    centroid: &pgvector::Vector,
    exclude_slug: &str,
    model: &str,
) -> Result<Vec<(String, f64)>, AppError> {
    let rows = sqlx::query(
        "select d.slug, e.embedding <=> $1 as distance \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         where e.model = $2 and d.status = 'published' and d.slug <> $3 \
         order by e.embedding <=> $1",
    )
    .bind(centroid)
    .bind(model)
    .bind(exclude_slug)
    .fetch_all(&mut *tx)
    .await?;

    Ok(collapse_to_documents(rows))
}

/// Rows arrive already sorted by distance, so the first row for a slug is
/// that document's best chunk and every later one can be dropped.
fn collapse_to_documents(rows: Vec<sqlx::postgres::PgRow>) -> Vec<(String, f64)> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for row in rows {
        let slug: String = row.get("slug");
        let distance: f64 = row.get("distance");
        if seen.insert(slug.clone()) {
            out.push((slug, distance));
        }
    }
    out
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

    let mut scored: Vec<(usize, &Candidate)> = candidates
        .iter()
        .filter(|c| c.slug != source.slug)
        .map(|c| {
            let shared = c.tags().iter().filter(|t| source_tags.contains(t)).count();
            let topic_bonus = usize::from(!source_topic.is_empty() && c.topic() == source_topic);
            (shared * 2 + topic_bonus, c)
        })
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
        },
    }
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
