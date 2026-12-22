//! The Trash (ADR 2026-12-22-trash-keeps-snapshots): deleting copies every row the deletion takes into one snapshot, in the
//! same transaction, and putting back inserts those rows again under their old ids. Nothing else in the app has to know
//! that a deleted thing still exists.

use serde_json::Value;
use sqlx::{PgConnection, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::trash::{KEEP_DAYS, in_words};
use crate::domain::{Kind, public_path};
use crate::error::AppError;
use crate::infra::storage::LocalDiskStorage;

/// The rows a document takes with it, each table with the filter that finds its rows, parents before children so putting
/// them back in this order never misses a foreign key. A test compares it with the database's own cascades.
pub const WITH_A_DOCUMENT: &[(&str, &str)] = &[
    ("documents", "id = $1"),
    ("document_tags", "document_id = $1"),
    ("document_revisions", "document_id = $1"),
    ("document_changes", "document_id = $1"),
    ("document_claims", "document_id = $1"),
    ("document_code_blocks", "document_id = $1"),
    ("document_cuttings", "document_id = $1"),
    ("document_embeddings", "document_id = $1"),
    ("document_links", "from_document_id = $1"),
    ("document_working_copies", "document_id = $1"),
    ("reactions", "document_id = $1"),
    ("comments", "document_id = $1"),
    ("comment_threads", "document_id = $1"),
    ("review_links", "document_id = $1"),
    (
        "review_comments",
        "link_id in (select id from review_links where document_id = $1)",
    ),
];

#[derive(Clone, Copy, PartialEq, Eq)]
enum TrashKind {
    Document,
    Comment,
    Image,
}

impl TrashKind {
    fn key(self) -> &'static str {
        match self {
            Self::Document => "document",
            Self::Comment => "comment",
            Self::Image => "image",
        }
    }

    fn parse(key: &str) -> Option<Self> {
        [Self::Document, Self::Comment, Self::Image]
            .into_iter()
            .find(|kind| kind.key() == key)
    }
}

/// One thing in the Trash as the list shows it.
#[derive(Debug, sqlx::FromRow)]
pub struct Trashed {
    /// The deleted thing's own id.
    pub id: Uuid,
    /// `post`, `wiki`, `page`, `til`, `comment` or `image`.
    pub what: String,
    pub title: String,
    pub place: String,
    /// An image's size.
    pub bytes: Option<i64>,
    pub deleted_at: OffsetDateTime,
    versions: i64,
    comments: i64,
    review_links: i64,
    replies: i64,
}

impl Trashed {
    pub fn comes_back_with(&self) -> String {
        in_words(&[
            (self.versions, "version"),
            (self.comments, "comment"),
            (self.review_links, "review link"),
            (self.replies, "reply"),
        ])
    }
}

/// How a document goes back.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PutBack {
    /// From the Trash: as a draft, so nothing goes public until the owner publishes it.
    AsDraft,
    /// Undo right after deleting: exactly as it was, live if it was live.
    AsItWas,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Restored {
    Done(Outcome),
    /// Nothing with that id is in the Trash.
    NotThere,
    /// It cannot go back now, and why, in words for the owner.
    Refused(&'static str),
}

/// What the owner should know about where it went.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Outcome {
    /// The address a document is at now.
    pub slug: Option<String>,
    /// What could not be exactly as before.
    pub note: Option<String>,
}

/// Moves the document at `slug` to the Trash with everything that hangs on it. `None` when there is none.
pub async fn discard_document(
    conn: &mut PgConnection,
    slug: &str,
) -> Result<Option<Uuid>, AppError> {
    let found: Option<(Uuid, String, String, Value)> = sqlx::query_as(
        "select id, title, kind, metadata from documents where slug = $1 for update",
    )
    .bind(slug)
    .fetch_optional(&mut *conn)
    .await?;
    let Some((document, title, kind, metadata)) = found else {
        return Ok(None);
    };
    let mut snapshot = serde_json::Map::new();
    for (table, rows) in WITH_A_DOCUMENT {
        let rows: Value = sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
            "select coalesce(jsonb_agg(to_jsonb(t) - 'search_tsv'), '[]') from {table} t where {rows}"
        )))
        .bind(document)
        .fetch_one(&mut *conn)
        .await?;
        snapshot.insert((*table).to_owned(), rows);
    }
    let place = Kind::parse(&kind)
        .and_then(|kind| public_path(kind, slug, &metadata))
        .unwrap_or_else(|| format!("/{slug}"));
    keep(
        conn,
        TrashKind::Document,
        document,
        (&title, &place),
        snapshot.into(),
    )
    .await?;
    sqlx::query("delete from documents where id = $1")
        .bind(document)
        .execute(conn)
        .await?;
    Ok(Some(document))
}

