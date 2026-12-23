//! Reader search over published documents: full text, code, and meaning
//! (docs/redesign IMPLEMENTATION §4.8). The ⌘K palette fuses these with its own
//! type-ahead over titles and tags.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::domain::search::{contains_pattern, first_matching_line};
use crate::domain::{AiFeature, Kind};
use crate::error::AppError;
use crate::infra::ai::embeddings;
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::embeddings_repo::Scope;

/// Delimiters `ts_headline` wraps matched terms in.
///
/// Control characters, not `<mark>`: the snippet crosses a JSON boundary and
/// gets rendered by React, so emitting HTML here would mean the frontend had
/// to `dangerouslySetInnerHTML` a string built from document content. These
/// can't occur in prose, so the frontend splits on them and emits real
/// elements (see `lib/searchSnippet.ts`).
pub const MATCH_START: &str = "\u{2}";
pub const MATCH_END: &str = "\u{3}";

const TEXT_LIMIT: i64 = 20;
const CODE_LIMIT: i64 = 20;
/// Chunks, not documents: several chunks of one page collapse into one hit.
const MEANING_CHUNKS: i64 = 16;

/// A published document the full-text query matched.
#[derive(sqlx::FromRow)]
pub struct TextHit {
    pub slug: String,
    pub kind: String,
    pub title: String,
    pub summary: Option<String>,
    pub reading_min: i32,
    pub metadata: JsonValue,
    pub series_name: Option<String>,
    pub published_at: Option<OffsetDateTime>,
    /// The title itself matched, not only the summary or body.
    pub title_match: bool,
    /// The matching passage, or `None` when nothing in the body matched.
    pub snippet: Option<String>,
}

/// Title matches first, then by rank: title over summary over body (the weights in
/// migration 0017), normalised by length so a long page can't win on repetition alone.
pub async fn full_text(pool: &PgPool, tsquery: &str) -> Result<Vec<TextHit>, AppError> {
    let mut hits = sqlx::query_as::<_, TextHit>(
        "with q as (select to_tsquery('english', $1) as query) \
         select slug, kind, title, summary, reading_min, metadata, published_at, \
                (select s.name from series s where s.id = documents.series_id) as series_name, \
                to_tsvector('english', title) @@ q.query as title_match, \
                ts_headline('english', search_text, q.query, $2) as snippet \
         from documents, q \
         where status = 'published' and search_tsv @@ q.query \
         order by title_match desc, ts_rank_cd(search_tsv, q.query, 1) desc, published_at desc \
         limit $3",
    )
    .bind(tsquery)
    .bind(format!(
        "StartSel={MATCH_START}, StopSel={MATCH_END}, MaxWords=28, MinWords=10, \
         ShortWord=2, MaxFragments=1, FragmentDelimiter= … "
    ))
    .bind(TEXT_LIMIT)
    .fetch_all(pool)
    .await?;
    // With no match in the body, `ts_headline` falls back to the opening words,
    // which read as a non-sequitur under the query. The summary shows instead.
    for hit in &mut hits {
        hit.snippet = hit.snippet.take().filter(|text| text.contains(MATCH_START));
    }
    Ok(hits)
}

/// The published documents with these slugs, as hits that matched nothing in particular, in the
/// order the slugs are given. A slug with no published document is skipped.
pub async fn by_slugs(pool: &PgPool, slugs: &[&str]) -> Result<Vec<TextHit>, AppError> {
    let owned: Vec<String> = slugs.iter().map(|slug| (*slug).to_owned()).collect();
    let mut hits = sqlx::query_as::<_, TextHit>(
        "select slug, kind, title, summary, reading_min, metadata, published_at, \
                (select s.name from series s where s.id = documents.series_id) as series_name, \
                true as title_match, null::text as snippet \
         from documents where status = 'published' and slug = any($1)",
    )
    .bind(&owned)
    .fetch_all(pool)
    .await?;
    hits.sort_by_key(|hit| slugs.iter().position(|slug| *slug == hit.slug));
    Ok(hits)
}

