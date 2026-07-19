//! Use cases over `Document` — the branching logic behind the admin editor's
//! save/duplicate actions, extracted out of `api::admin`'s handler bodies so
//! handlers stay a thin translation from HTTP to these calls (see
//! `docs/ROADMAP.md` §13 "Known gap: full hexagonal refactor").

use uuid::Uuid;

use crate::app::ports::{ContentRepository, Renderer, RevisionRepository, RevisionSnapshot};
use crate::domain::{Document, Kind, Slug, Status};
use crate::error::AppError;

/// Fields the web edge collects from the save form. Kept separate from
/// `Document` itself: a save request's `slug`/`kind`/`status` are still raw
/// strings the caller hasn't validated yet, where `Document`'s fields are
/// already the parsed, valid domain representation.
pub struct SaveDocumentInput {
    pub slug: String,
    pub kind: String,
    pub title: String,
    pub summary: String,
    pub status: String,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: serde_json::Value,
}

/// Resolves a save request into a persisted `Document`: renders the body,
/// resolves the slug (from the title when blank), preserves the existing
/// row's id on an update (see the `id` field's own comment below), and
/// snapshots the result into revision history. Takes ports as constructor
/// args so handlers inject the live `SharedContentRepo`/renderer/revision
/// repo and tests can inject fakes.
pub struct SaveDocument<'a, C, R, V> {
    content_repo: &'a C,
    renderer: &'a R,
    revision_repo: &'a V,
}

impl<'a, C, R, V> SaveDocument<'a, C, R, V>
where
    C: ContentRepository,
    R: Renderer,
    V: RevisionRepository,
{
    pub fn new(content_repo: &'a C, renderer: &'a R, revision_repo: &'a V) -> Self {
        Self {
            content_repo,
            renderer,
            revision_repo,
        }
    }

    pub async fn execute(&self, input: SaveDocumentInput) -> Result<Document, AppError> {
        let slug = if input.slug.trim().is_empty() {
            Slug::from_title(&input.title)
        } else {
            Slug::parse(input.slug.trim())
        }
        .map_err(|_| AppError::Validation("invalid slug/title".to_owned()))?;

        let status = Status::parse(&input.status).unwrap_or(Status::Draft);
        let rendered = self.renderer.render(&input.body_markdown);
        // A missing/`null` metadata payload normalizes to an empty object so the
        // column is always a JSON object rather than SQL null.
        let metadata = match input.metadata {
            serde_json::Value::Null => serde_json::Value::Object(Default::default()),
            other => other,
        };
        let cover_image = input
            .cover_image
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
        // `upsert` matches by slug and never overwrites an existing row's `id` on
        // conflict — minting a fresh id unconditionally here would desync `doc.id`
        // from the row Postgres actually kept, and every downstream use of that id
        // (re-embedding's `document_id` foreign key, chiefly) would then fail on
        // every save of an already-existing document, not just the first one.
        let id = match self.content_repo.get_by_slug(&slug).await? {
            Some(existing) => existing.id,
            None => Uuid::now_v7(),
        };
        let doc = Document {
            id,
            slug: slug.as_str().to_owned(),
            kind: Kind::parse(&input.kind).unwrap_or(Kind::Post),
            title: input.title,
            summary: (!input.summary.trim().is_empty()).then_some(input.summary),
            body_markdown: input.body_markdown,
            body_html: rendered.html,
            reading_min: rendered.reading_min,
            status,
            cover_image,
            metadata,
            published_at: match status {
                Status::Published => Some(time::OffsetDateTime::now_utc()),
                Status::Draft => None,
            },
        };

        self.content_repo.upsert(&doc).await?;

        // A revision failing to write must not fail the save itself.
        let snapshot = RevisionSnapshot {
            title: &doc.title,
            summary: doc.summary.as_deref(),
            body_markdown: &doc.body_markdown,
            cover_image: doc.cover_image.as_deref(),
            status: doc.status.as_str(),
            metadata: &doc.metadata,
        };
        if let Err(err) = self.revision_repo.insert(&doc.slug, &snapshot).await {
            tracing::warn!(error = %err, slug = %doc.slug, "failed to snapshot revision");
        }

        Ok(doc)
    }
}

/// Clones a document as a new draft with a unique `-copy` slug — the
/// collision-probing loop and reset-to-draft rule live here, not in the handler.
pub struct DuplicateDocument<'a, C, R> {
    content_repo: &'a C,
    renderer: &'a R,
}

impl<'a, C, R> DuplicateDocument<'a, C, R>
where
    C: ContentRepository,
    R: Renderer,
{
    pub fn new(content_repo: &'a C, renderer: &'a R) -> Self {
        Self {
            content_repo,
            renderer,
        }
    }

    /// `None` when `source_slug` doesn't exist (or isn't even a well-formed
    /// slug) — distinct from an error, so the caller can answer 404 rather
    /// than a generic failure.
    pub async fn execute(&self, source_slug: &str) -> Result<Option<Document>, AppError> {
        let Ok(source_slug) = Slug::parse(source_slug) else {
            return Ok(None);
        };
        let Some(source) = self.content_repo.get_by_slug(&source_slug).await? else {
            return Ok(None);
        };

        let base = format!("{}-copy", source.slug);
        let mut candidate = base.clone();
        let mut n = 2u32;
        while self
            .content_repo
            .get_by_slug(&Slug::parse(&candidate).expect("generated candidate slug is valid"))
            .await?
            .is_some()
        {
            candidate = format!("{base}-{n}");
            n += 1;
        }

        let rendered = self.renderer.render(&source.body_markdown);
        let doc = Document {
            id: Uuid::now_v7(),
            slug: candidate,
            kind: source.kind,
            title: format!("{} (copy)", source.title),
            summary: source.summary,
            body_markdown: source.body_markdown,
            body_html: rendered.html,
            reading_min: rendered.reading_min,
            status: Status::Draft,
            cover_image: source.cover_image,
            metadata: source.metadata,
            published_at: None,
        };

        self.content_repo.upsert(&doc).await?;
        Ok(Some(doc))
    }
}