/// Moves a comment and its replies to the Trash. `None` when there is none.
pub async fn discard_comment(pool: &PgPool, comment: Uuid) -> Result<Option<Uuid>, AppError> {
    let mut tx = pool.begin().await?;
    let found: Option<(String, String, String)> = sqlx::query_as(
        "select c.body, c.name, d.title from comments c join documents d on d.id = c.document_id \
         where c.id = $1 for update of c",
    )
    .bind(comment)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((body, name, post)) = found else {
        return Ok(None);
    };
    let thread: Value = sqlx::query_scalar(
        "with recursive thread as (
             select id from comments where id = $1
             union all
             select reply.id from comments reply join thread on reply.parent_id = thread.id
         )
         select jsonb_agg(to_jsonb(c)) from comments c join thread using (id)",
    )
    .bind(comment)
    .fetch_one(&mut *tx)
    .await?;
    keep(
        &mut tx,
        TrashKind::Comment,
        comment,
        (&body, &format!("{name} on {post}")),
        serde_json::json!({ "comments": thread }),
    )
    .await?;
    sqlx::query("delete from comments where id = $1")
        .bind(comment)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Some(comment))
}

/// Moves an upload to the Trash: out of the library and off the web, its files on a shelf. `None` when the library has no
/// file at that address.
pub async fn discard_image(
    pool: &PgPool,
    storage: &LocalDiskStorage,
    url: &str,
) -> Result<Option<Uuid>, AppError> {
    let mut tx = pool.begin().await?;
    let row: Option<(Uuid, String, Value)> = sqlx::query_as(
        "delete from media m where url = $1 returning id, original_name, to_jsonb(m)",
    )
    .bind(url)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((image, name, row)) = row else {
        return Ok(None);
    };
    keep(
        &mut tx,
        TrashKind::Image,
        image,
        (&name, url),
        serde_json::json!({ "media": [row] }),
    )
    .await?;
    storage.shelve(url).await?;
    if let Err(error) = tx.commit().await {
        // The library still lists it, so its file must be there.
        storage.unshelve(url).await?;
        return Err(error.into());
    }
    Ok(Some(image))
}

async fn keep(
    conn: &mut PgConnection,
    kind: TrashKind,
    id: Uuid,
    (title, place): (&str, &str),
    snapshot: Value,
) -> Result<(), AppError> {
    // The same thing can only be here twice when it was put back by another way than the Trash; the newer copy counts.
    sqlx::query(
        "insert into trash (id, kind, title, place, snapshot) values ($1, $2, $3, $4, $5)
         on conflict (id) do update
             set title = excluded.title, place = excluded.place, snapshot = excluded.snapshot, deleted_at = now()",
    )
    .bind(id)
    .bind(kind.key())
    .bind(title)
    .bind(place)
    .bind(snapshot)
    .execute(conn)
    .await?;
    Ok(())
}

