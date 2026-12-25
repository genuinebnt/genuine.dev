//! Which uploads anything still shows, and where (Library → Images).

use serde_json::Value;
use sqlx::PgPool;

use crate::domain::image_use::uses_in_body;
use crate::error::AppError;

/// One place that shows an upload.
#[derive(Debug, PartialEq, Eq)]
pub struct ImageUse {
    pub title: String,
    /// "block 6, with alt text", "cover image", "only in older versions".
    pub at: String,
    /// The document to open, when a page as it stands shows the picture.
    pub slug: Option<String>,
}

#[derive(sqlx::FromRow)]
struct Page {
    slug: String,
    title: String,
    body_markdown: String,
    cover_image: Option<String>,
    metadata: Value,
}

/// Every place that shows `url`: pages as they stand first, then what only an older version, unpublished changes, words
/// set aside or the Trash still holds, and the site's own settings.
pub async fn uses_of(pool: &PgPool, url: &str) -> Result<Vec<ImageUse>, AppError> {
    let pages: Vec<Page> = sqlx::query_as(
        "select slug, title, body_markdown, cover_image, metadata from documents
         where cover_image = $1 or position($1 in body_markdown) > 0 or position($1 in metadata::text) > 0
         order by title",
    )
    .bind(url)
    .fetch_all(pool)
    .await?;
    let mut uses: Vec<ImageUse> = pages.iter().map(|page| use_on(page, url)).collect();

    let elsewhere: Vec<(String, String, Option<String>)> = sqlx::query_as(
        "with now as (
             select id from documents
             where cover_image = $1 or position($1 in body_markdown) > 0 or position($1 in metadata::text) > 0
         )
         select d.title, 'changes you have not published', d.slug from document_working_copies w join documents d on d.id = w.document_id
             where w.closed_at is null and d.id not in (select id from now)
                 and (w.cover_image = $1 or position($1 in w.body_markdown) > 0 or position($1 in w.metadata::text) > 0)
         union all
         select distinct d.title, 'words you set aside', d.slug from document_cuttings c join documents d on d.id = c.document_id
             where d.id not in (select id from now) and position($1 in c.body_markdown) > 0
         union all
         select distinct d.title, 'a version Ask wrote', d.slug from document_item_talks t join documents d on d.id = t.document_id
             where d.id not in (select id from now) and position($1 in t.talk::text) > 0
         union all
         select distinct d.title, 'only in older versions', d.slug from document_revisions r join documents d on d.id = r.document_id
             where d.id not in (select id from now) and (r.cover_image = $1 or position($1 in r.body_markdown) > 0)
         union all
         select title, 'in the Trash', null from trash where kind = 'document' and position($1 in snapshot::text) > 0
         union all
         select 'The site''s settings', replace(key, '_', ' '), null from site_settings where position($1 in value::text) > 0",
    )
    .bind(url)
    .fetch_all(pool)
    .await?;
    uses.extend(
        elsewhere
            .into_iter()
            .map(|(title, at, slug)| ImageUse { title, at, slug }),
    );
    Ok(uses)
}

/// One entry for a page, however many times it shows the picture.
fn use_on(page: &Page, url: &str) -> ImageUse {
    let mut at = uses_in_body(&page.body_markdown, url);
    if page.cover_image.as_deref() == Some(url) {
        at.push("cover image".to_owned());
    }
    if page.metadata.to_string().contains(url) {
        at.push("social card or details".to_owned());
    }
    ImageUse {
        title: page.title.clone(),
        at: at.join("; "),
        slug: Some(page.slug.clone()),
    }
}