/// Of these slugs, the ones whose document is not of a kind in `left_out`.
pub async fn slugs_in_scope(
    pool: &PgPool,
    slugs: &[String],
    left_out: &[&str],
) -> Result<Vec<String>, AppError> {
    let left_out: Vec<String> = left_out.iter().map(|kind| (*kind).to_owned()).collect();
    Ok(sqlx::query_scalar(
        "select slug from documents where slug = any($1) and not (kind = any($2))",
    )
    .bind(slugs)
    .bind(&left_out)
    .fetch_all(pool)
    .await?)
}

/// Below this word similarity a "close match" is a different word, not a typo.
const CLOSE_MATCH_MIN_SIMILARITY: f32 = 0.4;

/// Documents whose title or text contains something *like* the phrase (`pg_trgm`
/// word similarity), for a search that found nothing exactly: "retrey lop" still
/// finds "retry loop". Title similarity ranks first. Never carries a snippet, as
/// the text that matched is not the text typed.
pub async fn close_matches(pool: &PgPool, phrase: &str) -> Result<Vec<TextHit>, AppError> {
    Ok(sqlx::query_as::<_, TextHit>(
        "select slug, kind, title, summary, reading_min, metadata, published_at, \
                (select s.name from series s where s.id = documents.series_id) as series_name, \
                false as title_match, null::text as snippet \
         from documents, \
              lateral (select word_similarity($1, lower(title)) as in_title, \
                              word_similarity($1, lower(search_text)) as in_text) sim \
         where status = 'published' and greatest(sim.in_title, sim.in_text) >= $2 \
         order by sim.in_title desc, sim.in_text desc, published_at desc \
         limit $3",
    )
    .bind(phrase)
    .bind(CLOSE_MATCH_MIN_SIMILARITY)
    .bind(TEXT_LIMIT)
    .fetch_all(pool)
    .await?)
}

/// A line of published code that contains what was typed.
pub struct CodeHit {
    pub slug: String,
    pub kind: Kind,
    pub title: String,
    pub metadata: JsonValue,
    pub language: String,
    pub filename: Option<String>,
    /// 1-based, within the code block.
    pub line: usize,
    pub text: String,
}

#[derive(sqlx::FromRow)]
struct CodeRow {
    slug: String,
    kind: String,
    title: String,
    metadata: JsonValue,
    language: String,
    filename: Option<String>,
    code: String,
}

/// Substring match, case-insensitive: identifiers and SQL keywords are searched
/// as written, which stemming would mangle.
pub async fn code(pool: &PgPool, typed: &str) -> Result<Vec<CodeHit>, AppError> {
    let rows = sqlx::query_as::<_, CodeRow>(
        "select d.slug, d.kind, d.title, d.metadata, c.language, c.filename, c.code \
         from document_code_blocks c join documents d on d.id = c.document_id \
         where d.status = 'published' and c.code ilike $1 \
         order by d.published_at desc, c.position \
         limit $2",
    )
    .bind(contains_pattern(typed))
    .bind(CODE_LIMIT)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let (line, text) = first_matching_line(&row.code, typed)?;
            Some(CodeHit {
                kind: Kind::parse(&row.kind)?,
                text: text.to_owned(),
                slug: row.slug,
                title: row.title,
                metadata: row.metadata,
                language: row.language,
                filename: row.filename,
                line,
            })
        })
        .collect())
}

/// A published document whose meaning is close to the query, with the passage
/// that was closest.
pub struct MeaningHit {
    pub slug: String,
    pub passage: String,
}