/// Everything in the Trash, the latest deletion first.
pub async fn list(pool: &PgPool) -> Result<Vec<Trashed>, AppError> {
    Ok(sqlx::query_as(
        "select id, coalesce(snapshot #>> '{documents,0,kind}', kind) as what, title, place, deleted_at,
                (snapshot #>> '{media,0,byte_size}')::bigint as bytes,
                coalesce(jsonb_array_length(snapshot -> 'document_revisions'), 0)::bigint as versions,
                case when kind = 'document' then jsonb_array_length(snapshot -> 'comments') else 0 end::bigint as comments,
                coalesce(jsonb_array_length(snapshot -> 'review_links'), 0)::bigint as review_links,
                case when kind = 'comment' then jsonb_array_length(snapshot -> 'comments') - 1 else 0 end::bigint as replies
         from trash order by deleted_at desc, id desc",
    )
    .fetch_all(pool)
    .await?)
}

/// The entry that holds the deleted image `url`.
pub async fn image_at(pool: &PgPool, url: &str) -> Result<Option<Uuid>, AppError> {
    Ok(
        sqlx::query_scalar("select id from trash where kind = 'image' and place = $1")
            .bind(url)
            .fetch_optional(pool)
            .await?,
    )
}

/// Puts an entry back and takes it out of the Trash.
pub async fn restore(
    pool: &PgPool,
    storage: &LocalDiskStorage,
    entry: Uuid,
    how: PutBack,
) -> Result<Restored, AppError> {
    let mut tx = pool.begin().await?;
    let found: Option<(String, String, Value)> =
        sqlx::query_as("delete from trash where id = $1 returning kind, place, snapshot")
            .bind(entry)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((kind, place, mut snapshot)) = found else {
        return Ok(Restored::NotThere);
    };
    match TrashKind::parse(&kind) {
        Some(TrashKind::Document) => {
            let outcome = fit_document(&mut tx, &mut snapshot, how).await?;
            for (table, _) in WITH_A_DOCUMENT {
                insert_rows(&mut tx, table, &snapshot[table]).await?;
            }
            tx.commit().await?;
            Ok(Restored::Done(outcome))
        }
        Some(TrashKind::Comment) => {
            if !fit_comment(&mut tx, &mut snapshot).await? {
                return Ok(Restored::Refused(
                    "the post it was under is gone; restore the post first",
                ));
            }
            insert_rows(&mut tx, "comments", &snapshot["comments"]).await?;
            tx.commit().await?;
            Ok(Restored::Done(Outcome::default()))
        }
        Some(TrashKind::Image) => {
            insert_rows(&mut tx, "media", &snapshot["media"]).await?;
            if !storage.unshelve(&place).await? {
                return Ok(Restored::Refused("its file is no longer on the server"));
            }
            if let Err(error) = tx.commit().await {
                storage.shelve(&place).await?;
                return Err(error.into());
            }
            Ok(Restored::Done(Outcome::default()))
        }
        None => Ok(Restored::NotThere),
    }
}

/// Makes the document's row fit the site as it is now: a draft unless this is an Undo, a free address, a free place in its
/// series.
async fn fit_document(
    conn: &mut PgConnection,
    snapshot: &mut Value,
    how: PutBack,
) -> Result<Outcome, AppError> {
    let row = &mut snapshot["documents"][0];
    let mut notes = Vec::new();
    if how == PutBack::AsDraft {
        row["status"] = "draft".into();
        row["published_at"] = Value::Null;
        row["scheduled_at"] = Value::Null;
    }
    let wanted = row["slug"].as_str().unwrap_or_default().to_owned();
    let slug: String = sqlx::query_scalar(
        "select candidate from (
             select $1 as candidate, 1 as n
             union all select $1 || '-' || n, n from generate_series(2, 1000) n
         ) candidates
         where not exists (select 1 from documents where slug = candidate) order by n limit 1",
    )
    .bind(&wanted)
    .fetch_one(&mut *conn)
    .await?;
    if slug != wanted {
        notes.push(format!("{wanted} is taken, so it is at {slug}"));
        row["slug"] = slug.clone().into();
    }
    if let Some(series) = row["series_id"].as_str().map(str::to_owned) {
        let (exists, taken, last): (bool, bool, i32) = sqlx::query_as(
            "select exists (select 1 from series where id = $1::uuid),
                    exists (select 1 from documents where series_id = $1::uuid and series_part = $2),
                    coalesce((select max(series_part) from documents where series_id = $1::uuid), 0)",
        )
        .bind(&series)
        .bind(row["series_part"].as_i64().unwrap_or(1) as i32)
        .fetch_one(&mut *conn)
        .await?;
        if !exists {
            for field in ["series_id", "series_part", "series_label"] {
                row[field] = Value::Null;
            }
            notes.push("its series is gone, so it is a post on its own".to_owned());
        } else if taken {
            row["series_part"] = (last + 1).into();
            notes.push(format!(
                "its place in the series is taken, so it is part {}",
                last + 1
            ));
        }
    }
    Ok(Outcome {
        slug: Some(slug),
        note: (!notes.is_empty()).then(|| notes.join("; ")),
    })
}

/// Whether the comment's post is there to take it. A reply whose comment is gone goes back on its own.
async fn fit_comment(conn: &mut PgConnection, snapshot: &mut Value) -> Result<bool, AppError> {
    let rows = snapshot["comments"].as_array_mut().map(Vec::as_mut_slice);
    let rows = rows.unwrap_or_default();
    let ids: Vec<String> = rows.iter().map(|row| row["id"].to_string()).collect();
    let Some(top) = rows
        .iter_mut()
        .find(|row| !ids.contains(&row["parent_id"].to_string()))
    else {
        return Ok(false);
    };
    let (post, parent): (bool, bool) = sqlx::query_as(
        "select exists (select 1 from documents where id = $1::uuid), exists (select 1 from comments where id = $2::uuid)",
    )
    .bind(top["document_id"].as_str())
    .bind(top["parent_id"].as_str())
    .fetch_one(conn)
    .await?;
    if !parent {
        top["parent_id"] = Value::Null;
    }
    Ok(post)
}

