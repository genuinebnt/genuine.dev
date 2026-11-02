//! Loads the rows `domain::graph` turns into the corpus graph (ADR-032).
//!
//! Two queries, no joins between them: the documents that can be nodes, and
//! the `[[wikilink]]` pairs that can be edges. Which pairs actually *become*
//! edges — and what the other three edge kinds are — is the domain's call,
//! not this module's.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::domain::{CorpusGraph, GraphNodeSource, Kind, SeriesPlacement, build_graph};
use crate::error::AppError;

/// Kinds that appear in the graph. Pages (`/uses`, `/now`) are
/// excluded on purpose: they're site furniture with no topic and no place in
/// a map of what's been written about.
const GRAPH_KINDS: [&str; 3] = ["post", "wiki", "til"];

#[derive(sqlx::FromRow)]
struct GraphRow {
    slug: String,
    kind: String,
    title: String,
    summary: Option<String>,
    metadata: JsonValue,
    published_at: Option<OffsetDateTime>,
    reading_min: i32,
    series_slug: Option<String>,
    series_name: Option<String>,
    series_part: Option<i32>,
    series_label: Option<String>,
}

pub async fn load_graph(pool: &PgPool) -> Result<CorpusGraph, AppError> {
    let rows: Vec<GraphRow> = sqlx::query_as(
        "select d.slug, d.kind, d.title, d.summary, d.metadata, d.published_at, d.reading_min, \
           s.slug as series_slug, s.name as series_name, d.series_part, d.series_label \
         from documents d left join series s on s.id = d.series_id \
         where d.status = 'published' and d.kind = any($1)",
    )
    .bind(GRAPH_KINDS)
    .fetch_all(pool)
    .await?;

    let sources = rows
        .into_iter()
        .filter_map(|row| {
            Some(GraphNodeSource {
                kind: Kind::parse(&row.kind)?,
                slug: row.slug,
                title: row.title,
                summary: row.summary,
                metadata: row.metadata,
                series: match (row.series_slug, row.series_name, row.series_part) {
                    (Some(slug), Some(name), Some(part)) => Some(SeriesPlacement {
                        slug,
                        name,
                        part,
                        label: row.series_label,
                    }),
                    _ => None,
                },
                published_at: row.published_at.and_then(|at| at.format(&Rfc3339).ok()),
                reading_min: row.reading_min,
            })
        })
        .collect();

    // Only links whose source is itself published: an unpublished draft's
    // links must not leak the existence of what it points at.
    let link_rows: Vec<(String, String)> = sqlx::query_as(
        "select f.slug, l.to_slug from document_links l \
         join documents f on f.id = l.from_document_id \
         where f.status = 'published'",
    )
    .fetch_all(pool)
    .await?;

    Ok(build_graph(sources, &link_rows))
}
