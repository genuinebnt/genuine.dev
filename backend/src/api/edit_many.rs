//! Changes to many documents at once: their topic, tags and email switch (Library, with posts selected), words replaced
//! across everything written (Author tools → Find and replace), and taking such a change back.
//!
//! Each document is changed on its own, with the version from before kept in its history. The answer names what each now
//! is and that version, and handing both back puts every one that was not edited since as it was.

use std::ops::Range;

use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::admin::spawn_reembed;
use crate::api::auth::AuthUser;
use crate::app::document_use_cases::{KeptChange, SaveDocument, Words};
use crate::app::ports::{ContentRepository, RevisionRepository};
use crate::domain::bulk_change::BulkChange;
use crate::domain::find_in_writing::{
    Hit, Search, parse_replacement, replaced, shown_in_line, shown_in_markdown,
};
use crate::domain::{Document, DocumentVersion, RevisionSource, Slug, Status};
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::links::{SlugIndex, load_slug_index};
use crate::infra::notifications::NotificationHub;
use crate::infra::repo::PgRevisionRepository;
use render::MarkdownRenderer;

/// More than the Library shows on a few pages; each document is rendered again, so there is an end to it.
const MOST_AT_ONCE: usize = 200;
/// Hits listed for one search. A word this common is not one to replace by looking at each place.
const MOST_HITS: usize = 500;

#[derive(Serialize)]
pub struct Changed {
    slug: String,
    title: String,
    /// The state the change left, and the version in its history from before: what taking it back needs.
    version: String,
    before: Uuid,
}

#[derive(Serialize)]
pub struct Skipped {
    slug: String,
    title: String,
    reason: &'static str,
}

#[derive(Serialize, Default)]
pub struct ManyOut {
    changed: Vec<Changed>,
    skipped: Vec<Skipped>,
}

const EDITED_SINCE: &str = "edited since";

/// The documents one request changes, saved one after the other.
struct Batch<'a> {
    pool: &'a PgPool,
    content: &'a SharedContentRepo,
    hub: &'a NotificationHub,
    source: RevisionSource,
    targets: SlugIndex,
    out: ManyOut,
}

impl<'a> Batch<'a> {
    async fn new(
        pool: &'a PgPool,
        content: &'a SharedContentRepo,
        hub: &'a NotificationHub,
        source: RevisionSource,
    ) -> Result<Self, AppError> {
        Ok(Self {
            pool,
            content,
            hub,
            source,
            targets: load_slug_index(pool).await?,
            out: ManyOut::default(),
        })
    }

    async fn document(&self, slug: &str) -> Result<Option<Document>, AppError> {
        match Slug::parse(slug) {
            Ok(slug) => self.content.get_by_slug(&slug).await,
            Err(_) => Ok(None),
        }
    }

    /// The document when it is still at `version`; one edited since is listed as skipped.
    async fn unchanged_since(
        &mut self,
        slug: &str,
        version: &str,
    ) -> Result<Option<Document>, AppError> {
        let Some(doc) = self.document(slug).await? else {
            return Ok(None);
        };
        if DocumentVersion::parse(version) != Some(DocumentVersion::of(doc.updated_at)) {
            self.out.skipped.push(Skipped {
                slug: doc.slug,
                title: doc.title,
                reason: EDITED_SINCE,
            });
            return Ok(None);
        }
        Ok(Some(doc))
    }

    async fn revise(&mut self, before: Document, words: Words) -> Result<(), AppError> {
        let renderer = MarkdownRenderer::new();
        let revisions = PgRevisionRepository::new(self.pool.clone());
        let index = PgDocumentIndexRepository::new(self.pool.clone());
        let KeptChange { doc, before } =
            SaveDocument::new(self.content.as_ref(), &renderer, &revisions, &index)
                .sourced(self.source, None)
                .revise(before, words, &self.targets)
                .await?;
        spawn_reembed(self.pool, self.hub, &doc);
        self.out.changed.push(Changed {
            slug: doc.slug,
            title: doc.title,
            version: DocumentVersion::of(doc.updated_at).to_string(),
            before,
        });
        Ok(())
    }
}