/// Inserts snapshot rows into `table`, by the columns the snapshot holds: one added since then takes its default.
async fn insert_rows(conn: &mut PgConnection, table: &str, rows: &Value) -> Result<(), AppError> {
    let columns: Option<String> = sqlx::query_scalar(
        "select string_agg(quote_ident(attname), ', ' order by attnum) from pg_attribute
         where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' and $2 -> 0 ? attname::text",
    )
    .bind(table)
    .bind(rows)
    .fetch_one(&mut *conn)
    .await?;
    let Some(columns) = columns else {
        return Ok(());
    };
    sqlx::query(sqlx::AssertSqlSafe(format!(
        "insert into {table} ({columns}) select {columns} from jsonb_populate_recordset(null::{table}, $1)"
    )))
    .bind(rows)
    .execute(conn)
    .await?;
    Ok(())
}

/// Erases one entry for good. `false` when it is not there.
pub async fn erase(
    pool: &PgPool,
    storage: &LocalDiskStorage,
    entry: Uuid,
) -> Result<bool, AppError> {
    let gone = sqlx::query_as("delete from trash where id = $1 returning kind, place")
        .bind(entry)
        .fetch_all(pool)
        .await?;
    Ok(clear_shelves(storage, gone).await? > 0)
}

/// Erases everything in the Trash; how many things that was.
pub async fn erase_all(pool: &PgPool, storage: &LocalDiskStorage) -> Result<usize, AppError> {
    let gone = sqlx::query_as("delete from trash returning kind, place")
        .fetch_all(pool)
        .await?;
    clear_shelves(storage, gone).await
}

/// Erases what has been in the Trash for its whole month.
pub async fn erase_expired(pool: &PgPool, storage: &LocalDiskStorage) -> Result<usize, AppError> {
    let gone = sqlx::query_as(
        "delete from trash where deleted_at < now() - make_interval(days => $1) returning kind, place",
    )
    .bind(KEEP_DAYS as i32)
    .fetch_all(pool)
    .await?;
    clear_shelves(storage, gone).await
}

async fn clear_shelves(
    storage: &LocalDiskStorage,
    gone: Vec<(String, String)>,
) -> Result<usize, AppError> {
    for (kind, place) in &gone {
        if kind == TrashKind::Image.key() {
            storage.clear_shelf(place).await?;
        }
    }
    Ok(gone.len())
}

/// A reader stopped the reply alerts of a comment that is in the Trash: its address goes from the kept copy too, so
/// putting the comment back never brings the alerts back.
pub async fn forget_reply_alert(conn: &mut PgConnection, token: Uuid) -> Result<bool, AppError> {
    let done = sqlx::query(
        "update trash set snapshot = jsonb_set(snapshot, '{comments}', (
             select jsonb_agg(case when c ->> 'notify_token' = $1
                 then c || '{\"notify_email\": null, \"notify_confirmed_at\": null}' else c end)
             from jsonb_array_elements(snapshot -> 'comments') c))
         where snapshot -> 'comments' @> jsonb_build_array(jsonb_build_object('notify_token', $1::text))",
    )
    .bind(token.to_string())
    .execute(conn)
    .await?;
    Ok(done.rows_affected() > 0)
}

/// How often the Trash is looked through for things past their month.
const EMPTY_EVERY: std::time::Duration = std::time::Duration::from_secs(24 * 60 * 60);

/// Starts the daily job that erases what has been in the Trash for its whole month.
pub fn spawn_emptying(pool: PgPool) {
    tokio::spawn(async move {
        // Not at the very start: a deploy restarts the server, and the first minute is busy enough.
        tokio::time::sleep(std::time::Duration::from_secs(60)).await;
        loop {
            let storage = LocalDiskStorage::new(crate::config::upload_dir());
            match erase_expired(&pool, &storage).await {
                Ok(0) => {}
                Ok(erased) => tracing::info!(erased, "old Trash was erased"),
                Err(error) => tracing::warn!(%error, "the Trash could not be emptied"),
            }
            // Files shelved before there was a Trash have no entry to go with. A day later than the entries, so a file never
            // goes before its own.
            let past = std::time::Duration::from_secs((KEEP_DAYS as u64 + 1) * 24 * 60 * 60);
            if let Err(error) = storage.purge_shelves(past).await {
                tracing::warn!(%error, "old shelved uploads could not be deleted");
            }
            tokio::time::sleep(EMPTY_EVERY).await;
        }
    });
}
