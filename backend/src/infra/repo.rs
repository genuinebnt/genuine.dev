//! Postgres-backed `ContentRepository` and the adjacent single-use document
//! query helpers (adjacency/series/wiki navigation) that aren't on any port.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::{Backlink, ChangeNote, ContentRepository, DueScheduledPost};
use crate::domain::{
    Document, Kind, Lifecycle, Related, RelatedReason, SeriesPlacement, Slug, Status, merge_related,
};
use crate::error::AppError;
use crate::infra::search_text::reader_text;
use crate::infra::settings_history;

// Columns are unqualified and the series subselects name `documents`, so every
// query using this reads `from documents` without an alias.
macro_rules! select_cols {
    () => { "id, slug, kind, title, summary, body_markdown, body_html, reading_min, status, cover_image, metadata, published_at, scheduled_at, updated_at, \
             series_part, series_label, \
             (select s.slug from series s where s.id = documents.series_id) as series_slug, \
             (select s.name from series s where s.id = documents.series_id) as series_name" }
}

#[derive(sqlx::FromRow)]
struct DocumentRow {
    id: Uuid,
    slug: String,
    kind: String,
    title: String,
    summary: Option<String>,
    body_markdown: String,
    body_html: String,
    reading_min: i32,
    status: String,
    cover_image: Option<String>,
    metadata: JsonValue,
    published_at: Option<OffsetDateTime>,
    scheduled_at: Option<OffsetDateTime>,
    updated_at: OffsetDateTime,
    series_part: Option<i32>,
    series_label: Option<String>,
    series_slug: Option<String>,
    series_name: Option<String>,
}

impl From<DocumentRow> for Document {
    fn from(r: DocumentRow) -> Self {
        // A `kind`/`status` value the domain doesn't recognise means a corrupt row
        // or a schema drift — falling back silently would mislabel the document
        // (e.g. hide it as a draft) with no trace, so log it before defaulting.
        let kind = Kind::parse(&r.kind).unwrap_or_else(|| {
            tracing::warn!(slug = %r.slug, kind = %r.kind, "unknown document kind, defaulting to post");
            Kind::Post
        });
        let status = Status::parse(&r.status).unwrap_or_else(|| {
            tracing::warn!(slug = %r.slug, status = %r.status, "unknown document status, defaulting to draft");
            Status::Draft
        });
        // The table's check constraints keep the dates paired with the status,
        // so this only fires if they were dropped.
        let lifecycle = Lifecycle::from_columns(status, r.published_at, r.scheduled_at)
            .unwrap_or_else(|err| {
                tracing::warn!(slug = %r.slug, "inconsistent lifecycle, treating as draft: {err}");
                Lifecycle::Draft
            });
        Document {
            id: r.id,
            slug: r.slug,
            kind,
            title: r.title,
            summary: r.summary,
            body_markdown: r.body_markdown,
            body_html: r.body_html,
            reading_min: r.reading_min,
            lifecycle,
            cover_image: r.cover_image,
            series: match (r.series_slug, r.series_name, r.series_part) {
                (Some(slug), Some(name), Some(part)) => Some(SeriesPlacement {
                    slug,
                    name,
                    part,
                    label: r.series_label,
                }),
                _ => None,
            },
            metadata: r.metadata,
            updated_at: r.updated_at,
        }
    }
}

/// Puts a document at `placement` (or takes it out of any series), creating the
/// series on first use. The document is inserted *at* its part: parts from
/// there on move down one, and both the series it joins and the one it leaves
/// are renumbered 1..n, so parts never collide or leave gaps.
async fn place_in_series(
    tx: &mut sqlx::PgConnection,
    document_id: Uuid,
    placement: Option<&SeriesPlacement>,
) -> Result<(), AppError> {
    let previous: Option<Uuid> =
        sqlx::query_scalar("select series_id from documents where id = $1")
            .bind(document_id)
            .fetch_one(&mut *tx)
            .await?;
    let current = match placement {
        None => {
            sqlx::query(
                "update documents set series_id = null, series_part = null, series_label = null \
                 where id = $1",
            )
            .bind(document_id)
            .execute(&mut *tx)
            .await?;
            None
        }
        Some(placement) => {
            sqlx::query(
                "insert into series (slug, name) values ($1, $2) on conflict (slug) do nothing",
            )
            .bind(&placement.slug)
            .bind(&placement.name)
            .execute(&mut *tx)
            .await?;
            let series_id: Uuid = sqlx::query_scalar(
                "update documents \
                 set series_id = (select id from series where slug = $2), series_part = $3, \
                     series_label = $4 \
                 where id = $1 returning series_id",
            )
            .bind(document_id)
            .bind(&placement.slug)
            .bind(placement.part.max(1))
            .bind(&placement.label)
            .fetch_one(&mut *tx)
            .await?;
            renumber_series(&mut *tx, series_id, Some(document_id)).await?;
            Some(series_id)
        }
    };
    if let Some(previous) = previous.filter(|p| Some(*p) != current) {
        renumber_series(&mut *tx, previous, None).await?;
    }
    Ok(())
}

/// Renumbers a series' parts 1..n in their current order. `first_on_tie` wins a
/// shared number, which is how a newly placed part pushes the old one down.
async fn renumber_series(
    tx: &mut sqlx::PgConnection,
    series_id: Uuid,
    first_on_tie: Option<Uuid>,
) -> Result<(), AppError> {
    sqlx::query(
        "update documents d set series_part = ranked.part \
         from ( \
           select id, row_number() over ( \
             order by series_part, id is distinct from $2, slug \
           )::int as part \
           from documents where series_id = $1 \
         ) ranked \
         where d.id = ranked.id and d.series_part <> ranked.part",
    )
    .bind(series_id)
    .bind(first_on_tie)
    .execute(&mut *tx)
    .await?;
    Ok(())
}

pub struct PgContentRepository {
    pool: PgPool,
}

impl PgContentRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// The pool, for the seed's ledger of what it has already inserted.
    pub(crate) fn pool(&self) -> &PgPool {
        &self.pool
    }
}

/// The document's row and its series placement, inside the caller's transaction.
async fn write_document(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    doc: &Document,
) -> Result<(), AppError> {
    let (id, was_published) = store_document(tx, doc).await?;
    if !was_published && doc.status().as_str() == "published" {
        announce_published(tx, id, doc).await?;
    }
    Ok(())
}

