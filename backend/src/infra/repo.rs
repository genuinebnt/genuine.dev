//! Postgres-backed `ContentRepository` plus comment persistence helpers.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::ContentRepository;
use crate::domain::{Document, Kind, Status};
use crate::error::AppError;

macro_rules! select_cols {
    () => { "id, slug, kind, title, summary, body_markdown, body_html, reading_min, status, cover_image, metadata, published_at" }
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
            metadata: r.metadata,
            published_at: r.published_at,
        }
    }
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
        sqlx::query(
            "insert into documents \
             (id, slug, kind, title, summary, body_markdown, body_html, reading_min, \
              status, cover_image, metadata, published_at) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
        )
        .bind(doc.id)
        .bind(&doc.slug)
        .bind(doc.kind.as_str())
        .bind(&doc.title)
        .bind(&doc.summary)
        .bind(&doc.body_markdown)
        .bind(&doc.body_html)
        .bind(doc.reading_min)
        .bind(doc.status.as_str())
        .bind(&doc.cover_image)
        .bind(&doc.metadata)
        .bind(doc.published_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
        sqlx::query(
            "insert into documents \
             (id, slug, kind, title, summary, body_markdown, body_html, reading_min, \
              status, cover_image, metadata, published_at, updated_at) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now()) \
             on conflict (slug) do update set \
               kind = excluded.kind, title = excluded.title, summary = excluded.summary, \
               body_markdown = excluded.body_markdown, body_html = excluded.body_html, \
               reading_min = excluded.reading_min, status = excluded.status, \
               cover_image = excluded.cover_image, metadata = excluded.metadata, \
               published_at = case
                 when excluded.status = 'published' then coalesce(documents.published_at, excluded.published_at, now())
                 else null
               end, \
               updated_at = now()",
        )
        .bind(doc.id)
        .bind(&doc.slug)
        .bind(doc.kind.as_str())
        .bind(&doc.title)
        .bind(&doc.summary)
        .bind(&doc.body_markdown)
        .bind(&doc.body_html)
        .bind(doc.reading_min)
        .bind(doc.status.as_str())
        .bind(&doc.cover_image)
        .bind(&doc.metadata)
        .bind(doc.published_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn delete(&self, slug: &str) -> Result<(), AppError> {
        sqlx::query("delete from documents where slug = $1")
            .bind(slug)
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

    async fn get_by_slug(&self, slug: &str) -> Result<Option<Document>, AppError> {
        let row = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents where slug = $1"
        ))
        .bind(slug)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(Document::from))
    }

    async fn get_published_by_slug(&self, slug: &str) -> Result<Option<Document>, AppError> {
        let row = sqlx::query_as::<_, DocumentRow>(concat!(
            "select ",
            select_cols!(),
            " from documents where slug = $1 and status = 'published'"
        ))
        .bind(slug)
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

/// Previous/next posts in the same series (by metadata.series.name + part).
pub async fn get_series_neighbors(
    pool: &PgPool,
    slug: &str,
) -> Result<(Option<AdjacentPost>, Option<AdjacentPost>), AppError> {
    let prev = sqlx::query_as::<_, AdjacentPost>(
        "select d.slug, d.title from documents d \
         join documents cur on cur.slug = $1 \
         where d.status = 'published' and d.kind = 'post' \
           and d.metadata->'series'->>'name' = cur.metadata->'series'->>'name' \
           and (d.metadata->'series'->>'part')::int < (cur.metadata->'series'->>'part')::int \
         order by (d.metadata->'series'->>'part')::int desc limit 1",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?;

    let next = sqlx::query_as::<_, AdjacentPost>(
        "select d.slug, d.title from documents d \
         join documents cur on cur.slug = $1 \
         where d.status = 'published' and d.kind = 'post' \
           and d.metadata->'series'->>'name' = cur.metadata->'series'->>'name' \
           and (d.metadata->'series'->>'part')::int > (cur.metadata->'series'->>'part')::int \
         order by (d.metadata->'series'->>'part')::int asc limit 1",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?;

    Ok((prev, next))
}

/// Atomically (re)assigns `series.name` = `name` and `series.part` = 1-based
/// position for every slug in `ordered_slugs`, in the given order. Callers
/// must pass the *complete* target-series membership after the move — slugs
/// omitted keep whatever series metadata they already had. One statement
/// (`unnest ... with ordinality` supplies `part` from array position) covers
/// reorder, insert-at-position, and cross-series moves alike.
pub async fn set_series_order(
    pool: &PgPool,
    name: &str,
    ordered_slugs: &[String],
) -> Result<(), AppError> {
    sqlx::query(
        "update documents d \
         set metadata = jsonb_set(d.metadata, '{series}', jsonb_build_object('name', $1::text, 'part', t.part)) \
         from unnest($2::text[]) with ordinality as t(slug, part) \
         where d.slug = t.slug",
    )
    .bind(name)
    .bind(ordered_slugs)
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
/// node in `nodes`, in one statement. Like `set_series_order`, callers pass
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

// ── Comment helpers (not on the port trait — simple CRUD, no abstraction needed yet) ──

pub struct Comment {
    pub id: Uuid,
    pub name: String,
    pub body: String,
    pub created_at: OffsetDateTime,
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

pub async fn list_comments(pool: &PgPool, document_id: Uuid) -> Result<Vec<Comment>, AppError> {
    let rows = sqlx::query_as::<_, CommentRow>(
        "select id, name, body, created_at from comments \
         where document_id = $1 order by created_at asc",
    )
    .bind(document_id)
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Comment::from).collect())
}

pub async fn insert_comment(
    pool: &PgPool,
    document_id: Uuid,
    name: &str,
    body: &str,
) -> Result<Comment, AppError> {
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
    .execute(pool)
    .await?;
    Ok(Comment {
        id,
        name: name.to_owned(),
        body: body.to_owned(),
        created_at: now,
    })
}

/// A comment joined with its post's slug + title — for the admin moderation view.
pub struct AdminComment {
    pub id: Uuid,
    pub name: String,
    pub body: String,
    pub created_at: OffsetDateTime,
    pub post_slug: String,
    pub post_title: String,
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

/// Every comment across all posts, newest first.
pub async fn list_all_comments(pool: &PgPool) -> Result<Vec<AdminComment>, AppError> {
    let rows = sqlx::query_as::<_, AdminCommentRow>(
        "select c.id, c.name, c.body, c.created_at, \
                d.slug as post_slug, d.title as post_title \
         from comments c join documents d on d.id = c.document_id \
         order by c.created_at desc",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| AdminComment {
            id: r.id,
            name: r.name,
            body: r.body,
            created_at: r.created_at,
            post_slug: r.post_slug,
            post_title: r.post_title,
        })
        .collect())
}

/// Delete a comment by id (idempotent — deleting a missing id is not an error).
pub async fn delete_comment(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from comments where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

// ── Document revisions ──────────────────────────────────────────────────────────

/// One stored snapshot of a document at save time.
pub struct Revision {
    pub id: Uuid,
    pub title: String,
    pub summary: Option<String>,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub status: String,
    pub metadata: JsonValue,
    pub created_at: OffsetDateTime,
}

/// Snapshot fields captured on each save (the document's current state).
pub struct RevisionSnapshot<'a> {
    pub title: &'a str,
    pub summary: Option<&'a str>,
    pub body_markdown: &'a str,
    pub cover_image: Option<&'a str>,
    pub status: &'a str,
    pub metadata: &'a JsonValue,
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

/// Snapshot the current state of `slug` into the revision history.
///
/// No-op when the document doesn't exist or when the latest revision already has
/// identical body/title/metadata (so repeated saves with no edits don't pile up).
/// Prunes to the newest [`REVISION_RETENTION`] revisions afterwards.
pub async fn insert_revision(
    pool: &PgPool,
    slug: &str,
    snap: &RevisionSnapshot<'_>,
) -> Result<(), AppError> {
    let document_id: Option<(Uuid,)> = sqlx::query_as("select id from documents where slug = $1")
        .bind(slug)
        .fetch_optional(pool)
        .await?;
    let Some((document_id,)) = document_id else {
        return Ok(());
    };

    let latest: Option<(String, String, JsonValue)> = sqlx::query_as(
        "select body_markdown, title, metadata from document_revisions \
         where document_id = $1 order by created_at desc limit 1",
    )
    .bind(document_id)
    .fetch_optional(pool)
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
    .execute(pool)
    .await?;

    sqlx::query(
        "delete from document_revisions where document_id = $1 and id not in \
         (select id from document_revisions where document_id = $1 \
          order by created_at desc limit $2)",
    )
    .bind(document_id)
    .bind(REVISION_RETENTION)
    .execute(pool)
    .await?;
    Ok(())
}

/// All revisions for `slug`, newest first.
pub async fn list_revisions(pool: &PgPool, slug: &str) -> Result<Vec<Revision>, AppError> {
    let rows = sqlx::query_as::<_, RevisionRow>(concat!(
        "select ",
        revision_cols!(),
        " from document_revisions \
         where document_id = (select id from documents where slug = $1) \
         order by created_at desc"
    ))
    .bind(slug)
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Revision::from).collect())
}

/// One revision by id, scoped to `slug` so revisions can't be read across documents.
pub async fn get_revision(
    pool: &PgPool,
    slug: &str,
    revision_id: Uuid,
) -> Result<Option<Revision>, AppError> {
    let row = sqlx::query_as::<_, RevisionRow>(concat!(
        "select ",
        revision_cols!(),
        " from document_revisions \
         where id = $1 and document_id = (select id from documents where slug = $2)"
    ))
    .bind(revision_id)
    .bind(slug)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(Revision::from))
}

// ── Analytics ───────────────────────────────────────────────────────────────────

/// Record a first-party page view (from the frontend beacon). No IP is stored;
/// `visitor_hash` is a non-identifying daily bucket for new-vs-returning.
pub async fn insert_page_view(
    pool: &PgPool,
    path: &str,
    referrer_class: &str,
    referrer_host: Option<&str>,
    device: &str,
    visitor_hash: &str,
    read_ms: Option<i32>,
) -> Result<(), AppError> {
    sqlx::query(
        "insert into page_views \
         (path, referrer_class, referrer_host, device, visitor_hash, read_ms) \
         values ($1, $2, $3, $4, $5, $6)",
    )
    .bind(path)
    .bind(referrer_class)
    .bind(referrer_host)
    .bind(device)
    .bind(visitor_hash)
    .bind(read_ms)
    .execute(pool)
    .await?;
    Ok(())
}

/// Aggregate request metrics over a window (infra stat cards).
#[derive(sqlx::FromRow)]
pub struct RequestMetrics {
    pub count: i64,
    pub error_count: i64,
    pub server_error_count: i64,
    pub p95_ms: f64,
    pub avg_latency: f64,
}

pub async fn request_metrics(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<RequestMetrics, AppError> {
    let row = sqlx::query_as::<_, RequestMetrics>(
        "select \
            count(*)::int8 as count, \
            count(*) filter (where status >= 400)::int8 as error_count, \
            count(*) filter (where status >= 500)::int8 as server_error_count, \
            coalesce(percentile_cont(0.95) within group (order by latency_ms), 0)::float8 as p95_ms, \
            coalesce(avg(latency_ms), 0)::float8 as avg_latency \
         from request_logs where occurred_at >= $1 and occurred_at < $2",
    )
    .bind(start)
    .bind(end)
    .fetch_one(pool)
    .await?;
    Ok(row)
}

/// Per-bucket request counts by status class (+ avg latency) for the stacked chart
/// and the card sparklines. `trunc` is a `date_trunc` unit: `hour` or `day`.
#[derive(sqlx::FromRow)]
pub struct StatusBucket {
    pub bucket: OffsetDateTime,
    pub s2: i64,
    pub s3: i64,
    pub s4: i64,
    pub s5: i64,
    pub avg_latency: f64,
}

pub async fn status_timeseries(
    pool: &PgPool,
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
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Page-view counts grouped by a single text column, most first. Used for top
/// paths / sources / devices / countries / referrers.
async fn page_view_breakdown(
    pool: &PgPool,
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
        .fetch_all(pool)
        .await?;
    Ok(rows)
}

pub async fn top_paths(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
    limit: i64,
) -> Result<Vec<(String, i64)>, AppError> {
    page_view_breakdown(pool, "path", start, end, limit).await
}

pub async fn traffic_sources(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<Vec<(String, i64)>, AppError> {
    page_view_breakdown(pool, "referrer_class", start, end, 8).await
}

pub async fn device_breakdown(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<Vec<(String, i64)>, AppError> {
    page_view_breakdown(pool, "device", start, end, 5).await
}

pub async fn top_countries(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<Vec<(String, i64)>, AppError> {
    page_view_breakdown(pool, "country", start, end, 8).await
}

pub async fn top_referrers(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<Vec<(String, i64)>, AppError> {
    page_view_breakdown(pool, "referrer_host", start, end, 6).await
}

/// Content pages with views + average read time, most-viewed first.
#[derive(sqlx::FromRow)]
pub struct ContentStat {
    pub path: String,
    pub views: i64,
    pub avg_read_ms: f64,
}

pub async fn top_content(
    pool: &PgPool,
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
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Path → view count over a window (used to compute per-path trend vs a prior window).
pub async fn path_view_counts(
    pool: &PgPool,
    start: OffsetDateTime,
    end: OffsetDateTime,
) -> Result<Vec<(String, i64)>, AppError> {
    let rows = sqlx::query_as::<_, (String, i64)>(
        "select path, count(*)::int8 from page_views \
         where occurred_at >= $1 and occurred_at < $2 group by path",
    )
    .bind(start)
    .bind(end)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// (new, returning) visitor counts: returning = seen more than once in the window.
pub async fn new_vs_returning(
    pool: &PgPool,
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
    .fetch_one(pool)
    .await?;
    Ok(row)
}

/// Visits per (day-of-week, hour) for the traffic heatmap. `dow` is 0=Sunday.
pub async fn traffic_heatmap(
    pool: &PgPool,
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
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Recent request log rows for the Logs tab (newest first), within the window.
#[derive(sqlx::FromRow)]
pub struct LogRow {
    pub occurred_at: OffsetDateTime,
    pub method: String,
    pub path: String,
    pub status: i16,
    pub latency_ms: i32,
    pub ip_masked: Option<String>,
}

pub async fn recent_logs(
    pool: &PgPool,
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
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Cheap liveness probe for the status strip.
pub async fn ping(pool: &PgPool) -> bool {
    sqlx::query_scalar::<_, i32>("select 1")
        .fetch_one(pool)
        .await
        .is_ok()
}

// ── Site settings ───────────────────────────────────────────────────────────────

/// Reads a settings blob, or `None` when the owner has never saved one.
pub async fn get_setting(pool: &PgPool, key: &str) -> Result<Option<JsonValue>, AppError> {
    let value =
        sqlx::query_scalar::<_, JsonValue>("select value from site_settings where key = $1")
            .bind(key)
            .fetch_optional(pool)
            .await?;
    Ok(value)
}

pub async fn put_setting(pool: &PgPool, key: &str, value: &JsonValue) -> Result<(), AppError> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await?;
    Ok(())
}

// ── Media library ───────────────────────────────────────────────────────────────

/// A stored asset. Uploaded filenames are random, so the original name, type and
/// size only exist here — the disk can't answer "what was this file?".
#[derive(sqlx::FromRow)]
pub struct MediaAsset {
    pub url: String,
    pub original_name: String,
    pub mime: String,
    pub byte_size: i64,
    pub created_at: OffsetDateTime,
}

pub async fn insert_media(
    pool: &PgPool,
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
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn list_media(pool: &PgPool) -> Result<Vec<MediaAsset>, AppError> {
    let rows = sqlx::query_as::<_, MediaAsset>(
        "select url, original_name, mime, byte_size, created_at \
         from media order by created_at desc",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Removes the row, reporting whether one existed so the caller can answer 404.
pub async fn delete_media(pool: &PgPool, url: &str) -> Result<bool, AppError> {
    let result = sqlx::query("delete from media where url = $1")
        .bind(url)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

// ── Reactions ───────────────────────────────────────────────────────────────────

/// Toggle a reactor's `kind` reaction on a published post. Returns whether the
/// reaction is now present (true = added, false = removed). Errors if no such post.
pub async fn toggle_reaction(
    pool: &PgPool,
    slug: &str,
    kind: &str,
    reactor: &str,
) -> Result<Option<bool>, AppError> {
    let doc_id: Option<Uuid> =
        sqlx::query_scalar("select id from documents where slug = $1 and status = 'published'")
            .bind(slug)
            .fetch_optional(pool)
            .await?;
    let Some(doc_id) = doc_id else {
        return Ok(None);
    };

    let deleted =
        sqlx::query("delete from reactions where document_id = $1 and kind = $2 and reactor = $3")
            .bind(doc_id)
            .bind(kind)
            .bind(reactor)
            .execute(pool)
            .await?;
    if deleted.rows_affected() > 0 {
        return Ok(Some(false));
    }

    sqlx::query("insert into reactions (document_id, kind, reactor) values ($1, $2, $3)")
        .bind(doc_id)
        .bind(kind)
        .bind(reactor)
        .execute(pool)
        .await?;
    Ok(Some(true))
}

/// Per-kind counts for a post, plus the kinds this `reactor` has already picked.
pub async fn reaction_summary(
    pool: &PgPool,
    slug: &str,
    reactor: &str,
) -> Result<(Vec<(String, i64)>, Vec<String>), AppError> {
    let counts = sqlx::query_as::<_, (String, i64)>(
        "select r.kind, count(*)::int8 from reactions r \
         join documents d on d.id = r.document_id \
         where d.slug = $1 group by r.kind",
    )
    .bind(slug)
    .fetch_all(pool)
    .await?;
    let mine = sqlx::query_scalar::<_, String>(
        "select r.kind from reactions r join documents d on d.id = r.document_id \
         where d.slug = $1 and r.reactor = $2",
    )
    .bind(slug)
    .bind(reactor)
    .fetch_all(pool)
    .await?;
    Ok((counts, mine))
}