fn at_most(count: usize) -> Result<(), AppError> {
    if count > MOST_AT_ONCE {
        return Err(AppError::Validation(format!(
            "change at most {MOST_AT_ONCE} documents at a time"
        )));
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct EditManyIn {
    slugs: Vec<String>,
    change: BulkChange,
}

/// Sets a topic, adds and removes tags, or turns the publish email on or off, on every listed document that is not that
/// way yet.
pub async fn edit(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Json(input): Json<EditManyIn>,
) -> Result<Json<ManyOut>, ApiError> {
    at_most(input.slugs.len())?;
    let change = input.change.parsed().map_err(AppError::from)?;
    let mut batch = Batch::new(&pool, &content, &hub, RevisionSource::Owner).await?;
    for slug in &input.slugs {
        let Some(doc) = batch.document(slug).await? else {
            continue;
        };
        if let Some(metadata) = change.on(&doc) {
            let words = Words {
                metadata,
                ..Words::of(&doc)
            };
            batch.revise(doc, words).await?;
        }
    }
    Ok(Json(batch.out))
}

#[derive(Deserialize)]
pub struct ChangedIn {
    slug: String,
    version: String,
    before: Uuid,
}

#[derive(Deserialize)]
pub struct UndoIn {
    changed: Vec<ChangedIn>,
}

/// Puts documents back as they were before a change to many, each from its own history. One edited since keeps its edit
/// and is listed.
pub async fn undo(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Json(input): Json<UndoIn>,
) -> Result<Json<ManyOut>, ApiError> {
    at_most(input.changed.len())?;
    let revisions = PgRevisionRepository::new(pool.clone());
    let mut batch = Batch::new(&pool, &content, &hub, RevisionSource::Restore).await?;
    for change in &input.changed {
        let Some(doc) = batch.unchanged_since(&change.slug, &change.version).await? else {
            continue;
        };
        let Some(was) = revisions.get(&doc.slug, change.before).await? else {
            batch.out.skipped.push(Skipped {
                slug: doc.slug,
                title: doc.title,
                reason: "its version from before is gone",
            });
            continue;
        };
        let words = Words {
            title: was.title,
            summary: was.summary,
            body_markdown: was.body_markdown,
            cover_image: was.cover_image,
            metadata: was.metadata,
        };
        batch.revise(doc, words).await?;
    }
    Ok(Json(batch.out))
}

/// Where in a document a hit stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Part {
    Title,
    Summary,
    Text,
}

/// Every hit in one document, part by part; a hit's number is its place in this order.
struct Places {
    title: Vec<Range<usize>>,
    summary: Vec<Range<usize>>,
    text: Vec<Range<usize>>,
}

impl Places {
    fn of(doc: &Document, search: &Search) -> Self {
        Self {
            title: search.in_line(&doc.title),
            summary: search.in_line(doc.summary.as_deref().unwrap_or_default()),
            text: search.in_markdown(&doc.body_markdown),
        }
    }

    fn hits(&self, doc: &Document) -> Vec<HitOut> {
        let summary = doc.summary.as_deref().unwrap_or_default();
        [
            (Part::Title, shown_in_line(&doc.title, &self.title)),
            (Part::Summary, shown_in_line(summary, &self.summary)),
            (
                Part::Text,
                shown_in_markdown(&doc.body_markdown, &self.text),
            ),
        ]
        .into_iter()
        .flat_map(|(part, hits)| hits.into_iter().map(move |hit| HitOut { part, hit }))
        .collect()
    }

    /// The document's words with the `ticked` hits replaced.
    fn replaced(&self, doc: &Document, ticked: &[usize], with: &str) -> Words {
        let in_part = |text: &str, places: &[Range<usize>], first: usize| {
            let here: Vec<usize> = ticked
                .iter()
                .filter_map(|number| number.checked_sub(first))
                .collect();
            replaced(text, places, &here, with)
        };
        let summary_from = self.title.len();
        let text_from = summary_from + self.summary.len();
        Words {
            title: in_part(&doc.title, &self.title, 0),
            summary: doc
                .summary
                .as_deref()
                .map(|summary| in_part(summary, &self.summary, summary_from)),
            body_markdown: in_part(&doc.body_markdown, &self.text, text_from),
            ..Words::of(doc)
        }
    }
}

#[derive(Serialize)]
struct HitOut {
    part: Part,
    #[serde(flatten)]
    hit: Hit,
}

#[derive(Serialize)]
struct FoundIn {
    slug: String,
    title: String,
    kind: &'static str,
    status: &'static str,
    /// The state searched; a replacement in a document edited since is refused.
    version: String,
    hits: Vec<HitOut>,
}

#[derive(Serialize)]
pub struct Found {
    documents: Vec<FoundIn>,
    /// Whether there were more hits than are listed.
    more: bool,
}

#[derive(Deserialize)]
pub struct FindIn {
    #[serde(flatten)]
    search: Search,
    #[serde(default)]
    drafts: bool,
}

/// Every place the words stand in what is written, live documents first.
pub async fn find(
    _user: AuthUser,
    State(content): State<SharedContentRepo>,
    Json(input): Json<FindIn>,
) -> Result<Json<Found>, ApiError> {
    let search = input.search.parsed().map_err(AppError::from)?;
    let mut all = content.list_all().await?;
    all.retain(|doc| input.drafts || doc.status() == Status::Published);
    all.sort_by_key(|doc| doc.status() != Status::Published);
    let mut found = Found {
        documents: Vec::new(),
        more: false,
    };
    let mut left = MOST_HITS;
    for doc in &all {
        let mut hits = Places::of(doc, &search).hits(doc);
        if hits.is_empty() {
            continue;
        }
        if hits.len() > left {
            hits.truncate(left);
            found.more = true;
        }
        left -= hits.len();
        if !hits.is_empty() {
            found.documents.push(FoundIn {
                slug: doc.slug.clone(),
                title: doc.title.clone(),
                kind: doc.kind.as_str(),
                status: doc.status().as_str(),
                version: DocumentVersion::of(doc.updated_at).to_string(),
                hits,
            });
        }
    }
    Ok(Json(found))
}

#[derive(Deserialize)]
pub struct TickedIn {
    slug: String,
    version: String,
    /// The numbers of the hits to replace, as the search listed them.
    hits: Vec<usize>,
}

#[derive(Deserialize)]
pub struct ReplaceIn {
    #[serde(flatten)]
    search: Search,
    with: String,
    documents: Vec<TickedIn>,
}

/// Replaces the ticked hits. A document edited since the search is left alone and listed.
pub async fn replace(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Json(input): Json<ReplaceIn>,
) -> Result<Json<ManyOut>, ApiError> {
    at_most(input.documents.len())?;
    let search = input.search.parsed().map_err(AppError::from)?;
    let with = parse_replacement(&input.with).map_err(AppError::from)?;
    let mut batch = Batch::new(&pool, &content, &hub, RevisionSource::Owner).await?;
    for ticked in input.documents.iter().filter(|doc| !doc.hits.is_empty()) {
        let Some(doc) = batch.unchanged_since(&ticked.slug, &ticked.version).await? else {
            continue;
        };
        let words = Places::of(&doc, &search).replaced(&doc, &ticked.hits, &with);
        if words.title.trim().is_empty() {
            batch.out.skipped.push(Skipped {
                slug: doc.slug,
                title: doc.title,
                reason: "it would be left without a title",
            });
            continue;
        }
        batch.revise(doc, words).await?;
    }
    Ok(Json(batch.out))
}