/// Stores the document and says which row it is and whether it was public before.
async fn store_document(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    doc: &Document,
) -> Result<(Uuid, bool), AppError> {
    let was_published: bool = sqlx::query_scalar(
        "select exists (select 1 from documents where slug = $1 and status = 'published')",
    )
    .bind(&doc.slug)
    .fetch_one(&mut **tx)
    .await?;
    // `returning id`: on a slug conflict the row keeps its own id, which is
    // the one the series placement has to update.
    let id: Uuid = sqlx::query_scalar(
        "insert into documents \
         (id, slug, kind, title, summary, body_markdown, body_html, search_text, \
          reading_min, status, cover_image, metadata, published_at, scheduled_at, updated_at) \
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now()) \
         on conflict (slug) do update set \
           kind = excluded.kind, title = excluded.title, summary = excluded.summary, \
           body_markdown = excluded.body_markdown, body_html = excluded.body_html, \
           search_text = excluded.search_text, \
           reading_min = excluded.reading_min, status = excluded.status, \
           cover_image = excluded.cover_image, metadata = excluded.metadata, \
           published_at = excluded.published_at, scheduled_at = excluded.scheduled_at, \
           origin = 'owner', updated_at = now() \
         returning id",
    )
    .bind(doc.id)
    .bind(&doc.slug)
    .bind(doc.kind.as_str())
    .bind(&doc.title)
    .bind(&doc.summary)
    .bind(&doc.body_markdown)
    .bind(&doc.body_html)
    // Derived here, at the one place a document is written, so it can never drift from the HTML.
    .bind(reader_text(&doc.body_html))
    .bind(doc.reading_min)
    .bind(doc.status().as_str())
    .bind(&doc.cover_image)
    .bind(&doc.metadata)
    .bind(doc.published_at())
    .bind(doc.lifecycle.scheduled_at())
    .fetch_one(&mut **tx)
    .await?;
    place_in_series(tx, id, doc.series.as_ref()).await?;
    Ok((id, was_published))
}

impl ContentRepository for PgContentRepository {
    async fn create(&self, doc: &Document) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "insert into documents \
             (id, slug, kind, title, summary, body_markdown, body_html, search_text, \
              reading_min, status, cover_image, metadata, published_at, scheduled_at) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)",
        )
        .bind(doc.id)
        .bind(&doc.slug)
        .bind(doc.kind.as_str())
        .bind(&doc.title)
        .bind(&doc.summary)
        .bind(&doc.body_markdown)
        .bind(&doc.body_html)
        // Derived here, at the one place a document is written, so it can never drift from the HTML.
        .bind(reader_text(&doc.body_html))
        .bind(doc.reading_min)
        .bind(doc.status().as_str())
        .bind(&doc.cover_image)
        .bind(&doc.metadata)
        .bind(doc.published_at())
        .bind(doc.lifecycle.scheduled_at())
        .execute(&mut *tx)
        .await?;
        place_in_series(&mut tx, doc.id, doc.series.as_ref()).await?;
        if doc.status().as_str() == "published" {
            announce_published(&mut tx, doc.id, doc).await?;
        }
        tx.commit().await?;
        Ok(())
    }

    async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        write_document(&mut tx, doc).await?;
        tx.commit().await?;
        Ok(())
    }

    async fn upsert_noted(&self, doc: &Document, note: &ChangeNote) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        write_document(&mut tx, doc).await?;
        crate::infra::agent::journal::note_in(&mut tx, note).await?;
        tx.commit().await?;
        Ok(())
    }

    async fn put_back(&self, doc: &Document, note: Option<&ChangeNote>) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        store_document(&mut tx, doc).await?;
        if let Some(note) = note {
            crate::infra::agent::journal::note_in(&mut tx, note).await?;
        }
        tx.commit().await?;
        Ok(())
    }

    async fn delete(&self, slug: &Slug) -> Result<(), AppError> {
        sqlx::query("delete from documents where slug = $1")
            .bind(slug.as_str())
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn move_to_trash(
        &self,
        slug: &Slug,
        note: Option<&ChangeNote>,
    ) -> Result<Option<Uuid>, AppError> {
        let mut tx = self.pool.begin().await?;
        let entry = crate::infra::trash::discard_document(&mut tx, slug.as_str()).await?;
        if let Some(note) = note {
            crate::infra::agent::journal::note_in(&mut tx, note).await?;
        }
        tx.commit().await?;
        Ok(entry)
    }

    async fn list_all(&self) -> Result<Vec<Document>, AppError> {
        let rows = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents order by updated_at desc"
        ))
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Document::from).collect())
    }

    async fn get_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
        let row = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents where slug = $1"
        ))
        .bind(slug.as_str())
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(Document::from))
    }

    async fn get_published_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
        let row = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents where slug = $1 and status = 'published'"
        ))
        .bind(slug.as_str())
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(Document::from))
    }

    async fn list_published_posts(&self) -> Result<Vec<Document>, AppError> {
        let rows = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents \
             where status = 'published' and kind = 'post' \
             order by published_at desc nulls last"
        ))
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Document::from).collect())
    }

    async fn list_recent_published_posts(&self, limit: i64) -> Result<Vec<Document>, AppError> {
        let rows = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents \
             where status = 'published' and kind = 'post' \
             order by published_at desc nulls last \
             limit $1"
        ))
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Document::from).collect())
    }

    async fn list_published_by_kind(&self, kind: &str) -> Result<Vec<Document>, AppError> {
        let rows = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents \
             where status = 'published' and kind = $1 \
             order by published_at desc nulls last"
        ))
        .bind(kind)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Document::from).collect())
    }

    async fn search_published(&self, query: &str) -> Result<Vec<Document>, AppError> {
        let rows = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents \
             where status = 'published' \
             and search_tsv @@ plainto_tsquery('english', $1) \
             order by ts_rank(search_tsv, plainto_tsquery('english', $1)) desc \
             limit 20"
        ))
        .bind(query)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Document::from).collect())
    }

    async fn count(&self) -> Result<i64, AppError> {
        let (n,): (i64,) = sqlx::query_as("select count(*) from documents")
            .fetch_one(&self.pool)
            .await?;
        Ok(n)
    }

    async fn list_due_scheduled_posts(&self) -> Result<Vec<DueScheduledPost>, AppError> {
        #[derive(sqlx::FromRow)]
        struct DueDraftRow {
            slug: String,
            scheduled_at: OffsetDateTime,
            kind: String,
            title: String,
            wiki_book: Option<String>,
            metadata: serde_json::Value,
        }
        let rows = sqlx::query_as::<_, DueDraftRow>(
            "select slug, scheduled_at, kind, title, metadata->'wiki'->>'book' as wiki_book, metadata \
             from documents where status = 'scheduled' and scheduled_at <= now()",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|r| DueScheduledPost {
                slug: r.slug,
                scheduled_at: r.scheduled_at,
                kind: r.kind,
                title: r.title,
                wiki_book: r.wiki_book,
                emails_subscribers: crate::domain::emails_subscribers(&r.metadata),
            })
            .collect())
    }
}

// ── Adjacent post helpers — not on the port trait (single-use, no second impl planned) ──

