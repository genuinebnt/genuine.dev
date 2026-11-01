//! Postgres-backed `ContentRepository` and the adjacent single-use document
//! query helpers (adjacency/series/wiki navigation) that aren't on any port.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::{Backlink, ContentRepository, DueScheduledPost};
use crate::domain::{Document, Kind, SeriesPlacement, Slug, Status};
use crate::error::AppError;
use crate::infra::search_text::reader_text;

// Columns are unqualified and the series subselects name `documents`, so every
// query using this reads `from documents` without an alias.
macro_rules! select_cols {
    () => { "id, slug, kind, title, summary, body_markdown, body_html, reading_min, status, cover_image, metadata, published_at, \
             series_part, \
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
    series_part: Option<i32>,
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
        Document {
            id: r.id,
            slug: r.slug,
            kind,
            title: r.title,
            summary: r.summary,
            body_markdown: r.body_markdown,
            body_html: r.body_html,
            reading_min: r.reading_min,
            status,
            cover_image: r.cover_image,
            series: match (r.series_slug, r.series_name, r.series_part) {
                (Some(slug), Some(name), Some(part)) => Some(SeriesPlacement { slug, name, part }),
                _ => None,
            },
            metadata: r.metadata,
            published_at: r.published_at,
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
            sqlx::query("update documents set series_id = null, series_part = null where id = $1")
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
                 set series_id = (select id from series where slug = $2), series_part = $3 \
                 where id = $1 returning series_id",
            )
            .bind(document_id)
            .bind(&placement.slug)
            .bind(placement.part.max(1))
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
}

impl ContentRepository for PgContentRepository {
    async fn create(&self, doc: &Document) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "insert into documents \
             (id, slug, kind, title, summary, body_markdown, body_html, search_text, \
              reading_min, status, cover_image, metadata, published_at) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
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
        .bind(doc.status.as_str())
        .bind(&doc.cover_image)
        .bind(&doc.metadata)
        .bind(doc.published_at)
        .execute(&mut *tx)
        .await?;
        place_in_series(&mut tx, doc.id, doc.series.as_ref()).await?;
        tx.commit().await?;
        Ok(())
    }

    async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        // `returning id`: on a slug conflict the row keeps its own id, which is
        // the one the series placement has to update.
        let id: Uuid = sqlx::query_scalar(
            "insert into documents \
             (id, slug, kind, title, summary, body_markdown, body_html, search_text, \
              reading_min, status, cover_image, metadata, published_at, updated_at) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now()) \
             on conflict (slug) do update set \
               kind = excluded.kind, title = excluded.title, summary = excluded.summary, \
               body_markdown = excluded.body_markdown, body_html = excluded.body_html, \
               search_text = excluded.search_text, \
               reading_min = excluded.reading_min, status = excluded.status, \
               cover_image = excluded.cover_image, metadata = excluded.metadata, \
               published_at = case
                 when excluded.status = 'published' then coalesce(documents.published_at, excluded.published_at, now())
                 else null
               end, \
               updated_at = now() \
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
        .bind(doc.status.as_str())
        .bind(&doc.cover_image)
        .bind(&doc.metadata)
        .bind(doc.published_at)
        .fetch_one(&mut *tx)
        .await?;
        place_in_series(&mut tx, id, doc.series.as_ref()).await?;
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
            kind: String,
            title: String,
            wiki_book: Option<String>,
        }
        let rows = sqlx::query_as::<_, DueDraftRow>(
            "select slug, kind, title, metadata->'wiki'->>'book' as wiki_book from documents \
             where status = 'draft' \
               and metadata ? 'scheduled_for' \
               and (metadata->>'scheduled_for')::timestamptz <= now()",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|r| DueScheduledPost {
                slug: r.slug,
                kind: r.kind,
                title: r.title,
                wiki_book: r.wiki_book,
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
/// neighbour. Scoping by kind keeps post navigation within posts and project
/// navigation within projects.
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

/// Up to four published posts sharing at least one tag with the given slug.
pub async fn get_related_posts(
    pool: &PgPool,
    slug: &str,
    limit: i64,
) -> Result<Vec<AdjacentPost>, AppError> {
    let rows = sqlx::query_as::<_, AdjacentPost>(
        "select d.slug, d.title from documents d \
         where d.status = 'published' and d.kind = 'post' and d.slug != $1 \
           and exists ( \
             select 1 from jsonb_array_elements_text(d.metadata->'tags') dt(tag) \
             where dt.tag in ( \
               select jsonb_array_elements_text(coalesce(src.metadata->'tags', '[]'::jsonb)) \
               from documents src where src.slug = $1 \
             ) \
           ) \
         order by d.published_at desc nulls last \
         limit $2",
    )
    .bind(slug)
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows)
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
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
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
        "update documents set series_id = null, series_part = null \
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
    tx.commit().await?;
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

#[derive(sqlx::FromRow)]
pub struct WikiChapterRow {
    pub slug: String,
    pub title: String,
    pub parent: Option<String>,
    pub order: i32,
}

/// Every published chapter in `book`, flat — the caller (`domain::wiki`)
/// nests them into a tree and derives reading order. No recursive SQL: this
/// dataset is small enough that walking it in Rust is simpler than a
/// recursive CTE, and the codebase has none of those today.
pub async fn list_book_flat(pool: &PgPool, book: &str) -> Result<Vec<WikiChapterRow>, AppError> {
    let rows = sqlx::query_as::<_, WikiChapterRow>(
        "select slug, title, metadata->'wiki'->>'parent' as parent, \
                coalesce((metadata->'wiki'->>'order')::int, 0) as \"order\" \
         from documents \
         where status = 'published' and kind = 'wiki' and metadata->'wiki'->>'book' = $1",
    )
    .bind(book)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

impl From<WikiChapterRow> for crate::domain::WikiRow {
    fn from(row: WikiChapterRow) -> Self {
        crate::domain::WikiRow {
            slug: row.slug,
            title: row.title,
            parent: row.parent,
            order: row.order,
        }
    }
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

    async fn related_posts(
        &self,
        slug: &str,
        limit: i64,
    ) -> Result<Vec<crate::app::ports::AdjacentDoc>, AppError> {
        let rows = get_related_posts(&self.pool, slug, limit).await?;
        Ok(rows.into_iter().map(Into::into).collect())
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

    async fn wiki_book_pages(&self, book: &str) -> Result<Vec<crate::domain::WikiRow>, AppError> {
        let rows = list_book_flat(&self.pool, book).await?;
        Ok(rows.into_iter().map(Into::into).collect())
    }

    async fn backlinks(&self, slug: &str) -> Result<Vec<Backlink>, AppError> {
        get_backlinks(&self.pool, slug).await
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
    ) -> Result<(), AppError> {
        set_series_parts(&self.pool, series, ordered_slugs).await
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
    AdminComment, AnalyticsRepository, Comment, CommentRepository, ContentStat, LogRow, MediaAsset,
    MediaRepository, ReactionRepository, RequestMetrics, Revision, RevisionRepository,
    RevisionSnapshot, SiteSettingsRepository, StatusBucket,
};

pub struct PgCommentRepository {
    pool: PgPool,
}

impl PgCommentRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[derive(sqlx::FromRow)]
struct CommentRow {
    id: Uuid,
    name: String,
    body: String,
    created_at: OffsetDateTime,
}

impl From<CommentRow> for Comment {
    fn from(r: CommentRow) -> Self {
        Comment {
            id: r.id,
            name: r.name,
            body: r.body,
            created_at: r.created_at,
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
        }
    }
}

impl CommentRepository for PgCommentRepository {
    async fn list(&self, document_id: Uuid) -> Result<Vec<Comment>, AppError> {
        let rows = sqlx::query_as::<_, CommentRow>(
            "select id, name, body, created_at from comments \
             where document_id = $1 order by created_at asc",
        )
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(Comment::from).collect())
    }

    async fn insert(&self, document_id: Uuid, name: &str, body: &str) -> Result<Comment, AppError> {
        let id = Uuid::now_v7();
        let now = OffsetDateTime::now_utc();
        sqlx::query(
            "insert into comments (id, document_id, name, body, created_at) \
             values ($1, $2, $3, $4, $5)",
        )
        .bind(id)
        .bind(document_id)
        .bind(name)
        .bind(body)
        .bind(now)
        .execute(&self.pool)
        .await?;
        Ok(Comment {
            id,
            name: name.to_owned(),
            body: body.to_owned(),
            created_at: now,
        })
    }

    async fn list_all_with_post(&self) -> Result<Vec<AdminComment>, AppError> {
        let rows = sqlx::query_as::<_, AdminCommentRow>(
            "select c.id, c.name, c.body, c.created_at, \
                    d.slug as post_slug, d.title as post_title \
             from comments c join documents d on d.id = c.document_id \
             order by c.created_at desc",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(AdminComment::from).collect())
    }

    async fn delete(&self, id: Uuid) -> Result<(), AppError> {
        sqlx::query("delete from comments where id = $1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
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
        }
    }
}

/// Keep at most this many revisions per document; older ones are pruned.
const REVISION_RETENTION: i64 = 50;

macro_rules! revision_cols {
    () => {
        "id, title, summary, body_markdown, cover_image, status, metadata, created_at"
    };
}

impl RevisionRepository for PgRevisionRepository {
    async fn insert(&self, slug: &str, snap: &RevisionSnapshot<'_>) -> Result<(), AppError> {
        let document_id: Option<(Uuid,)> =
            sqlx::query_as("select id from documents where slug = $1")
                .bind(slug)
                .fetch_optional(&self.pool)
                .await?;
        let Some((document_id,)) = document_id else {
            return Ok(());
        };

        let latest: Option<(String, String, JsonValue)> = sqlx::query_as(
            "select body_markdown, title, metadata from document_revisions \
             where document_id = $1 order by created_at desc limit 1",
        )
        .bind(document_id)
        .fetch_optional(&self.pool)
        .await?;
        if let Some((body, title, metadata)) = &latest
            && body == snap.body_markdown
            && title == snap.title
            && metadata == snap.metadata
        {
            return Ok(());
        }

        sqlx::query(
            "insert into document_revisions \
             (id, document_id, title, summary, body_markdown, cover_image, status, metadata) \
             values ($1, $2, $3, $4, $5, $6, $7, $8)",
        )
        .bind(Uuid::now_v7())
        .bind(document_id)
        .bind(snap.title)
        .bind(snap.summary)
        .bind(snap.body_markdown)
        .bind(snap.cover_image)
        .bind(snap.status)
        .bind(snap.metadata)
        .execute(&self.pool)
        .await?;

        sqlx::query(
            "delete from document_revisions where document_id = $1 and id not in \
             (select id from document_revisions where document_id = $1 \
              order by created_at desc limit $2)",
        )
        .bind(document_id)
        .bind(REVISION_RETENTION)
        .execute(&self.pool)
        .await?;
        Ok(())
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
}

// ── Analytics (admin dashboard read side) ──────────────────────────────────────

pub struct PgAnalyticsRepository {
    pool: PgPool,
}

impl PgAnalyticsRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Page-view counts grouped by a single text column, most first. Used for top
    /// paths / sources / devices / countries / referrers.
    async fn page_view_breakdown(
        &self,
        column: &str,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<(String, i64)>, AppError> {
        // `column` is a fixed internal identifier (never user input), safe to interpolate.
        let sql = match column {
            "path" => {
                "select path as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and path is not null group by 1 order by views desc limit $3"
            }
            "referrer_class" => {
                "select referrer_class as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and referrer_class is not null group by 1 order by views desc limit $3"
            }
            "device" => {
                "select device as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and device is not null group by 1 order by views desc limit $3"
            }
            "country" => {
                "select country as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and country is not null group by 1 order by views desc limit $3"
            }
            "referrer_host" => {
                "select referrer_host as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and referrer_host is not null group by 1 order by views desc limit $3"
            }
            _ => return Ok(vec![]),
        };
        let rows = sqlx::query_as::<_, (String, i64)>(sql)
            .bind(start)
            .bind(end)
            .bind(limit)
            .fetch_all(&self.pool)
            .await?;
        Ok(rows)
    }
}

impl AnalyticsRepository for PgAnalyticsRepository {
    async fn insert_page_view(
        &self,
        path: &str,
        referrer_class: &str,
        referrer_host: Option<&str>,
        device: &str,
        visitor_hash: &str,
        read_ms: Option<i32>,
        country: Option<&str>,
    ) -> Result<(), AppError> {
        sqlx::query(
            "insert into page_views \
             (path, referrer_class, referrer_host, device, visitor_hash, read_ms, country) \
             values ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(path)
        .bind(referrer_class)
        .bind(referrer_host)
        .bind(device)
        .bind(visitor_hash)
        .bind(read_ms)
        .bind(country)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn request_metrics(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<RequestMetrics, AppError> {
        let row = sqlx::query_as::<_, RequestMetrics>(
            "select \
                count(*)::int8 as count, \
                count(*) filter (where status >= 400)::int8 as error_count, \
                count(*) filter (where status >= 500)::int8 as server_error_count, \
                coalesce(percentile_cont(0.50) within group (order by latency_ms), 0)::float8 as p50_ms, \
                coalesce(percentile_cont(0.90) within group (order by latency_ms), 0)::float8 as p90_ms, \
                coalesce(percentile_cont(0.95) within group (order by latency_ms), 0)::float8 as p95_ms, \
                coalesce(percentile_cont(0.99) within group (order by latency_ms), 0)::float8 as p99_ms, \
                coalesce(avg(latency_ms), 0)::float8 as avg_latency \
             from request_logs where occurred_at >= $1 and occurred_at < $2",
        )
        .bind(start)
        .bind(end)
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }

    async fn status_timeseries(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        trunc: &str,
    ) -> Result<Vec<StatusBucket>, AppError> {
        let rows = sqlx::query_as::<_, StatusBucket>(
            "select date_trunc($3, occurred_at) as bucket, \
                count(*) filter (where status >= 200 and status < 300)::int8 as s2, \
                count(*) filter (where status >= 300 and status < 400)::int8 as s3, \
                count(*) filter (where status >= 400 and status < 500)::int8 as s4, \
                count(*) filter (where status >= 500)::int8 as s5, \
                coalesce(avg(latency_ms), 0)::float8 as avg_latency \
             from request_logs where occurred_at >= $1 and occurred_at < $2 \
             group by 1 order by 1",
        )
        .bind(start)
        .bind(end)
        .bind(trunc)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn top_paths(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<(String, i64)>, AppError> {
        self.page_view_breakdown("path", start, end, limit).await
    }

    async fn traffic_sources(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        self.page_view_breakdown("referrer_class", start, end, 8)
            .await
    }

    async fn device_breakdown(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        self.page_view_breakdown("device", start, end, 5).await
    }

    async fn top_countries(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        self.page_view_breakdown("country", start, end, 8).await
    }

    async fn top_referrers(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        self.page_view_breakdown("referrer_host", start, end, 6)
            .await
    }

    async fn method_breakdown(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (String, i64)>(
            "select method as label, count(*)::int8 as views from request_logs \
             where occurred_at >= $1 and occurred_at < $2 \
             group by 1 order by views desc limit 8",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn top_content(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<ContentStat>, AppError> {
        let rows = sqlx::query_as::<_, ContentStat>(
            "select path, count(*)::int8 as views, coalesce(avg(read_ms), 0)::float8 as avg_read_ms \
             from page_views where occurred_at >= $1 and occurred_at < $2 \
             group by path order by views desc limit $3",
        )
        .bind(start)
        .bind(end)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn path_view_counts(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (String, i64)>(
            "select path, count(*)::int8 from page_views \
             where occurred_at >= $1 and occurred_at < $2 group by path",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn new_vs_returning(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<(i64, i64), AppError> {
        let row = sqlx::query_as::<_, (i64, i64)>(
            "select \
                count(*) filter (where views = 1)::int8, \
                count(*) filter (where views > 1)::int8 \
             from (select visitor_hash, count(*) as views from page_views \
                   where occurred_at >= $1 and occurred_at < $2 and visitor_hash is not null \
                   group by visitor_hash) t",
        )
        .bind(start)
        .bind(end)
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }

    async fn traffic_heatmap(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(i32, i32, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (i32, i32, i64)>(
            "select extract(dow from occurred_at)::int4 as dow, \
                    extract(hour from occurred_at)::int4 as hour, \
                    count(*)::int8 as views \
             from page_views where occurred_at >= $1 and occurred_at < $2 group by 1, 2",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn recent_logs(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<LogRow>, AppError> {
        let rows = sqlx::query_as::<_, LogRow>(
            "select occurred_at, method, path, status, latency_ms, ip_masked \
             from request_logs where occurred_at >= $1 and occurred_at < $2 \
             order by occurred_at desc limit $3",
        )
        .bind(start)
        .bind(end)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn ping(&self) -> bool {
        sqlx::query_scalar::<_, i32>("select 1")
            .fetch_one(&self.pool)
            .await
            .is_ok()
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

    async fn put(&self, key: &str, value: &JsonValue) -> Result<(), AppError> {
        sqlx::query(
            "insert into site_settings (key, value) values ($1, $2) \
             on conflict (key) do update set value = excluded.value, updated_at = now()",
        )
        .bind(key)
        .bind(value)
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
            "select url, original_name, mime, byte_size, created_at \
             from media order by created_at desc",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn delete(&self, url: &str) -> Result<bool, AppError> {
        let result = sqlx::query("delete from media where url = $1")
            .bind(url)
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