/// `None` when no embedding provider is configured, the owner switched matching by
/// meaning off (or the AI cap is spent), or the provider failed: meaning is
/// the one tier that depends on an outside service, so it is best effort.
pub async fn meaning(pool: &PgPool, typed: &str) -> Option<Vec<MeaningHit>> {
    if let Err(err) = ai_usage::admit(pool, AiFeature::Passages).await {
        tracing::debug!(error = %err, "meaning search skipped");
        return None;
    }
    let settings = embeddings::load_settings(pool).await;
    embeddings::resolve_api_key(&settings)?;
    let chunks = match embeddings::search_similar(
        pool,
        &settings,
        typed,
        MEANING_CHUNKS,
        Scope::PublishedOnly,
        &Call::by_reader(pool, CallKind::Embeddings, "Search on the site"),
    )
    .await
    {
        Ok(chunks) => chunks,
        Err(err) => {
            tracing::warn!(error = %err, "meaning search failed");
            return None;
        }
    };
    let mut hits: Vec<MeaningHit> = Vec::new();
    for chunk in chunks {
        if hits.iter().any(|h| h.slug == chunk.document_slug) {
            continue;
        }
        hits.push(MeaningHit {
            slug: chunk.document_slug,
            passage: chunk.chunk_text,
        });
    }
    Some(hits)
}

/// What the type-ahead index is made from, for one published document.
#[derive(sqlx::FromRow)]
pub struct IndexEntry {
    pub slug: String,
    pub kind: String,
    pub title: String,
    pub summary: Option<String>,
    pub reading_min: i32,
    pub metadata: JsonValue,
    pub published_at: Option<OffsetDateTime>,
    pub series_name: Option<String>,
    /// Rendered body, read only for its headings.
    pub body_html: String,
}

/// Every published document, newest first.
pub async fn index_entries(pool: &PgPool) -> Result<Vec<IndexEntry>, AppError> {
    Ok(sqlx::query_as(
        "select slug, kind, title, summary, reading_min, metadata, published_at, body_html, \
                (select s.name from series s where s.id = documents.series_id) as series_name \
         from documents where status = 'published' \
         order by published_at desc nulls last",
    )
    .fetch_all(pool)
    .await?)
}

/// A name for the published documents as they are now, which changes with any of them. It reads the version Postgres
/// gives a row on every write (`xmin`), because a rename and a tag clean-up change a page and leave `updated_at` alone.
pub async fn published_version(pool: &PgPool) -> Result<String, AppError> {
    Ok(sqlx::query_scalar(
        "select md5(coalesce(string_agg(d.id::text || d.xmin::text || coalesce(s.xmin::text, ''), ',' order by d.id), '')) \
         from documents d left join series s on s.id = d.series_id where d.status = 'published'",
    )
    .fetch_one(pool)
    .await?)
}

/// How many code blocks the published documents hold.
pub async fn published_code_blocks(pool: &PgPool) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar(
        "select count(*) from document_code_blocks c \
         join documents d on d.id = c.document_id where d.status = 'published'",
    )
    .fetch_one(pool)
    .await?)
}

/// A published document whose title or address resembles a mistyped one.
#[derive(sqlx::FromRow)]
pub struct SimilarHit {
    pub slug: String,
    pub kind: String,
    pub title: String,
    pub metadata: JsonValue,
    /// Trigram similarity, 0 to 1.
    pub score: f32,
}

/// Published documents closest to `guess` by trigram similarity of title or slug
/// (`pg_trgm`, enabled by migration 0017), best first.
pub async fn similar_to(
    pool: &PgPool,
    guess: &str,
    limit: i64,
) -> Result<Vec<SimilarHit>, AppError> {
    Ok(sqlx::query_as::<_, SimilarHit>(
        "select slug, kind, title, metadata, \
                greatest(similarity(lower(title), $1), similarity(replace(slug, '-', ' '), $1)) as score \
         from documents \
         where status = 'published' \
           and greatest(similarity(lower(title), $1), similarity(replace(slug, '-', ' '), $1)) >= $2 \
         order by score desc, published_at desc \
         limit $3",
    )
    .bind(guess)
    .bind(SIMILAR_MIN_SCORE)
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// Below this, a "did you mean" is noise.
const SIMILAR_MIN_SCORE: f32 = 0.25;