#[derive(sqlx::FromRow)]
pub struct AdjacentPost {
    pub slug: String,
    pub title: String,
}

/// Returns (prev, next) published documents of the same `kind`, adjacent by date
/// to the given slug. `prev` is the most recently published before this one;
/// `next` is the oldest published after it. Both are `None` if there is no
/// neighbour. Scoping by kind keeps post navigation within posts.
pub async fn get_adjacent_docs(
    pool: &PgPool,
    slug: &str,
    kind: &str,
) -> Result<(Option<AdjacentPost>, Option<AdjacentPost>), AppError> {
    let prev = sqlx::query_as::<_, AdjacentPost>(
        "select slug, title from documents \
         where status = 'published' and kind = $2 \
           and published_at < (select published_at from documents where slug = $1 and status = 'published') \
         order by published_at desc limit 1",
    )
    .bind(slug)
    .bind(kind)
    .fetch_optional(pool)
    .await?;

    let next = sqlx::query_as::<_, AdjacentPost>(
        "select slug, title from documents \
         where status = 'published' and kind = $2 \
           and published_at > (select published_at from documents where slug = $1 and status = 'published') \
         order by published_at asc limit 1",
    )
    .bind(slug)
    .bind(kind)
    .fetch_optional(pool)
    .await?;

    Ok((prev, next))
}

/// Published posts nearest to `slug` in embedding space, nearest first, each
/// with the most concrete reason it qualifies. A post is placed by the centroid
/// of its chunks, as on `/discover`.
///
/// Computed per request: the centroids of a corpus this size are a few hundred
/// kilobytes. Cache in `related_posts` if the corpus grows to thousands.
/// Empty when `slug` has no embedding yet.
pub async fn get_vector_neighbours(
    pool: &PgPool,
    slug: &str,
    limit: i64,
) -> Result<Vec<Related>, AppError> {
    let rows: Vec<(String, String, bool, i64)> = sqlx::query_as(
        "with src as ( \
           select d.id, d.series_id, e.model, avg(e.embedding)::vector as centroid \
           from documents d join document_embeddings e on e.document_id = d.id \
           where d.slug = $1 \
           group by d.id, d.series_id, e.model \
           order by count(*) desc limit 1 \
         ), centroids as ( \
           select e.document_id, avg(e.embedding)::vector as centroid \
           from document_embeddings e where e.model = (select model from src) \
           group by e.document_id \
         ) \
         select d.slug, d.title, \
                coalesce(d.series_id = src.series_id, false), \
                (select count(*) from document_links mine \
                   join document_links theirs on theirs.to_slug = mine.to_slug \
                  where mine.from_document_id = src.id and theirs.from_document_id = d.id) \
         from src, centroids c \
         join documents d on d.id = c.document_id \
         where d.status = 'published' and d.kind = 'post' and d.slug <> $1 \
         order by c.centroid <=> src.centroid \
         limit $2",
    )
    .bind(slug)
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(slug, title, same_series, shared_links)| Related {
            slug,
            title,
            reason: RelatedReason::for_neighbour(
                same_series,
                u32::try_from(shared_links).unwrap_or(u32::MAX),
            ),
        })
        .collect())
}

/// Published posts sharing at least one tag with `slug`, most shared tags
/// first, then newest. The fallback for posts that have no embedding yet.
pub async fn get_tag_matches(
    pool: &PgPool,
    slug: &str,
    limit: i64,
) -> Result<Vec<Related>, AppError> {
    let rows: Vec<(String, String, Vec<String>)> = sqlx::query_as(
        "select d.slug, d.title, shared.tags \
         from documents d \
         cross join lateral ( \
           select coalesce(array_agg(dt.tag order by dt.tag), '{}') as tags \
           from jsonb_array_elements_text(coalesce(d.metadata->'tags', '[]'::jsonb)) dt(tag) \
           where dt.tag in ( \
             select jsonb_array_elements_text(coalesce(src.metadata->'tags', '[]'::jsonb)) \
             from documents src where src.slug = $1 \
           ) \
         ) shared \
         where d.status = 'published' and d.kind = 'post' and d.slug <> $1 \
           and cardinality(shared.tags) > 0 \
         order by cardinality(shared.tags) desc, d.published_at desc nulls last \
         limit $2",
    )
    .bind(slug)
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .filter_map(|(slug, title, tags)| {
            Some(Related {
                slug,
                title,
                reason: RelatedReason::SharedTag(tags.into_iter().next()?),
            })
        })
        .collect())
}

/// One search hit: the document, plus the passage that matched.
pub struct SearchHit {
    pub document: Document,
    /// The matching passage with each matched term wrapped in the sentinels
    /// below. `None` when Postgres found no passage worth quoting (a title-only
    /// match), which the caller renders as a summary instead.
    pub snippet: Option<String>,
}

/// Published documents whose body carries a `[[wikilink]]` to `slug` — "what
/// links here". Ordered newest first, matching how every other list on the
/// site reads. A referrer with no public path (an unfiled wiki chapter) is
/// dropped rather than linked to nowhere.
pub async fn get_backlinks(pool: &PgPool, slug: &str) -> Result<Vec<Backlink>, AppError> {
    let rows: Vec<(String, String, String, JsonValue)> = sqlx::query_as(
        "select d.slug, d.title, d.kind, d.metadata from document_links l \
         join documents d on d.id = l.from_document_id \
         where l.to_slug = $1 and d.status = 'published' and d.slug <> $1 \
         order by d.published_at desc nulls last",
    )
    .bind(slug)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .filter_map(|(slug, title, kind, metadata)| {
            let kind = Kind::parse(&kind)?;
            let href = crate::domain::public_path(kind, &slug, &metadata)?;
            Some(Backlink {
                slug,
                title,
                href,
                kind,
            })
        })
        .collect())
}

/// For each of `slugs`, the earliest published post that links to it with `[[slug]]`: a note that
/// grew into a post. A slug no post links to is absent from the map.
pub async fn first_post_linking_to(
    pool: &PgPool,
    slugs: &[String],
) -> Result<std::collections::HashMap<String, (String, String)>, AppError> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "select distinct on (l.to_slug) l.to_slug, d.slug, d.title from document_links l \
         join documents d on d.id = l.from_document_id \
         where l.to_slug = any($1) and d.kind = 'post' and d.status = 'published' \
         order by l.to_slug, d.published_at asc nulls last, d.slug",
    )
    .bind(slugs)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(note, slug, title)| (note, (slug, title)))
        .collect())
}

