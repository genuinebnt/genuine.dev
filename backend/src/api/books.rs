//! An article or a whole series as an EPUB file ("Take it with you").

use std::hash::{DefaultHasher, Hash as _, Hasher as _};

use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::header;
use axum::response::{IntoResponse, Response};
use book::{Book, Chapter, Kind as BookKind, Source};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::app::ports::ContentRepository as _;
use crate::domain::{
    Document, Slug, Topic, TopicTone, metadata_tags, metadata_topic, plain_summary, public_path,
    references_from_metadata,
};
use crate::infra::books::BookShelf;
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::series::{PartVisibility, PgSeriesRepository};
use crate::infra::topics::PgTopicRepository;

/// `GET /api/series/{slug}/epub`: the published parts as one book. A series with no published part is a 404 rather than an
/// empty book.
pub async fn series(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(shelf): State<BookShelf>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let found = PgSeriesRepository::new(pool.clone())
        .get(&slug, PartVisibility::PublishedOnly)
        .await?
        .ok_or(ApiError::NotFound)?;
    let mut posts = content_repo.list_published_posts().await?;
    let parts: Vec<Document> = found
        .parts
        .iter()
        .filter_map(|part| {
            let at = posts.iter().position(|post| post.slug == part.slug)?;
            Some(posts.swap_remove(at))
        })
        .collect();
    let outside = Outside {
        kind: BookKind::Series,
        identifier: format!("urn:genuine-folio:series:{slug}"),
        title: found.series.name,
        description: found.series.description,
        path: format!("/series/{slug}"),
        author: crate::api::profile::load(&settings).await?.brand,
        collection: None,
        topic: topic_of(pool, &parts).await?,
    };
    let bytes = shelve(&shelf, outside, parts).await?;
    Ok(download(&slug, bytes))
}

/// `GET /api/posts/{slug}/epub`: one published page as a book of its own: a post, or a page of the wiki.
pub async fn article(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(shelf): State<BookShelf>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let post = crate::api::content::readable_doc(&content_repo, &slug).await?;
    let path = public_path(post.kind, &post.slug, &post.metadata).ok_or(ApiError::NotFound)?;
    let slug = crate::api::parse_slug_or_404(&post.slug)?;
    let parts = vec![post];
    let post = &parts[0];
    let outside = Outside {
        kind: BookKind::Article,
        identifier: format!("urn:genuine-folio:post:{}", post.id),
        title: post.title.clone(),
        description: post.summary.clone().map(plain_summary).unwrap_or_default(),
        path,
        author: crate::api::profile::load(&settings).await?.brand,
        collection: post.series.as_ref().map(|series| {
            (
                series.name.clone(),
                usize::try_from(series.part).unwrap_or(1),
            )
        }),
        topic: topic_of(pool, &parts).await?,
    };
    let bytes = shelve(&shelf, outside, parts).await?;
    Ok(download(&slug, bytes))
}

/// What a book says about itself besides its chapters.
struct Outside {
    kind: BookKind,
    identifier: String,
    title: String,
    description: String,
    path: String,
    author: String,
    collection: Option<(String, usize)>,
    topic: Option<Topic>,
}

async fn topic_of(pool: PgPool, parts: &[Document]) -> Result<Option<Topic>, ApiError> {
    let Some(key) = parts.first().map(|post| metadata_topic(&post.metadata)) else {
        return Ok(None);
    };
    let topics = PgTopicRepository::new(pool).list().await?;
    Ok(topics.into_iter().find(|topic| topic.key == key))
}

async fn shelve(
    shelf: &BookShelf,
    outside: Outside,
    parts: Vec<Document>,
) -> Result<Bytes, ApiError> {
    let modified = parts
        .iter()
        .map(|post| post.updated_at)
        .max()
        .ok_or(ApiError::NotFound)?;
    let key = shelf_key(&outside, &parts);
    Ok(shelf
        .get_or_make(key, || describe(outside, parts, modified))
        .await?)
}

/// Names the book as it would be made now: any change to its text, its parts or its cover gives another name.
fn shelf_key(outside: &Outside, parts: &[Document]) -> String {
    let mut seen = DefaultHasher::new();
    (
        &outside.title,
        &outside.description,
        &outside.author,
        &outside.collection,
    )
        .hash(&mut seen);
    if let Some(topic) = &outside.topic {
        (&topic.label, cover_accent(topic)).hash(&mut seen);
    }
    for post in parts {
        (&post.slug, post.updated_at).hash(&mut seen);
    }
    format!("{}:{:x}", outside.identifier, seen.finish())
}

fn describe(outside: Outside, parts: Vec<Document>, modified: OffsetDateTime) -> Book {
    let mut subjects: Vec<String> = outside
        .topic
        .iter()
        .map(|topic| topic.label.clone())
        .collect();
    for tag in parts.iter().flat_map(|post| metadata_tags(&post.metadata)) {
        if !subjects
            .iter()
            .any(|subject| subject.eq_ignore_ascii_case(&tag))
        {
            subjects.push(tag);
        }
    }
    Book {
        kind: outside.kind,
        identifier: outside.identifier,
        title: outside.title,
        description: outside.description,
        author: outside.author,
        site_url: crate::config::site_url(),
        path: outside.path,
        published: parts.iter().filter_map(Document::published_at).max(),
        modified,
        subjects,
        collection: outside.collection,
        accent: outside
            .topic
            .as_ref()
            .map_or(NO_TOPIC_ACCENT.to_owned(), cover_accent),
        chapters: parts.into_iter().map(chapter).collect(),
        uploads: Default::default(),
    }
}

fn chapter(post: Document) -> Chapter {
    let sources = references_from_metadata(&post.metadata)
        .into_iter()
        .map(|reference| Source {
            title: reference.title,
            url: reference.url,
            author: reference.author,
            note: reference.note,
        })
        .collect();
    Chapter {
        path: public_path(post.kind, &post.slug, &post.metadata).unwrap_or_default(),
        title: post.title,
        summary: post.summary.map(plain_summary).unwrap_or_default(),
        body_html: post.body_html,
        reading_minutes: u32::try_from(post.reading_min).unwrap_or(1),
        sources,
    }
}

const NO_TOPIC_ACCENT: &str = "#e9a171";

/// The topic's colour on the cover, which is near black in every theme.
fn cover_accent(topic: &Topic) -> String {
    let tone = match topic.tone {
        TopicTone::Acc => NO_TOPIC_ACCENT,
        TopicTone::Fnc => "#7fb9ea",
        TopicTone::Vio => "#b3a4f2",
        TopicTone::Grn => "#74cfa1",
        TopicTone::Warn => "#e3b667",
        TopicTone::Bad => "#ec8b84",
    };
    topic.color.clone().unwrap_or_else(|| tone.to_owned())
}

fn download(slug: &Slug, bytes: Bytes) -> Response {
    let headers = [
        (header::CONTENT_TYPE, "application/epub+zip".to_owned()),
        (
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"{slug}.epub\""),
        ),
    ];
    (headers, bytes).into_response()
}