/// Published documents named by `slugs`, in the order given. A document with no public path
/// (an unfiled wiki chapter) is dropped, like a backlink without one.
pub async fn get_published_by_slugs(
    pool: &PgPool,
    slugs: &[String],
) -> Result<Vec<Backlink>, AppError> {
    if slugs.is_empty() {
        return Ok(Vec::new());
    }
    let rows: Vec<(String, String, String, JsonValue)> = sqlx::query_as(
        "select slug, title, kind, metadata from documents where status = 'published' and slug = any($1)",
    )
    .bind(slugs)
    .fetch_all(pool)
    .await?;

    let mut found: Vec<Backlink> = rows
        .into_iter()
        .filter_map(|(slug, title, kind, metadata)| {
            let kind = Kind::parse(&kind)?;
            let href = crate::domain::public_path(kind, &slug, &metadata)?;
            Some(Backlink {
                slug,
                title,
                href,
                kind,
            })
        })
        .collect();
    found.sort_by_key(|doc| slugs.iter().position(|slug| *slug == doc.slug));
    Ok(found)
}

/// Previous/next published parts in the document's series.
pub async fn get_series_neighbors(
    pool: &PgPool,
    slug: &str,
) -> Result<(Option<AdjacentPost>, Option<AdjacentPost>), AppError> {
    let prev = sqlx::query_as::<_, AdjacentPost>(
        "select d.slug, d.title from documents d \
         join documents cur on cur.slug = $1 \
         where d.status = 'published' and d.series_id = cur.series_id \
           and d.series_part < cur.series_part \
         order by d.series_part desc limit 1",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?;
    let next = sqlx::query_as::<_, AdjacentPost>(
        "select d.slug, d.title from documents d \
         join documents cur on cur.slug = $1 \
         where d.status = 'published' and d.series_id = cur.series_id \
           and d.series_part > cur.series_part \
         order by d.series_part asc limit 1",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?;
    Ok((prev, next))
}

/// Makes `ordered_slugs` the series' parts 1..n in one transaction: listed posts
/// leave whatever series they were in (which is then renumbered), and current
/// parts that aren't listed leave this series.
pub async fn set_series_parts(
    pool: &PgPool,
    series: &Slug,
    ordered_slugs: &[String],
    note: Option<&ChangeNote>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    let placed_before = crate::infra::series::placements_in(&mut tx).await?;
    let series_id: Uuid = sqlx::query_scalar("select id from series where slug = $1")
        .bind(series.as_str())
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::Validation(format!("no series {series}")))?;
    let left_behind: Vec<Uuid> = sqlx::query_scalar(
        "select distinct series_id from documents \
         where slug = any($1) and series_id is not null and series_id <> $2",
    )
    .bind(ordered_slugs)
    .bind(series_id)
    .fetch_all(&mut *tx)
    .await?;
    sqlx::query(
        "update documents set series_id = null, series_part = null, series_label = null \
         where series_id = $1 and slug <> all($2)",
    )
    .bind(series_id)
    .bind(ordered_slugs)
    .execute(&mut *tx)
    .await?;
    let placed = sqlx::query(
        "update documents d set series_id = $1, series_part = t.part::int \
         from unnest($2::text[]) with ordinality as t(slug, part) \
         where d.slug = t.slug and d.kind = 'post'",
    )
    .bind(series_id)
    .bind(ordered_slugs)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if placed != ordered_slugs.len() as u64 {
        return Err(AppError::Validation(
            "every part must be an existing post".to_owned(),
        ));
    }
    for other in left_behind {
        renumber_series(&mut tx, other, None).await?;
    }
    let placed_after = crate::infra::series::placements_in(&mut tx).await?;
    let moved = note.map(|note| {
        let (was, now) = crate::infra::series::changed_between(&placed_before, &placed_after);
        crate::infra::series::noting_moved(note, was, now)
    });
    crate::infra::agent::journal::commit_noted(tx, moved.as_ref()).await
}

/// Labels series parts by slug (`(slug, label)` pairs). A post not in a series is
/// skipped, since a label only names a place in one.
pub async fn label_series_parts(pool: &PgPool, labels: &[(&str, &str)]) -> Result<(), AppError> {
    let (slugs, labels): (Vec<&str>, Vec<&str>) = labels.iter().copied().unzip();
    sqlx::query(
        "update documents d set series_label = t.label \
         from unnest($1::text[], $2::text[]) as t(slug, label) \
         where d.slug = t.slug and d.series_id is not null",
    )
    .bind(&slugs)
    .bind(&labels)
    .execute(pool)
    .await?;
    Ok(())
}

/// One node's target placement for `set_book_order` — mirrors
/// `metadata.wiki`'s shape (`domain::document`'s doc comment).
pub struct BookNode {
    pub slug: String,
    pub parent: Option<String>,
    pub order: i32,
}

/// Atomically (re)assigns `wiki.book`/`wiki.parent`/`wiki.order` for every
/// node in `nodes`, in one statement. Like `set_series_parts`, callers pass
/// the complete target placement for every chapter touched by a move (a
/// reorder, an indent/outdent, or a cross-book move) — chapters omitted keep
/// whatever wiki metadata they already had. `parent` is nullable per-row
/// (unlike series' flat `part` array), so this uses `jsonb_to_recordset`
/// rather than parallel arrays, which represents per-element NULL natively.
pub async fn set_book_order(pool: &PgPool, book: &str, nodes: &[BookNode]) -> Result<(), AppError> {
    let payload = JsonValue::Array(
        nodes
            .iter()
            // `jsonb_to_recordset` matches JSON object keys to the recordset's column
            // names, so this must match the `t(slug, parent, ord)` column list below —
            // `ord` not `order`, since a mismatch silently yields SQL NULL per row
            // (not an error), which then nulls out the entire jsonb_set() chain.
            .map(|n| serde_json::json!({"slug": n.slug, "parent": n.parent, "ord": n.order}))
            .collect(),
    );
    sqlx::query(
        "update documents d \
         set metadata = jsonb_set( \
               jsonb_set( \
                 jsonb_set(d.metadata, '{wiki,book}', to_jsonb($1::text), true), \
                 '{wiki,parent}', coalesce(to_jsonb(t.parent), 'null'::jsonb), true \
               ), \
               '{wiki,order}', to_jsonb(t.ord), true \
             ) \
         from jsonb_to_recordset($2::jsonb) as t(slug text, parent text, ord int) \
         where d.slug = t.slug",
    )
    .bind(book)
    .bind(payload)
    .execute(pool)
    .await?;
    Ok(())
}

impl From<AdjacentPost> for crate::app::ports::AdjacentDoc {
    fn from(p: AdjacentPost) -> Self {
        crate::app::ports::AdjacentDoc {
            slug: p.slug,
            title: p.title,
        }
    }
}

/// `DocumentAdjacencyRepository` over the free functions above — kept as thin
/// delegation rather than folding their SQL directly into these methods, so
/// the queries stay callable (and tested) without going through the trait.
pub struct PgDocumentAdjacencyRepository {
    pool: PgPool,
}

impl PgDocumentAdjacencyRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl crate::app::ports::DocumentAdjacencyRepository for PgDocumentAdjacencyRepository {
    async fn adjacent(
        &self,
        slug: &str,
        kind: &str,
    ) -> Result<
        (
            Option<crate::app::ports::AdjacentDoc>,
            Option<crate::app::ports::AdjacentDoc>,
        ),
        AppError,
    > {
        let (prev, next) = get_adjacent_docs(&self.pool, slug, kind).await?;
        Ok((prev.map(Into::into), next.map(Into::into)))
    }

    async fn related_posts(&self, slug: &str, limit: usize) -> Result<Vec<Related>, AppError> {
        let wanted = i64::try_from(limit).unwrap_or(i64::MAX);
        let neighbours = get_vector_neighbours(&self.pool, slug, wanted).await?;
        // Over-fetch tag matches so dedupe against the neighbours still fills the row.
        let tag_matches = if neighbours.len() < limit {
            get_tag_matches(&self.pool, slug, wanted.saturating_mul(2)).await?
        } else {
            Vec::new()
        };
        Ok(merge_related(neighbours, tag_matches, limit))
    }

    async fn series_neighbors(
        &self,
        slug: &str,
    ) -> Result<
        (
            Option<crate::app::ports::AdjacentDoc>,
            Option<crate::app::ports::AdjacentDoc>,
        ),
        AppError,
    > {
        let (prev, next) = get_series_neighbors(&self.pool, slug).await?;
        Ok((prev.map(Into::into), next.map(Into::into)))
    }

    async fn backlinks(&self, slug: &str) -> Result<Vec<Backlink>, AppError> {
        get_backlinks(&self.pool, slug).await
    }

    async fn published_by_slugs(&self, slugs: &[String]) -> Result<Vec<Backlink>, AppError> {
        get_published_by_slugs(&self.pool, slugs).await
    }
}

/// `ContentOrderingRepository` over `set_series_parts`/`set_book_order` above —
/// thin delegation, same reasoning as `PgDocumentAdjacencyRepository`.
pub struct PgContentOrderingRepository {
    pool: PgPool,
}

impl PgContentOrderingRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl crate::app::ports::ContentOrderingRepository for PgContentOrderingRepository {
    async fn set_series_parts(
        &self,
        series: &Slug,
        ordered_slugs: &[String],
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        set_series_parts(&self.pool, series, ordered_slugs, note).await
    }

    async fn set_book_order(
        &self,
        book: &str,
        nodes: &[crate::app::ports::BookNode],
    ) -> Result<(), AppError> {
        let nodes: Vec<BookNode> = nodes
            .iter()
            .map(|n| BookNode {
                slug: n.slug.clone(),
                parent: n.parent.clone(),
                order: n.order,
            })
            .collect();
        set_book_order(&self.pool, book, &nodes).await
    }
}

// ── Comments ───────────────────────────────────────────────────────────────────

use crate::app::ports::{
    AdminComment, Comment, CommentRefused, CommentRepository, MediaAsset, MediaRepository,
    NewComment, ReactionRepository, ReplyTarget, Revision, RevisionRepository, RevisionSnapshot,
    SiteSettingsRepository,
};
use crate::domain::{RevisionAuthor, RevisionName, RevisionSource};

pub struct PgCommentRepository {
    pool: PgPool,
}

/// What putting a deleted comment back came to.
pub enum CommentRestored {
    Done,
    AlreadyThere,
    /// The post it was under is gone.
    NoPost,
}

impl PgCommentRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Puts a deleted comment back under the post `post_slug` as it was: same id, name, text and time.
    pub async fn restore(
        &self,
        id: Uuid,
        post_slug: &str,
        name: &str,
        body: &str,
        created_at: OffsetDateTime,
    ) -> Result<CommentRestored, AppError> {
        let post: Option<Uuid> = sqlx::query_scalar("select id from documents where slug = $1")
            .bind(post_slug)
            .fetch_optional(&self.pool)
            .await?;
        let Some(post) = post else {
            return Ok(CommentRestored::NoPost);
        };
        let done = sqlx::query(
            "insert into comments (id, document_id, name, body, created_at) \
             values ($1, $2, $3, $4, $5) on conflict (id) do nothing",
        )
        .bind(id)
        .bind(post)
        .bind(name)
        .bind(body)
        .bind(created_at)
        .execute(&self.pool)
        .await?;
        Ok(if done.rows_affected() > 0 {
            CommentRestored::Done
        } else {
            CommentRestored::AlreadyThere
        })
    }
}

#[derive(sqlx::FromRow)]
struct CommentRow {
    id: Uuid,
    name: String,
    body: String,
    created_at: OffsetDateTime,
    parent_id: Option<Uuid>,
    by_owner: bool,
    held: bool,
}

impl From<CommentRow> for Comment {
    fn from(r: CommentRow) -> Self {
        Comment {
            id: r.id,
            name: r.name,
            body: r.body,
            created_at: r.created_at,
            parent_id: r.parent_id,
            by_owner: r.by_owner,
            held: r.held,
        }
    }
}

#[derive(sqlx::FromRow)]
struct AdminCommentRow {
    id: Uuid,
    name: String,
    body: String,
    created_at: OffsetDateTime,
    post_slug: String,
    post_title: String,
    parent_id: Option<Uuid>,
    parent_name: Option<String>,
    by_owner: bool,
    held: bool,
}

impl From<AdminCommentRow> for AdminComment {
    fn from(r: AdminCommentRow) -> Self {
        AdminComment {
            id: r.id,
            name: r.name,
            body: r.body,
            created_at: r.created_at,
            post_slug: r.post_slug,
            post_title: r.post_title,
            parent_id: r.parent_id,
            parent_name: r.parent_name,
            by_owner: r.by_owner,
            held: r.held,
        }
    }
}

/// What a reply alert says about the comment that triggered it.
const EXCERPT_CHARS: usize = 140;

fn excerpt(body: &str) -> String {
    let flat = body.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() <= EXCERPT_CHARS {
        return flat;
    }
    let cut: String = flat.chars().take(EXCERPT_CHARS).collect();
    format!("{}…", cut.trim_end())
}

/// Queues a reply alert for everyone in the thread of `reply` who confirmed one, except the author of
/// `reply` (matched by address, so someone answering their own thread is not told about it). Runs in the
/// caller's transaction, so the alerts exist exactly when the reply is visible.
async fn queue_reply_alerts(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    reply: &Comment,
    replier_email: Option<&str>,
) -> Result<(), AppError> {
    let Some(parent) = reply.parent_id else {
        return Ok(());
    };
    let followers: Vec<(String, Uuid, String, String)> = sqlx::query_as(
        "select distinct on (lower(c.notify_email)) c.notify_email, c.notify_token, d.title, d.slug \
         from comments c join documents d on d.id = c.document_id \
         where (c.id = $1 or c.parent_id = $1) and c.id <> $2 \
           and c.held = false and c.notify_confirmed_at is not null \
           and c.notify_email is not null and c.notify_token is not null \
           and lower(c.notify_email) <> lower($3) \
         order by lower(c.notify_email), c.created_at",
    )
    .bind(parent)
    .bind(reply.id)
    .bind(replier_email.unwrap_or(""))
    .fetch_all(&mut **tx)
    .await?;
    for (to, token, post_title, post_slug) in followers {
        crate::infra::outbox::enqueue(
            tx,
            reply.id,
            crate::infra::outbox::COMMENT_REPLY,
            serde_json::json!({
                "to": to,
                "token": token.to_string(),
                "post_title": post_title,
                "post_path": crate::domain::post_path(&post_slug),
                "from": reply.name,
                "excerpt": excerpt(&reply.body),
            }),
        )
        .await?;
    }
    Ok(())
}

impl CommentRepository for PgCommentRepository {
    async fn list(&self, document_id: Uuid) -> Result<Vec<Comment>, AppError> {
        let rows = sqlx::query_as::<_, CommentRow>(
            "select id, name, body, created_at, parent_id, by_owner, held from comments \
             where document_id = $1 and held = false order by created_at asc",
        )
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Comment::from).collect())
    }

    async fn insert(
        &self,
        document_id: Uuid,
        new: &NewComment<'_>,
    ) -> Result<Result<Comment, CommentRefused>, AppError> {
        let mut tx = self.pool.begin().await?;
        // Threads are one level deep: an answer to a reply is stored under the reply's parent. Only a
        // comment readers can see can be answered, so a held one cannot be probed by id.
        let parent_id = match new.parent_id {
            None => None,
            Some(asked) => {
                let root: Option<Uuid> = sqlx::query_scalar(
                    "select coalesce(parent_id, id) from comments \
                     where id = $1 and document_id = $2 and (held = false or $3)",
                )
                .bind(asked)
                .bind(document_id)
                .bind(new.by_owner)
                .fetch_optional(&mut *tx)
                .await?;
                match root {
                    Some(root) => Some(root),
                    None => return Ok(Err(CommentRefused::NoSuchParent)),
                }
            }
        };
        let id = Uuid::now_v7();
        let now = OffsetDateTime::now_utc();
        let notify_token = new.notify_email.map(|_| Uuid::now_v7());
        sqlx::query(
            "insert into comments (id, document_id, name, body, created_at, parent_id, held, by_owner, notify_email, notify_token) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        )
        .bind(id)
        .bind(document_id)
        .bind(new.name)
        .bind(new.body)
        .bind(now)
        .bind(parent_id)
        .bind(new.held)
        .bind(new.by_owner)
        .bind(new.notify_email)
        .bind(notify_token)
        .execute(&mut *tx)
        .await?;
        let comment = Comment {
            id,
            name: new.name.to_owned(),
            body: new.body.to_owned(),
            created_at: now,
            parent_id,
            by_owner: new.by_owner,
            held: new.held,
        };
        crate::infra::events::append(
            &mut *tx,
            crate::infra::agent::workflows::COMMENT_CREATED,
            Some(id),
            serde_json::json!({ "document_id": document_id, "name": new.name, "body": new.body }),
        )
        .await?;
        if let (Some(email), Some(token)) = (new.notify_email, notify_token) {
            let title: String = sqlx::query_scalar("select title from documents where id = $1")
                .bind(document_id)
                .fetch_one(&mut *tx)
                .await?;
            crate::infra::outbox::enqueue(
                &mut tx,
                id,
                crate::infra::outbox::COMMENT_ALERT_CONFIRM,
                serde_json::json!({ "to": email, "token": token.to_string(), "post_title": title }),
            )
            .await?;
        }
        if !new.held {
            queue_reply_alerts(&mut tx, &comment, new.notify_email).await?;
        }
        tx.commit().await?;
        Ok(Ok(comment))
    }

    async fn list_all_with_post(&self) -> Result<Vec<AdminComment>, AppError> {
        let rows = sqlx::query_as::<_, AdminCommentRow>(
            "select c.id, c.name, c.body, c.created_at, \
                    d.slug as post_slug, d.title as post_title, \
                    c.parent_id, p.name as parent_name, c.by_owner, c.held \
             from comments c join documents d on d.id = c.document_id \
             left join comments p on p.id = c.parent_id \
             order by c.held desc, c.created_at desc",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(AdminComment::from).collect())
    }

    async fn approve(&self, id: Uuid) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        // `held = true` in the condition makes a second approval a no-op, so no alert goes out twice.
        let row = sqlx::query_as::<_, CommentRow>(
            "update comments set held = false where id = $1 and held = true \
             returning id, name, body, created_at, parent_id, by_owner, held",
        )
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;
        let Some(row) = row else {
            let exists: bool =
                sqlx::query_scalar("select exists (select 1 from comments where id = $1)")
                    .bind(id)
                    .fetch_one(&mut *tx)
                    .await?;
            return Ok(exists);
        };
        let comment = Comment::from(row);
        let own_email: Option<String> =
            sqlx::query_scalar("select notify_email from comments where id = $1")
                .bind(id)
                .fetch_one(&mut *tx)
                .await?;
        queue_reply_alerts(&mut tx, &comment, own_email.as_deref()).await?;
        tx.commit().await?;
        Ok(true)
    }

    async fn reply_target(&self, id: Uuid) -> Result<Option<ReplyTarget>, AppError> {
        let row: Option<(Uuid, String, String, String)> = sqlx::query_as(
            "select c.document_id, d.slug, d.title, c.name \
             from comments c join documents d on d.id = c.document_id where c.id = $1",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(
            row.map(|(document_id, post_slug, post_title, name)| ReplyTarget {
                document_id,
                post_slug,
                post_title,
                name,
            }),
        )
    }

    async fn held_count(&self) -> Result<i64, AppError> {
        Ok(
            sqlx::query_scalar("select count(*) from comments where held")
                .fetch_one(&self.pool)
                .await?,
        )
    }

    async fn confirm_reply_alert(&self, token: Uuid) -> Result<bool, AppError> {
        let done = sqlx::query(
            "update comments set notify_confirmed_at = coalesce(notify_confirmed_at, now()) \
             where notify_token = $1 and notify_email is not null",
        )
        .bind(token)
        .execute(&self.pool)
        .await?;
        Ok(done.rows_affected() > 0)
    }

    async fn stop_reply_alert(&self, token: Uuid) -> Result<bool, AppError> {
        // The address is erased with the consent: a stopped alert keeps no email behind.
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query(
            "update comments set notify_email = null, notify_confirmed_at = null where notify_token = $1",
        )
        .bind(token)
        .execute(&mut *tx)
        .await?;
        let in_trash = crate::infra::trash::forget_reply_alert(&mut tx, token).await?;
        crate::infra::outbox::forget(
            &mut tx,
            crate::infra::outbox::Recipient::Token(&token.to_string()),
            crate::infra::outbox::REPLY_ALERT_EVENTS,
        )
        .await?;
        tx.commit().await?;
        Ok(done.rows_affected() > 0 || in_trash)
    }
}

// ── Document revisions ────────────────────────────────────────────────────────

pub struct PgRevisionRepository {
    pool: PgPool,
}

impl PgRevisionRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Pins `before_run`, the document as it stood when `run` first touched it, so pruning at `REVISION_RETENTION` cannot
    /// drop the state a long session of assistant edits started from. Does nothing once the run has a revision here.
    async fn pin_where_run_started(
        &self,
        document_id: Uuid,
        run: Uuid,
        before_run: Uuid,
    ) -> Result<(), AppError> {
        sqlx::query(
            "update document_revisions set pinned = true where id = $3 and not exists \
             (select 1 from document_revisions where document_id = $1 and run_id = $2)",
        )
        .bind(document_id)
        .bind(run)
        .bind(before_run)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

#[derive(sqlx::FromRow)]
struct RevisionRow {
    id: Uuid,
    title: String,
    summary: Option<String>,
    body_markdown: String,
    cover_image: Option<String>,
    status: String,
    metadata: JsonValue,
    created_at: OffsetDateTime,
    name: Option<String>,
    author: String,
    source: String,
    run_id: Option<Uuid>,
}

impl From<RevisionRow> for Revision {
    fn from(r: RevisionRow) -> Self {
        Revision {
            id: r.id,
            title: r.title,
            summary: r.summary,
            body_markdown: r.body_markdown,
            cover_image: r.cover_image,
            status: r.status,
            metadata: r.metadata,
            created_at: r.created_at,
            name: r.name,
            author: RevisionAuthor::from_request(Some(&r.author)),
            source: RevisionSource::from_stored(&r.source),
            run_id: r.run_id,
        }
    }
}

/// Keep at most this many revisions per document; older ones are pruned.
pub(crate) const REVISION_RETENTION: i64 = 50;

macro_rules! revision_cols {
    () => {
        "id, title, summary, body_markdown, cover_image, status, metadata, created_at, name, author, source, run_id"
    };
}

impl RevisionRepository for PgRevisionRepository {
    async fn insert(
        &self,
        slug: &str,
        snap: &RevisionSnapshot<'_>,
    ) -> Result<Option<Uuid>, AppError> {
        let document_id: Option<(Uuid,)> =
            sqlx::query_as("select id from documents where slug = $1")
                .bind(slug)
                .fetch_optional(&self.pool)
                .await?;
        let Some((document_id,)) = document_id else {
            return Ok(None);
        };

        let latest: Option<(Uuid, String, String, JsonValue)> = sqlx::query_as(
            "select id, body_markdown, title, metadata from document_revisions \
             where document_id = $1 order by created_at desc limit 1",
        )
        .bind(document_id)
        .fetch_optional(&self.pool)
        .await?;
        if let Some((_, body, title, metadata)) = &latest
            && body == snap.body_markdown
            && title == snap.title
            && metadata == snap.metadata
        {
            return Ok(None);
        }
        if let (Some(run), Some((latest_id, ..))) = (snap.run_id, &latest) {
            self.pin_where_run_started(document_id, run, *latest_id)
                .await?;
        }

        let id = Uuid::now_v7();
        sqlx::query(
            "insert into document_revisions \
             (id, document_id, title, summary, body_markdown, cover_image, status, metadata, author, source, run_id) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
        )
        .bind(id)
        .bind(document_id)
        .bind(snap.title)
        .bind(snap.summary)
        .bind(snap.body_markdown)
        .bind(snap.cover_image)
        .bind(snap.status)
        .bind(snap.metadata)
        .bind(snap.author.as_str())
        .bind(snap.source.as_str())
        .bind(snap.run_id)
        .execute(&self.pool)
        .await?;

        sqlx::query(
            "delete from document_revisions where document_id = $1 and not pinned and id not in \
             (select id from document_revisions where document_id = $1 \
              order by created_at desc limit $2)",
        )
        .bind(document_id)
        .bind(REVISION_RETENTION)
        .execute(&self.pool)
        .await?;
        Ok(Some(id))
    }

    async fn latest(&self, slug: &str) -> Result<Option<Uuid>, AppError> {
        Ok(sqlx::query_scalar(
            "select id from document_revisions \
             where document_id = (select id from documents where slug = $1) \
             order by created_at desc limit 1",
        )
        .bind(slug)
        .fetch_optional(&self.pool)
        .await?)
    }

    async fn list(&self, slug: &str) -> Result<Vec<Revision>, AppError> {
        let rows = sqlx::query_as::<_, RevisionRow>(concat!(
            "select ",
            revision_cols!(),
            " from document_revisions \
             where document_id = (select id from documents where slug = $1) \
             order by created_at desc"
        ))
        .bind(slug)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Revision::from).collect())
    }

    async fn get(&self, slug: &str, revision_id: Uuid) -> Result<Option<Revision>, AppError> {
        let row = sqlx::query_as::<_, RevisionRow>(concat!(
            "select ",
            revision_cols!(),
            " from document_revisions \
             where id = $1 and document_id = (select id from documents where slug = $2)"
        ))
        .bind(revision_id)
        .bind(slug)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(Revision::from))
    }

    async fn set_name(
        &self,
        slug: &str,
        revision_id: Uuid,
        name: Option<&RevisionName>,
    ) -> Result<bool, AppError> {
        // A name pins the revision so pruning keeps it; clearing the name lets it go back to the normal rules,
        // unless a change note still points at it.
        let updated = sqlx::query(
            "update document_revisions set name = $3, \
                 pinned = ($3 is not null) or exists (select 1 from document_changes c \
                     where c.revision_id = document_revisions.id or c.base_revision_id = document_revisions.id) \
             where id = $1 and document_id = (select id from documents where slug = $2)",
        )
        .bind(revision_id)
        .bind(slug)
        .bind(name.map(RevisionName::as_str))
        .execute(&self.pool)
        .await?;
        Ok(updated.rows_affected() > 0)
    }
}

// ── Site settings ──────────────────────────────────────────────────────────────

pub struct PgSiteSettingsRepository {
    pool: PgPool,
}

impl PgSiteSettingsRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl SiteSettingsRepository for PgSiteSettingsRepository {
    async fn get(&self, key: &str) -> Result<Option<JsonValue>, AppError> {
        let value =
            sqlx::query_scalar::<_, JsonValue>("select value from site_settings where key = $1")
                .bind(key)
                .fetch_optional(&self.pool)
                .await?;
        Ok(value)
    }

    async fn put_noted(
        &self,
        key: &str,
        value: &JsonValue,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        // Locked so two saves of one key cannot both record the same "before".
        let before = sqlx::query_scalar::<_, JsonValue>(
            "select value from site_settings where key = $1 for update",
        )
        .bind(key)
        .fetch_optional(&mut *tx)
        .await?;
        sqlx::query(
            "insert into site_settings (key, value) values ($1, $2) \
             on conflict (key) do update set value = excluded.value, updated_at = now()",
        )
        .bind(key)
        .bind(value)
        .execute(&mut *tx)
        .await?;
        if settings_history::is_tracked(key) && before.as_ref() != Some(value) {
            settings_history::record(&mut tx, key, before.as_ref(), value).await?;
        }
        crate::infra::agent::journal::commit_noted(tx, note).await
    }

    async fn delete(&self, key: &str) -> Result<(), AppError> {
        sqlx::query("delete from site_settings where key = $1")
            .bind(key)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

// ── Media library ──────────────────────────────────────────────────────────────

pub struct PgMediaRepository {
    pool: PgPool,
}

impl PgMediaRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl MediaRepository for PgMediaRepository {
    async fn mark_generated(&self, url: &str, prompt: &str) -> Result<(), AppError> {
        sqlx::query("update media set generated_prompt = $2 where url = $1")
            .bind(url)
            .bind(prompt)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn insert(
        &self,
        url: &str,
        original_name: &str,
        mime: &str,
        byte_size: i64,
    ) -> Result<(), AppError> {
        sqlx::query(
            "insert into media (id, url, original_name, mime, byte_size) \
             values ($1, $2, $3, $4, $5)",
        )
        .bind(Uuid::now_v7())
        .bind(url)
        .bind(original_name)
        .bind(mime)
        .bind(byte_size)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn list(&self) -> Result<Vec<MediaAsset>, AppError> {
        let rows = sqlx::query_as::<_, MediaAsset>(
            // Every address each text mentions, once, instead of looking for every upload in every text.
            "with mentions as (
                 select true as now, 'page' as by, id::text as holder,
                        concat_ws(' ', cover_image, body_markdown, metadata::text) as words from documents
                 union all select true, 'copy', document_id::text, concat_ws(' ', cover_image, body_markdown, metadata::text)
                     from document_working_copies where closed_at is null
                 union all select true, 'cutting', id::text, body_markdown from document_cuttings
                 union all select true, 'settings', key, value::text from site_settings
                 union all select false, 'version', document_id::text, concat_ws(' ', cover_image, body_markdown) from document_revisions
                 union all select false, 'trash', id::text, snapshot::text from trash where kind = 'document'
             ),
             shown as (
                 select found[1] as url, count(distinct (by, holder)) filter (where now) as places
                 from mentions, regexp_matches(words, '/uploads/[A-Za-z0-9_-]+\\.[a-z]+', 'g') as found
                 where position('/uploads/' in words) > 0
                 group by 1
             )
             select m.url, m.original_name, m.mime, m.byte_size, m.created_at, m.generated_prompt is not null as generated,
                    shown.url is null as unused, coalesce(shown.places, 0) as places
             from media m left join shown using (url) order by m.created_at desc",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn restore(
        &self,
        url: &str,
        original_name: &str,
        mime: &str,
        byte_size: i64,
        created_at: OffsetDateTime,
    ) -> Result<bool, AppError> {
        let result = sqlx::query(
            "insert into media (id, url, original_name, mime, byte_size, created_at) \
             values ($1, $2, $3, $4, $5, $6) on conflict (url) do nothing",
        )
        .bind(Uuid::now_v7())
        .bind(url)
        .bind(original_name)
        .bind(mime)
        .bind(byte_size)
        .bind(created_at)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected() > 0)
    }
}

// ── Reactions ───────────────────────────────────────────────────────────────────

pub struct PgReactionRepository {
    pool: PgPool,
}

impl PgReactionRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl ReactionRepository for PgReactionRepository {
    async fn toggle(
        &self,
        slug: &str,
        kind: &str,
        reactor: &str,
    ) -> Result<Option<bool>, AppError> {
        let doc_id: Option<Uuid> =
            sqlx::query_scalar("select id from documents where slug = $1 and status = 'published'")
                .bind(slug)
                .fetch_optional(&self.pool)
                .await?;
        let Some(doc_id) = doc_id else {
            return Ok(None);
        };

        // The likes are their own toggle; the other kinds are one pick per reader, so choosing
        // one lets go of the one before.
        if kind != "like" {
            sqlx::query(
                "delete from reactions \
                 where document_id = $1 and reactor = $2 and kind not in ('like', $3)",
            )
            .bind(doc_id)
            .bind(reactor)
            .bind(kind)
            .execute(&self.pool)
            .await?;
        }

        let deleted = sqlx::query(
            "delete from reactions where document_id = $1 and kind = $2 and reactor = $3",
        )
        .bind(doc_id)
        .bind(kind)
        .bind(reactor)
        .execute(&self.pool)
        .await?;
        if deleted.rows_affected() > 0 {
            return Ok(Some(false));
        }

        sqlx::query("insert into reactions (document_id, kind, reactor) values ($1, $2, $3)")
            .bind(doc_id)
            .bind(kind)
            .bind(reactor)
            .execute(&self.pool)
            .await?;
        Ok(Some(true))
    }

    async fn summary(
        &self,
        slug: &str,
        reactor: &str,
    ) -> Result<(Vec<(String, i64)>, Vec<String>), AppError> {
        let counts = sqlx::query_as::<_, (String, i64)>(
            "select r.kind, count(*)::int8 from reactions r \
             join documents d on d.id = r.document_id \
             where d.slug = $1 group by r.kind",
        )
        .bind(slug)
        .fetch_all(&self.pool)
        .await?;
        let mine = sqlx::query_scalar::<_, String>(
            "select r.kind from reactions r join documents d on d.id = r.document_id \
             where d.slug = $1 and r.reactor = $2",
        )
        .bind(slug)
        .bind(reactor)
        .fetch_all(&self.pool)
        .await?;
        Ok((counts, mine))
    }
}

/// Records, in the same commit as the change, that a document became public, so what reacts to it (the routines the owner
/// saved) hears of it once however it was published.
pub(crate) async fn announce_published(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: Uuid,
    doc: &Document,
) -> Result<(), AppError> {
    crate::infra::events::append(
        &mut **tx,
        crate::infra::agent::workflows::POST_PUBLISHED,
        Some(id),
        serde_json::json!({ "slug": doc.slug, "title": doc.title, "kind": doc.kind.as_str() }),
    )
    .await
}
