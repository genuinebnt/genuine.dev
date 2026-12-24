//! Use cases over `Document` — the branching logic behind the admin editor's
//! save/duplicate actions, extracted out of `api::admin`'s handler bodies so
//! handlers stay a thin translation from HTTP to these calls (see
//! `docs/ROADMAP.md` §13 "Known gap: full hexagonal refactor").

use uuid::Uuid;

use render::{LinkTarget, LinkTargets, Rendered, Renderer};

use base64::Engine;
use base64::prelude::BASE64_STANDARD;

use crate::app::ports::{
    ChangeNote, ContentRepository, DocumentIndexRepository, MediaRepository, RevisionRepository,
    RevisionSnapshot, StorageBackend,
};
use crate::cpu;
use crate::domain::metadata_registry::IMPORTED;
use crate::domain::{
    Document, DocumentVersion, DrawnCover, DueDate, ImportCounts, ImportedDraft, Kind, Lifecycle,
    NotebookFigure, RevisionAuthor, RevisionSource, SeriesPlacement, Slug, SocialCard, Status,
    count_blocks, normalize_references, public_path,
};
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
    /// When to publish; read only when `status` is `scheduled`.
    pub scheduled_at: Option<time::OffsetDateTime>,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub series: Option<SeriesInput>,
    pub metadata: serde_json::Value,
}

/// The saved document, and whether this save is the one that took it live
/// (subscribers hear about a post once, not on every later edit).
#[derive(Debug)]
pub struct SavedDocument {
    pub doc: Document,
    pub went_live: bool,
    /// The revision this save wrote; `None` when the text was the same as the last one or the revision could not be written.
    pub revision: Option<Uuid>,
}

/// The parts of a document a change to many at once may touch.
pub struct Words {
    pub title: String,
    pub summary: Option<String>,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: serde_json::Value,
}

impl Words {
    pub fn of(doc: &Document) -> Self {
        Self {
            title: doc.title.clone(),
            summary: doc.summary.clone(),
            body_markdown: doc.body_markdown.clone(),
            cover_image: doc.cover_image.clone(),
            metadata: doc.metadata.clone(),
        }
    }
}

/// A document changed by [`SaveDocument::revise`], and the version in its history from before.
#[derive(Debug)]
pub struct KeptChange {
    pub doc: Document,
    pub before: Uuid,
}

/// The series a save puts the document in, as the editor names it.
pub struct SeriesInput {
    pub name: String,
    pub part: i32,
    pub label: Option<String>,
}

/// Resolves a save request into a persisted `Document`: renders the body,
/// resolves the slug (from the title when blank), preserves the existing
/// row's id on an update (see the `id` field's own comment below), and
/// snapshots the result into revision history. Takes ports as constructor
/// args so handlers inject the live `SharedContentRepo`/renderer/revision
/// repo and tests can inject fakes.
/// The assistant's journal row for a save: written down before the save, or described from the document the save builds
/// (a draft the assistant makes, whose slug and fields only the save settles).
pub enum NoteSource<'a> {
    Fixed(ChangeNote),
    Built(Box<dyn Fn(&Document) -> ChangeNote + Send + Sync + 'a>),
}

impl NoteSource<'_> {
    fn for_document(&self, doc: &Document) -> ChangeNote {
        match self {
            NoteSource::Fixed(note) => note.clone(),
            NoteSource::Built(describe) => describe(doc),
        }
    }
}

pub struct SaveDocument<'a, C, R, V, L> {
    content_repo: &'a C,
    renderer: &'a R,
    revision_repo: &'a V,
    link_repo: &'a L,
    author: RevisionAuthor,
    source: RevisionSource,
    run_id: Option<Uuid>,
    expected_version: Option<DocumentVersion>,
    note: Option<NoteSource<'a>>,
}

impl<'a, C, R, V, L> SaveDocument<'a, C, R, V, L>
where
    C: ContentRepository,
    R: Renderer,
    V: RevisionRepository,
    L: DocumentIndexRepository,
{
    pub fn new(
        content_repo: &'a C,
        renderer: &'a R,
        revision_repo: &'a V,
        link_repo: &'a L,
    ) -> Self {
        Self {
            content_repo,
            renderer,
            revision_repo,
            link_repo,
            author: RevisionAuthor::You,
            source: RevisionSource::Owner,
            run_id: None,
            expected_version: None,
            note: None,
        }
    }

    /// Writes `note` (the assistant's journal row for this change) in the same transaction as the document, so a save
    /// the journal could not record is not made at all.
    pub fn noting(mut self, note: Option<ChangeNote>) -> Self {
        self.note = note.map(NoteSource::Fixed);
        self
    }

    /// [`Self::noting`] for a row that describes the document this save builds.
    pub fn noting_built(
        mut self,
        describe: impl Fn(&Document) -> ChangeNote + Send + Sync + 'a,
    ) -> Self {
        self.note = Some(NoteSource::Built(Box::new(describe)));
        self
    }

    /// Refuses the save with `AppError::EditedElsewhere` when the stored document is no longer at
    /// `version`, the state the editor or the assistant read. `None` saves without the check (new
    /// documents, imports).
    pub fn expecting_version(mut self, version: Option<DocumentVersion>) -> Self {
        self.expected_version = version;
        self
    }

    /// Marks the revision this save writes as made by someone other than the author.
    pub fn authored_by(mut self, author: RevisionAuthor) -> Self {
        self.author = author;
        self
    }

    /// Says how the revision this save writes came to be, and for the assistant which run. An agent's save is the
    /// assistant's work in History too.
    pub fn sourced(mut self, source: RevisionSource, run_id: Option<Uuid>) -> Self {
        self.source = source;
        self.run_id = run_id;
        if source == RevisionSource::Agent {
            self.author = RevisionAuthor::Assistant;
        }
        self
    }

    /// `targets` is the corpus as it stands *before* this save — the document
    /// being saved is added to it here, so a page that links to itself, or a
    /// referrer repaired below, resolves against the row that's about to exist.
    pub async fn execute(
        &self,
        input: SaveDocumentInput,
        targets: &dyn LinkTargets,
    ) -> Result<SavedDocument, AppError> {
        let slug = if input.slug.trim().is_empty() {
            Slug::from_title(&input.title)
        } else {
            Slug::parse(input.slug.trim())
        }
        .map_err(|_| AppError::Validation("invalid slug/title".to_owned()))?;

        let existing = self.content_repo.get_by_slug(&slug).await?;
        if let (Some(expected), Some(stored)) = (self.expected_version, existing.as_ref()) {
            let current = DocumentVersion::of(stored.updated_at);
            if current != expected {
                return Err(AppError::EditedElsewhere { current });
            }
        }

        let requested = Status::parse(&input.status).unwrap_or(Status::Draft);
        let kind = Kind::parse(&input.kind).unwrap_or(Kind::Post);
        // A missing/`null` metadata payload normalizes to an empty object so the
        // column is always a JSON object rather than SQL null.
        let mut metadata = match input.metadata {
            serde_json::Value::Null => serde_json::Value::Object(Default::default()),
            other => other,
        };
        normalize_references(&mut metadata)?;

        let series = input
            .series
            .filter(|series| !series.name.trim().is_empty())
            .map(|series| {
                let slug = Slug::from_title(&series.name).map_err(|_| {
                    AppError::Validation("series name needs a letter or digit".to_owned())
                })?;
                Ok::<_, AppError>(SeriesPlacement {
                    slug: slug.as_str().to_owned(),
                    name: series.name.trim().to_owned(),
                    part: series.part.max(1),
                    label: series
                        .label
                        .map(|label| label.trim().to_owned())
                        .filter(|label| !label.is_empty()),
                })
            })
            .transpose()?;

        let targets = TargetsPlusPendingSave {
            base: targets,
            slug: slug.as_str(),
            target: public_path(kind, slug.as_str(), &metadata).map(|href| LinkTarget {
                href,
                title: input.title.clone(),
            }),
        };
        let rendered = cpu::in_place(|| self.renderer.render(&input.body_markdown, &targets));

        let cover_image = input
            .cover_image
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
        // `upsert` matches by slug and never overwrites an existing row's `id` on
        // conflict — minting a fresh id unconditionally here would desync `doc.id`
        // from the row Postgres actually kept, and every downstream use of that id
        // (re-embedding's `document_id` foreign key, chiefly) would then fail on
        // every save of an already-existing document, not just the first one.
        let now = time::OffsetDateTime::now_utc();
        let lifecycle = Lifecycle::transition(
            existing.as_ref().map(|doc| doc.lifecycle),
            requested,
            input.scheduled_at,
            now,
        )?;
        let went_live = lifecycle.went_live_from(existing.as_ref().map(|doc| doc.lifecycle));
        // A run pins the version it started from, so that version has to be in history first. One last changed outside this
        // save (or older than revisions) is not; one that is there already writes nothing.
        if let (Some(_), Some(before)) = (self.run_id, existing.as_ref()) {
            self.snapshot(before, RevisionAuthor::You, RevisionSource::Owner, None)
                .await;
        }
        let is_new = existing.is_none();
        let id = existing.map_or_else(Uuid::now_v7, |existing| existing.id);
        let doc = Document {
            id,
            slug: slug.as_str().to_owned(),
            kind,
            title: input.title,
            summary: (!input.summary.trim().is_empty()).then_some(input.summary),
            body_markdown: input.body_markdown,
            body_html: rendered.html.clone(),
            reading_min: rendered.reading_min,
            lifecycle,
            cover_image,
            series,
            metadata,
            updated_at: now,
        };

        let (doc, revision) = self.persist(doc, &rendered).await?;

        if is_new {
            self.repair_referrers(&doc, &targets).await;
        }

        Ok(SavedDocument {
            doc,
            went_live,
            revision,
        })
    }

    /// Writes a change of `before`'s words or metadata, everything else as it is: its place in a series, its address and
    /// its state. The text as it was is in history first, and the answer names that version, so the change can be taken
    /// back ([`KeptChange`]).
    pub async fn revise(
        &self,
        before: Document,
        words: Words,
        targets: &dyn LinkTargets,
    ) -> Result<KeptChange, AppError> {
        self.snapshot(&before, RevisionAuthor::You, RevisionSource::Owner, None)
            .await;
        let kept = self
            .revision_repo
            .latest(&before.slug)
            .await?
            .ok_or_else(|| {
                AppError::Validation("the version from before could not be kept".to_owned())
            })?;
        let mut metadata = words.metadata;
        normalize_references(&mut metadata)?;
        let rendered = cpu::in_place(|| self.renderer.render(&words.body_markdown, targets));
        let doc = Document {
            title: words.title,
            summary: words.summary,
            body_markdown: words.body_markdown,
            body_html: rendered.html.clone(),
            reading_min: rendered.reading_min,
            cover_image: words.cover_image,
            metadata,
            updated_at: time::OffsetDateTime::now_utc(),
            ..before
        };
        let (doc, _) = self.persist(doc, &rendered).await?;
        Ok(KeptChange { doc, before: kept })
    }

    /// Stores `doc`, what it links to and shows, and its version in history. Returns it with the save time the database
    /// gave it.
    async fn persist(
        &self,
        doc: Document,
        rendered: &Rendered,
    ) -> Result<(Document, Option<Uuid>), AppError> {
        let note = self.note.as_ref().map(|source| source.for_document(&doc));
        match (self.expected_version, &note) {
            (Some(expected), note) => {
                self.content_repo
                    .upsert_expecting(&doc, expected, note.as_ref())
                    .await?;
            }
            (None, Some(note)) => self.content_repo.upsert_noted(&doc, note).await?,
            (None, None) => self.content_repo.upsert(&doc).await?,
        }
        let slug = Slug::parse(&doc.slug)
            .map_err(|_| AppError::Validation("invalid slug/title".to_owned()))?;
        // The row's own save time (the database stamps it), so the version handed back is the one
        // the next save is compared against.
        let doc = match self.content_repo.get_by_slug(&slug).await? {
            Some(stored) => Document {
                updated_at: stored.updated_at,
                ..doc
            },
            None => doc,
        };
        self.link_repo
            .replace_outgoing(doc.id, &rendered.links)
            .await?;
        self.link_repo
            .replace_code_blocks(doc.id, &rendered.code_blocks)
            .await?;
        self.link_repo
            .replace_claims(doc.id, &render::claims::extract(&doc.body_markdown))
            .await?;

        let revision = self
            .snapshot(&doc, self.author, self.source, self.run_id)
            .await;
        Ok((doc, revision))
    }

    /// Records `doc` in its history. A revision failing to write must not fail the save itself.
    async fn snapshot(
        &self,
        doc: &Document,
        author: RevisionAuthor,
        source: RevisionSource,
        run_id: Option<Uuid>,
    ) -> Option<Uuid> {
        let snapshot = RevisionSnapshot {
            title: &doc.title,
            summary: doc.summary.as_deref(),
            body_markdown: &doc.body_markdown,
            cover_image: doc.cover_image.as_deref(),
            status: doc.status().as_str(),
            metadata: &doc.metadata,
            author,
            source,
            run_id,
        };
        match self.revision_repo.insert(&doc.slug, &snapshot).await {
            Ok(revision) => revision,
            Err(err) => {
                tracing::warn!(error = %err, slug = %doc.slug, "failed to snapshot revision");
                None
            }
        }
    }

    /// Re-renders the documents that already link to `doc`'s slug.
    ///
    /// `body_html` is rendered once at save time, so a page that linked here
    /// before this slug existed has an unresolved stub baked into its stored
    /// HTML. Creating the slug is the only moment those become resolvable —
    /// and the only moment this runs, since a later save of the same document
    /// changes nothing about whether its slug resolves. Best-effort: a stub
    /// that survives until its referrer is next edited is cosmetic, and not
    /// worth failing the author's save over.
    async fn repair_referrers(&self, doc: &Document, targets: &dyn LinkTargets) {
        let referrers = match self.link_repo.slugs_linking_to(&doc.slug).await {
            Ok(referrers) => referrers,
            Err(err) => {
                tracing::warn!(error = %err, slug = %doc.slug, "failed to list referrers");
                return;
            }
        };

        for referrer_slug in referrers {
            if referrer_slug == doc.slug {
                continue;
            }
            let Ok(parsed) = Slug::parse(&referrer_slug) else {
                continue;
            };
            match self.content_repo.get_by_slug(&parsed).await {
                Ok(Some(mut referrer)) => {
                    let rendered =
                        cpu::in_place(|| self.renderer.render(&referrer.body_markdown, targets));
                    referrer.body_html = rendered.html;
                    if let Err(err) = self.content_repo.upsert(&referrer).await {
                        tracing::warn!(error = %err, slug = %referrer_slug, "failed to re-render referrer");
                    }
                }
                Ok(None) => {}
                Err(err) => {
                    tracing::warn!(error = %err, slug = %referrer_slug, "failed to load referrer");
                }
            }
        }
    }
}

/// The corpus plus the document currently being saved.
///
/// The caller builds its `LinkTargets` from what's in the database, which by
/// definition doesn't yet include a document being created. Without this, a
/// new page's link to itself renders as a stub, and — more visibly — the
/// referrers repaired in `repair_referrers` would re-render against a corpus
/// still missing the very document whose creation triggered the repair.
struct TargetsPlusPendingSave<'a> {
    base: &'a dyn LinkTargets,
    slug: &'a str,
    /// `None` when the document has no public path (an unfiled wiki chapter),
    /// in which case links to it correctly stay unresolved.
    target: Option<LinkTarget>,
}

impl LinkTargets for TargetsPlusPendingSave<'_> {
    fn resolve(&self, slug: &str) -> Option<LinkTarget> {
        if slug == self.slug {
            return self.target.as_ref().map(|target| LinkTarget {
                href: target.href.clone(),
                title: target.title.clone(),
            });
        }
        self.base.resolve(slug)
    }
}

/// Clones a document as a new draft with a unique `-copy` slug — the
/// collision-probing loop and reset-to-draft rule live here, not in the handler.
pub struct DuplicateDocument<'a, C, R> {
    content_repo: &'a C,
    renderer: &'a R,
    note: Option<NoteSource<'a>>,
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
            note: None,
        }
    }

    /// Writes the assistant's journal row, described from the copy this makes, in the same transaction as the copy.
    pub fn noting_built(
        mut self,
        describe: impl Fn(&Document) -> ChangeNote + Send + Sync + 'a,
    ) -> Self {
        self.note = Some(NoteSource::Built(Box::new(describe)));
        self
    }

    /// `None` when `source_slug` doesn't exist (or isn't even a well-formed
    /// slug) — distinct from an error, so the caller can answer 404 rather
    /// than a generic failure.
    pub async fn execute(
        &self,
        source_slug: &str,
        targets: &dyn LinkTargets,
    ) -> Result<Option<Document>, AppError> {
        let Ok(source_slug) = Slug::parse(source_slug) else {
            return Ok(None);
        };
        let Some(source) = self.content_repo.get_by_slug(&source_slug).await? else {
            return Ok(None);
        };

        let slug = free_slug(self.content_repo, &format!("{}-copy", source.slug)).await?;
        let rendered = cpu::in_place(|| self.renderer.render(&source.body_markdown, targets));
        let doc = Document {
            id: Uuid::now_v7(),
            slug: slug.as_str().to_owned(),
            kind: source.kind,
            title: format!("{} (copy)", source.title),
            summary: source.summary,
            body_markdown: source.body_markdown,
            body_html: rendered.html,
            reading_min: rendered.reading_min,
            lifecycle: Lifecycle::Draft,
            cover_image: source.cover_image,
            // A copy at the source's part would push the original down; the
            // author places the copy when it's ready.
            series: None,
            metadata: source.metadata,
            updated_at: time::OffsetDateTime::now_utc(),
        };

        match &self.note {
            Some(source) => {
                let note = source.for_document(&doc);
                self.content_repo.upsert_noted(&doc, &note).await?;
            }
            None => self.content_repo.upsert(&doc).await?,
        }
        Ok(Some(doc))
    }
}

/// A notebook's figure may not be larger than an image the owner uploads by hand.
const MAX_FIGURE_BYTES: usize = 5 * 1024 * 1024;

/// What an import made: the new draft, and the block counts its toast reports.
#[derive(Debug)]
pub struct ImportedDocument {
    pub doc: Document,
    pub counts: ImportCounts,
}

/// Saves an [`ImportedDraft`] as a new draft post: stores the notebook's figures and
/// points the body at them, picks a slug no document has, and files the topic and tags
/// in the metadata the document panel reads.
pub struct ImportDraft<'a, C, R, V, L, S, M> {
    save: SaveDocument<'a, C, R, V, L>,
    content_repo: &'a C,
    storage: &'a S,
    media: &'a M,
}

impl<'a, C, R, V, L, S, M> ImportDraft<'a, C, R, V, L, S, M>
where
    C: ContentRepository,
    R: Renderer,
    V: RevisionRepository,
    L: DocumentIndexRepository,
    S: StorageBackend,
    M: MediaRepository,
{
    pub fn new(save: SaveDocument<'a, C, R, V, L>, storage: &'a S, media: &'a M) -> Self {
        Self {
            content_repo: save.content_repo,
            save,
            storage,
            media,
        }
    }

    pub async fn execute(
        &self,
        draft: ImportedDraft,
        targets: &dyn LinkTargets,
    ) -> Result<ImportedDocument, AppError> {
        let mut body = draft.body;
        for figure in &draft.figures {
            let url = self.store_figure(figure).await?;
            body = body.replace(&format!("({})", figure.placeholder), &format!("({url})"));
        }
        let counts = count_blocks(&body);

        let base = Slug::from_title(&draft.title)
            .map_or_else(|_| "imported".to_owned(), |slug| slug.as_str().to_owned());
        let slug = free_slug(self.content_repo, &base).await?;
        let mut metadata = serde_json::Map::new();
        metadata.insert(IMPORTED.to_owned(), true.into());
        if let Some(topic) = draft.topic {
            metadata.insert("topic".to_owned(), topic.into());
        }
        if !draft.tags.is_empty() {
            metadata.insert("tags".to_owned(), draft.tags.into());
        }

        let saved = self
            .save
            .execute(
                SaveDocumentInput {
                    slug: slug.as_str().to_owned(),
                    kind: Kind::Post.as_str().to_owned(),
                    title: draft.title,
                    summary: draft.summary.unwrap_or_default(),
                    status: Status::Draft.as_str().to_owned(),
                    scheduled_at: None,
                    body_markdown: body,
                    cover_image: None,
                    series: None,
                    metadata: serde_json::Value::Object(metadata),
                },
                targets,
            )
            .await?;
        Ok(ImportedDocument {
            doc: saved.doc,
            counts,
        })
    }

    /// Stores one figure and records it in the media library, so it can be found and
    /// reused like any image the owner uploaded.
    async fn store_figure(&self, figure: &NotebookFigure) -> Result<String, AppError> {
        let bytes = BASE64_STANDARD
            .decode(&figure.png_base64)
            .ok()
            .filter(|bytes| bytes.starts_with(PNG_SIGNATURE))
            .ok_or_else(|| {
                AppError::Validation(format!("{} is not a readable PNG", figure.placeholder))
            })?;
        if bytes.len() > MAX_FIGURE_BYTES {
            return Err(AppError::Validation(format!(
                "{} is larger than 5MB",
                figure.placeholder
            )));
        }
        let url = self.storage.put(&bytes, "png").await?;
        self.media
            .insert(
                &url,
                &format!("{}.png", figure.placeholder),
                "image/png",
                bytes.len() as i64,
            )
            .await?;
        Ok(url)
    }
}

const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

/// The first of `base`, `base-2`, `base-3`… that no document has yet, for the
/// drafts a duplicate or an import creates beside what already exists.
async fn free_slug<C: ContentRepository>(content_repo: &C, base: &str) -> Result<Slug, AppError> {
    let invalid = |_| AppError::Validation(format!("invalid slug {base:?}"));
    let mut candidate = Slug::parse(base).map_err(invalid)?;
    let mut n = 2u32;
    while content_repo.get_by_slug(&candidate).await?.is_some() {
        candidate = Slug::parse(&format!("{base}-{n}")).map_err(invalid)?;
        n += 1;
    }
    Ok(candidate)
}

/// Stores a document the way its use case asks: with the assistant's journal row in the same transaction when there is one.
async fn store<C: ContentRepository>(
    repo: &C,
    doc: &Document,
    note: Option<&ChangeNote>,
) -> Result<(), AppError> {
    match note {
        Some(note) => repo.upsert_noted(doc, note).await,
        None => repo.upsert(doc).await,
    }
}

/// Sets one key of a stored document's metadata, or takes it away, and leaves the rest as it is. `None` when no document has
/// this slug.
async fn store_metadata_field<C: ContentRepository>(
    repo: &C,
    slug: &Slug,
    (key, value): (&str, Option<serde_json::Value>),
    note: Option<&ChangeNote>,
    now: time::OffsetDateTime,
) -> Result<Option<()>, AppError> {
    let Some(mut doc) = repo.get_by_slug(slug).await? else {
        return Ok(None);
    };
    if !doc.metadata.is_object() {
        doc.metadata = serde_json::json!({});
    }
    if let Some(fields) = doc.metadata.as_object_mut() {
        match value {
            Some(value) => fields.insert(key.to_owned(), value),
            None => fields.remove(key),
        };
    }
    doc.updated_at = now;
    store(repo, &doc, note).await?;
    Ok(Some(()))
}

/// Moves a document through its lifecycle without touching its content: the
/// Library's and Calendar's publish, schedule, reschedule and unpublish.
pub struct ChangeLifecycle<'a, C> {
    content_repo: &'a C,
    note: Option<ChangeNote>,
}

impl<'a, C: ContentRepository> ChangeLifecycle<'a, C> {
    pub fn new(content_repo: &'a C) -> Self {
        Self {
            content_repo,
            note: None,
        }
    }

    /// Writes `note` (the assistant's journal row) in the same transaction as the document.
    pub fn noting(mut self, note: Option<ChangeNote>) -> Self {
        self.note = note;
        self
    }

    /// `None` when no document has this slug.
    pub async fn execute(
        &self,
        slug: &Slug,
        requested: Status,
        scheduled_at: Option<time::OffsetDateTime>,
        now: time::OffsetDateTime,
    ) -> Result<Option<SavedDocument>, AppError> {
        let Some(mut doc) = self.content_repo.get_by_slug(slug).await? else {
            return Ok(None);
        };
        let before = doc.lifecycle;
        doc.lifecycle = Lifecycle::transition(Some(before), requested, scheduled_at, now)?;
        doc.updated_at = now;
        store(self.content_repo, &doc, self.note.as_ref()).await?;
        let went_live = doc.lifecycle.went_live_from(Some(before));
        Ok(Some(SavedDocument {
            doc,
            went_live,
            revision: None,
        }))
    }

    /// Undoes moving a published document away: it is live again since `published_at`, as it was, and nobody is told of
    /// a new post. `None` when no document has this slug.
    pub async fn back_to_published(
        &self,
        slug: &Slug,
        published_at: time::OffsetDateTime,
        now: time::OffsetDateTime,
    ) -> Result<Option<SavedDocument>, AppError> {
        let Some(mut doc) = self.content_repo.get_by_slug(slug).await? else {
            return Ok(None);
        };
        doc.lifecycle = Lifecycle::back_to_published(published_at, now)?;
        doc.updated_at = now;
        self.content_repo.put_back(&doc, self.note.as_ref()).await?;
        Ok(Some(SavedDocument {
            doc,
            went_live: false,
            revision: None,
        }))
    }
}

/// Sets a post's social card (`metadata.social`), leaving the rest of it as it is.
pub struct SetSocialCard<'a, C> {
    content_repo: &'a C,
    note: Option<ChangeNote>,
}

impl<'a, C: ContentRepository> SetSocialCard<'a, C> {
    pub fn new(content_repo: &'a C) -> Self {
        Self {
            content_repo,
            note: None,
        }
    }

    /// Writes `note` (the assistant's journal row) in the same transaction as the document.
    pub fn noting(mut self, note: Option<ChangeNote>) -> Self {
        self.note = note;
        self
    }

    /// `None` when no document has this slug.
    pub async fn execute(
        &self,
        slug: &Slug,
        card: SocialCard,
        now: time::OffsetDateTime,
    ) -> Result<Option<SocialCard>, AppError> {
        let card = card.normalized()?;
        let value = serde_json::to_value(&card)
            .map_err(|err| AppError::Validation(format!("social card: {err}")))?;
        let field = (SocialCard::METADATA_KEY, Some(value));
        let stored =
            store_metadata_field(self.content_repo, slug, field, self.note.as_ref(), now).await?;
        Ok(stored.map(|()| card))
    }
}

/// Sets or clears a draft's due date (`metadata.due`), leaving the rest of its metadata as it is.
pub struct SetDueDate<'a, C> {
    content_repo: &'a C,
    note: Option<ChangeNote>,
}

impl<'a, C: ContentRepository> SetDueDate<'a, C> {
    pub fn new(content_repo: &'a C) -> Self {
        Self {
            content_repo,
            note: None,
        }
    }

    /// Writes `note` (the assistant's journal row) in the same transaction as the document.
    pub fn noting(mut self, note: Option<ChangeNote>) -> Self {
        self.note = note;
        self
    }

    /// `due` is `YYYY-MM-DD`, or `None` to clear it. The result is `None` when no document has
    /// this slug.
    pub async fn execute(
        &self,
        slug: &Slug,
        due: Option<&str>,
        now: time::OffsetDateTime,
    ) -> Result<Option<()>, AppError> {
        let due = due.map(DueDate::parse).transpose()?;
        let field = (DueDate::METADATA_KEY, due.map(DueDate::to_metadata_value));
        store_metadata_field(self.content_repo, slug, field, self.note.as_ref(), now).await
    }
}

/// Sets the drawing of a post's cover (`metadata.cover`), or takes the author's choice away so the site picks one again. The
/// result is `None` when no document has this slug.
pub async fn set_drawn_cover<C: ContentRepository>(
    repo: &C,
    slug: &Slug,
    cover: Option<DrawnCover>,
    now: time::OffsetDateTime,
) -> Result<Option<()>, AppError> {
    let value = cover
        .map(DrawnCover::checked)
        .transpose()?
        .map(serde_json::to_value)
        .transpose()
        .map_err(|err| AppError::Validation(format!("cover: {err}")))?;
    store_metadata_field(repo, slug, (DrawnCover::METADATA_KEY, value), None, now).await
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;
    use render::{CodeBlock, NoLinkTargets, Rendered, WikiLinkRef};

    use crate::app::ports::{DueScheduledPost, IndexedClaim, Listing, Revision};

    struct FakeContentRepo {
        docs: Mutex<Vec<Document>>,
    }

    impl FakeContentRepo {
        fn new(docs: Vec<Document>) -> Self {
            Self {
                docs: Mutex::new(docs),
            }
        }
    }

    impl ContentRepository for FakeContentRepo {
        async fn create(&self, doc: &Document) -> Result<(), AppError> {
            self.docs.lock().unwrap().push(doc.clone());
            Ok(())
        }

        async fn upsert(&self, doc: &Document) -> Result<(), AppError> {
            let mut docs = self.docs.lock().unwrap();
            docs.retain(|d| d.slug != doc.slug);
            docs.push(doc.clone());
            Ok(())
        }

        async fn upsert_expecting(
            &self,
            doc: &Document,
            _expected: crate::domain::DocumentVersion,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn upsert_noted(
            &self,
            doc: &Document,
            _note: &crate::app::ports::ChangeNote,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn put_back(
            &self,
            doc: &Document,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<(), AppError> {
            self.upsert(doc).await
        }

        async fn move_to_trash(
            &self,
            slug: &Slug,
            _note: Option<&crate::app::ports::ChangeNote>,
        ) -> Result<Option<Uuid>, AppError> {
            self.delete(slug).await.map(|()| None)
        }

        async fn delete(&self, slug: &Slug) -> Result<(), AppError> {
            self.docs
                .lock()
                .unwrap()
                .retain(|d| d.slug != slug.as_str());
            Ok(())
        }

        async fn list_all(&self) -> Result<Vec<Document>, AppError> {
            Ok(self.docs.lock().unwrap().clone())
        }

        async fn get_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
            Ok(self
                .docs
                .lock()
                .unwrap()
                .iter()
                .find(|d| d.slug == slug.as_str())
                .cloned())
        }

        async fn get_published_by_slug(&self, slug: &Slug) -> Result<Option<Document>, AppError> {
            self.get_by_slug(slug).await
        }

        async fn list_published_posts(&self) -> Result<Listing, AppError> {
            Ok(self.list_all().await?.into())
        }

        async fn list_recent_published_posts(
            &self,
            _limit: i64,
        ) -> Result<Vec<Document>, AppError> {
            self.list_all().await
        }

        async fn list_published_by_kind(&self, _kind: &str) -> Result<Listing, AppError> {
            Ok(self.list_all().await?.into())
        }

        async fn search_published(&self, _query: &str) -> Result<Vec<Document>, AppError> {
            Ok(Vec::new())
        }

        async fn count(&self) -> Result<i64, AppError> {
            Ok(self.docs.lock().unwrap().len() as i64)
        }

        async fn list_due_scheduled_posts(&self) -> Result<Vec<DueScheduledPost>, AppError> {
            Ok(Vec::new())
        }
    }

    /// Echoes the input back as "rendered" HTML — good enough for use cases
    /// that only care about `Rendered`'s shape, never its actual content.
    struct FakeRenderer;

    impl Renderer for FakeRenderer {
        fn render(&self, markdown: &str, targets: &dyn LinkTargets) -> Rendered {
            // Enough of the real renderer's contract to test the use case:
            // `[[slug]]` becomes an outgoing link, resolved or not.
            let links = WIKILINK_IN_FAKE_BODY
                .captures_iter(markdown)
                .map(|slug| WikiLinkRef {
                    resolved: targets.resolve(slug).is_some(),
                    target_slug: slug.to_owned(),
                    label: slug.to_owned(),
                })
                .collect();
            Rendered {
                html: format!("<p>{markdown}</p>"),
                reading_min: 1,
                diagnostics: Vec::new(),
                links,
                code_blocks: Vec::new(),
            }
        }
    }

    /// Stand-in for comrak's wikilink parser — the fake body syntax is just
    /// `[[slug]]`, with no labels and no escaping to worry about.
    struct WikilinkScanner;

    impl WikilinkScanner {
        fn captures_iter<'a>(&self, body: &'a str) -> impl Iterator<Item = &'a str> {
            body.split("[[")
                .skip(1)
                .filter_map(|rest| rest.split_once("]]").map(|(slug, _)| slug))
        }
    }

    const WIKILINK_IN_FAKE_BODY: WikilinkScanner = WikilinkScanner;

    /// Records what was written so a test can assert on the edges, and
    /// answers the reverse lookup `repair_referrers` makes.
    #[derive(Default)]
    struct FakeLinkRepo {
        outgoing: Mutex<Vec<(Uuid, Vec<WikiLinkRef>)>>,
        referrers: Mutex<Vec<(String, String)>>,
        claims: Mutex<Vec<(Uuid, Vec<render::claims::Claim>)>>,
    }

    impl DocumentIndexRepository for FakeLinkRepo {
        async fn replace_outgoing(
            &self,
            from_document_id: Uuid,
            links: &[WikiLinkRef],
        ) -> Result<(), AppError> {
            self.outgoing
                .lock()
                .unwrap()
                .retain(|(id, _)| *id != from_document_id);
            self.outgoing
                .lock()
                .unwrap()
                .push((from_document_id, links.to_vec()));
            Ok(())
        }

        async fn replace_code_blocks(
            &self,
            _document_id: Uuid,
            _blocks: &[CodeBlock],
        ) -> Result<(), AppError> {
            Ok(())
        }

        async fn replace_claims(
            &self,
            document_id: Uuid,
            claims: &[render::claims::Claim],
        ) -> Result<(), AppError> {
            let mut stored = self.claims.lock().unwrap();
            stored.retain(|(id, _)| *id != document_id);
            stored.push((document_id, claims.to_vec()));
            Ok(())
        }

        async fn published_claims_except(
            &self,
            _own_slug: &str,
        ) -> Result<Vec<IndexedClaim>, AppError> {
            Ok(Vec::new())
        }

        async fn slugs_linking_to(&self, to_slug: &str) -> Result<Vec<String>, AppError> {
            Ok(self
                .referrers
                .lock()
                .unwrap()
                .iter()
                .filter(|(_, target)| target == to_slug)
                .map(|(from, _)| from.clone())
                .collect())
        }
    }

    /// Always succeeds; the use case treats a revision-write failure as
    /// non-fatal anyway, so no test here depends on this ever failing.
    struct FakeRevisionRepo;

    impl RevisionRepository for FakeRevisionRepo {
        async fn insert(
            &self,
            _slug: &str,
            _snapshot: &RevisionSnapshot<'_>,
        ) -> Result<Option<Uuid>, AppError> {
            Ok(None)
        }

        async fn latest(&self, _slug: &str) -> Result<Option<Uuid>, AppError> {
            Ok(None)
        }

        async fn list(&self, _slug: &str) -> Result<Vec<Revision>, AppError> {
            Ok(Vec::new())
        }

        async fn set_name(
            &self,
            _slug: &str,
            _revision_id: Uuid,
            _name: Option<&crate::domain::RevisionName>,
        ) -> Result<bool, AppError> {
            Ok(false)
        }

        async fn get(&self, _slug: &str, _revision_id: Uuid) -> Result<Option<Revision>, AppError> {
            Ok(None)
        }
    }

    fn sample_doc(slug: &str, status: Status) -> Document {
        Document {
            id: Uuid::now_v7(),
            slug: slug.to_owned(),
            kind: Kind::Post,
            title: slug.to_owned(),
            summary: None,
            body_markdown: "body".to_owned(),
            body_html: "<p>body</p>".to_owned(),
            reading_min: 1,
            lifecycle: match status {
                Status::Published => Lifecycle::Published {
                    at: time::OffsetDateTime::UNIX_EPOCH,
                },
                _ => Lifecycle::Draft,
            },
            cover_image: None,
            series: None,
            metadata: serde_json::json!({}),
            updated_at: time::OffsetDateTime::UNIX_EPOCH,
        }
    }

    fn base_input() -> SaveDocumentInput {
        SaveDocumentInput {
            slug: String::new(),
            kind: "post".to_owned(),
            title: "Hello, World!".to_owned(),
            summary: String::new(),
            status: "draft".to_owned(),
            scheduled_at: None,
            body_markdown: "some body".to_owned(),
            cover_image: None,
            series: None,
            metadata: serde_json::Value::Null,
        }
    }

    #[tokio::test]
    async fn save_with_blank_slug_derives_it_from_title() {
        let repo = FakeContentRepo::new(vec![]);
        let doc = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(base_input(), &NoLinkTargets)
        .await
        .unwrap()
        .doc;
        assert_eq!(doc.slug, "hello-world");
    }

    /// A stored draft whose last save was `minutes` ago, as another device left it.
    fn stored_draft_saved_minutes_ago(minutes: i64) -> Document {
        Document {
            updated_at: time::OffsetDateTime::now_utc() - time::Duration::minutes(minutes),
            ..sample_doc("hello-world", Status::Draft)
        }
    }

    #[tokio::test]
    async fn save_refuses_a_version_the_document_has_moved_past() {
        let stored = stored_draft_saved_minutes_ago(2);
        let current = DocumentVersion::of(stored.updated_at);
        let stale = DocumentVersion::of(stored.updated_at - time::Duration::minutes(10));
        let repo = FakeContentRepo::new(vec![stored]);
        let err = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .expecting_version(Some(stale))
        .execute(
            SaveDocumentInput {
                slug: "hello-world".to_owned(),
                ..base_input()
            },
            &NoLinkTargets,
        )
        .await
        .unwrap_err();
        assert!(matches!(err, AppError::EditedElsewhere { current: seen } if seen == current));
    }

    #[tokio::test]
    async fn a_refused_save_leaves_the_stored_document_alone() {
        let stored = stored_draft_saved_minutes_ago(2);
        let stale = DocumentVersion::of(stored.updated_at - time::Duration::minutes(10));
        let repo = FakeContentRepo::new(vec![stored.clone()]);
        let _ = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .expecting_version(Some(stale))
        .execute(
            SaveDocumentInput {
                slug: "hello-world".to_owned(),
                title: "Mine".to_owned(),
                ..base_input()
            },
            &NoLinkTargets,
        )
        .await;
        let after = repo
            .get_by_slug(&Slug::parse("hello-world").unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(after.title, stored.title);
    }

    #[tokio::test]
    async fn save_on_the_current_version_goes_through_and_returns_the_next_one() {
        let stored = stored_draft_saved_minutes_ago(2);
        let loaded = DocumentVersion::of(stored.updated_at);
        let repo = FakeContentRepo::new(vec![stored]);
        let saved = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .expecting_version(Some(loaded))
        .execute(
            SaveDocumentInput {
                slug: "hello-world".to_owned(),
                ..base_input()
            },
            &NoLinkTargets,
        )
        .await
        .unwrap();
        assert_ne!(DocumentVersion::of(saved.doc.updated_at), loaded);
    }

    #[tokio::test]
    async fn save_without_a_version_replaces_the_document_as_before() {
        let repo = FakeContentRepo::new(vec![stored_draft_saved_minutes_ago(2)]);
        let saved = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(
            SaveDocumentInput {
                slug: "hello-world".to_owned(),
                ..base_input()
            },
            &NoLinkTargets,
        )
        .await;
        assert!(saved.is_ok());
    }

    #[tokio::test]
    async fn a_version_for_a_document_that_no_longer_exists_does_not_block_the_save() {
        let repo = FakeContentRepo::new(vec![]);
        let saved = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .expecting_version(DocumentVersion::parse("1"))
        .execute(base_input(), &NoLinkTargets)
        .await;
        assert!(saved.is_ok());
    }

    #[tokio::test]
    async fn save_trims_the_series_label_and_drops_a_blank_one() {
        let repo = FakeContentRepo::new(vec![]);
        let links = FakeLinkRepo::default();
        let save = SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links);
        let in_series = |label: &str| SaveDocumentInput {
            series: Some(SeriesInput {
                name: "Lock-free".to_owned(),
                part: 1,
                label: Some(label.to_owned()),
            }),
            ..base_input()
        };

        let labelled = save
            .execute(in_series("  reclaim "), &NoLinkTargets)
            .await
            .unwrap();
        let blank = save
            .execute(in_series("   "), &NoLinkTargets)
            .await
            .unwrap();

        assert_eq!(
            labelled.doc.series.unwrap().label.as_deref(),
            Some("reclaim")
        );
        assert_eq!(blank.doc.series.unwrap().label, None);
    }

    #[tokio::test]
    async fn save_rejects_an_invalid_explicit_slug() {
        let repo = FakeContentRepo::new(vec![]);
        let mut input = base_input();
        input.slug = "Not A Valid Slug!".to_owned();
        let err = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(input, &NoLinkTargets)
        .await
        .unwrap_err();
        assert!(matches!(err, AppError::Validation(_)));
    }

    #[tokio::test]
    async fn save_of_a_new_document_mints_a_fresh_id() {
        let repo = FakeContentRepo::new(vec![]);
        let mut input = base_input();
        input.slug = "brand-new".to_owned();
        let doc = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(input, &NoLinkTargets)
        .await
        .unwrap()
        .doc;
        assert!(
            repo.get_by_slug(&Slug::parse("brand-new").unwrap())
                .await
                .unwrap()
                .is_some()
        );
        assert_eq!(doc.slug, "brand-new");
    }

    #[tokio::test]
    async fn save_of_an_existing_document_preserves_its_id() {
        let existing = sample_doc("already-here", Status::Draft);
        let existing_id = existing.id;
        let repo = FakeContentRepo::new(vec![existing]);
        let mut input = base_input();
        input.slug = "already-here".to_owned();
        input.title = "Updated Title".to_owned();
        let doc = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(input, &NoLinkTargets)
        .await
        .unwrap()
        .doc;
        assert_eq!(doc.id, existing_id);
        assert_eq!(doc.title, "Updated Title");
    }

    #[tokio::test]
    async fn save_normalizes_null_metadata_to_an_empty_object() {
        let repo = FakeContentRepo::new(vec![]);
        let doc = SaveDocument::new(
            &repo,
            &FakeRenderer,
            &FakeRevisionRepo,
            &FakeLinkRepo::default(),
        )
        .execute(base_input(), &NoLinkTargets)
        .await
        .unwrap()
        .doc;
        assert_eq!(doc.metadata, serde_json::json!({}));
    }

    #[tokio::test]
    async fn save_stores_references_in_canonical_form_and_rejects_a_bad_address() {
        let repo = FakeContentRepo::new(vec![]);
        let save = |metadata: serde_json::Value| {
            let repo = &repo;
            async move {
                SaveDocument::new(
                    repo,
                    &FakeRenderer,
                    &FakeRevisionRepo,
                    &FakeLinkRepo::default(),
                )
                .execute(
                    SaveDocumentInput {
                        metadata,
                        ..base_input()
                    },
                    &NoLinkTargets,
                )
                .await
            }
        };
        let saved = save(serde_json::json!({ "references": [
            { "kind": "article", "title": "Talk", "url": "https://youtu.be/dQw4w9WgXcQ?t=9" }
        ]}))
        .await
        .unwrap()
        .doc;
        assert_eq!(
            saved.metadata["references"][0],
            serde_json::json!({
                "kind": "video",
                "title": "Talk",
                "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
            })
        );

        let rejected = save(serde_json::json!({ "references": [
            { "kind": "blog", "title": "Oops", "url": "javascript:alert(1)" }
        ]}))
        .await;
        assert!(matches!(rejected, Err(AppError::Validation(_))));
    }

    #[tokio::test]
    async fn duplicate_of_a_missing_source_returns_none() {
        let repo = FakeContentRepo::new(vec![]);
        let result = DuplicateDocument::new(&repo, &FakeRenderer)
            .execute("does-not-exist", &NoLinkTargets)
            .await
            .unwrap();
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn duplicate_of_an_unparsable_slug_returns_none_rather_than_erroring() {
        let repo = FakeContentRepo::new(vec![]);
        let result = DuplicateDocument::new(&repo, &FakeRenderer)
            .execute("Not A Valid Slug!", &NoLinkTargets)
            .await
            .unwrap();
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn duplicate_appends_copy_suffix_and_resets_to_draft() {
        let source = sample_doc("original", Status::Published);
        let repo = FakeContentRepo::new(vec![source]);
        let doc = DuplicateDocument::new(&repo, &FakeRenderer)
            .execute("original", &NoLinkTargets)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(doc.slug, "original-copy");
        assert_eq!(doc.status(), Status::Draft);
        assert_eq!(doc.title, "original (copy)");
    }

    #[tokio::test]
    async fn duplicate_resolves_a_slug_collision_with_an_incrementing_suffix() {
        let source = sample_doc("original", Status::Draft);
        let already_copied = sample_doc("original-copy", Status::Draft);
        let repo = FakeContentRepo::new(vec![source, already_copied]);
        let doc = DuplicateDocument::new(&repo, &FakeRenderer)
            .execute("original", &NoLinkTargets)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(doc.slug, "original-copy-2");
    }

    #[tokio::test]
    async fn save_records_the_outgoing_links_the_render_found() {
        let repo = FakeContentRepo::new(vec![]);
        let links = FakeLinkRepo::default();
        let mut input = base_input();
        input.slug = "referrer".to_owned();
        input.body_markdown = "see [[somewhere]] and [[elsewhere]]".to_owned();

        let saved = SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(input, &NoLinkTargets)
            .await
            .unwrap();

        let written = links.outgoing.lock().unwrap();
        let (id, recorded) = written.first().unwrap();
        assert_eq!(*id, saved.doc.id);
        let targets: Vec<&str> = recorded.iter().map(|l| l.target_slug.as_str()).collect();
        assert_eq!(targets, ["somewhere", "elsewhere"]);
    }

    #[tokio::test]
    async fn save_replaces_the_claims_of_the_document_with_those_of_its_new_body() {
        let repo = FakeContentRepo::new(vec![]);
        let links = FakeLinkRepo::default();
        let mut input = base_input();
        input.body_markdown = "The queue handled 40% more writes.".to_owned();
        let saved = SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(input, &NoLinkTargets)
            .await
            .unwrap();

        let mut edited = base_input();
        edited.body_markdown = "Nothing measurable here.".to_owned();
        SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(edited, &NoLinkTargets)
            .await
            .unwrap();

        let stored = links.claims.lock().unwrap();
        assert_eq!(stored.len(), 1, "one document, one set of claims");
        assert_eq!(stored[0].0, saved.doc.id);
        assert!(stored[0].1.is_empty(), "the removed claim left the index");
    }

    #[tokio::test]
    async fn a_new_document_resolves_links_to_itself() {
        // The corpus handed in never contains the document being created, so
        // without the pending-save overlay a self-link would render as a stub.
        let repo = FakeContentRepo::new(vec![]);
        let links = FakeLinkRepo::default();
        let mut input = base_input();
        input.slug = "self-aware".to_owned();
        input.body_markdown = "as [[self-aware]] explains".to_owned();

        SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(input, &NoLinkTargets)
            .await
            .unwrap();

        let written = links.outgoing.lock().unwrap();
        assert!(written[0].1[0].resolved);
    }

    #[tokio::test]
    async fn creating_a_link_target_re_renders_the_pages_that_were_waiting_for_it() {
        let mut referrer = sample_doc("referrer", Status::Published);
        referrer.body_markdown = "see [[finally-written]]".to_owned();
        referrer.body_html = "<p>stale</p>".to_owned();
        let repo = FakeContentRepo::new(vec![referrer]);
        let links = FakeLinkRepo::default();
        links
            .referrers
            .lock()
            .unwrap()
            .push(("referrer".to_owned(), "finally-written".to_owned()));

        let mut input = base_input();
        input.slug = "finally-written".to_owned();
        SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(input, &NoLinkTargets)
            .await
            .unwrap();

        let stored = repo
            .get_by_slug(&Slug::parse("referrer").unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_ne!(stored.body_html, "<p>stale</p>");
    }

    #[tokio::test]
    async fn re_saving_an_existing_document_does_not_re_render_its_referrers() {
        // Nothing about an update changes whether the document's own slug
        // resolves, so the referrer pass would be pure cost on every save.
        let mut referrer = sample_doc("referrer", Status::Published);
        referrer.body_html = "<p>untouched</p>".to_owned();
        let existing = sample_doc("already-here", Status::Draft);
        let repo = FakeContentRepo::new(vec![referrer, existing]);
        let links = FakeLinkRepo::default();
        links
            .referrers
            .lock()
            .unwrap()
            .push(("referrer".to_owned(), "already-here".to_owned()));

        let mut input = base_input();
        input.slug = "already-here".to_owned();
        SaveDocument::new(&repo, &FakeRenderer, &FakeRevisionRepo, &links)
            .execute(input, &NoLinkTargets)
            .await
            .unwrap();

        let stored = repo
            .get_by_slug(&Slug::parse("referrer").unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(stored.body_html, "<p>untouched</p>");
    }

    #[tokio::test]
    async fn rescheduling_moves_the_stored_time() {
        let now = time::OffsetDateTime::now_utc();
        let mut existing = sample_doc("queued", Status::Draft);
        existing.lifecycle = Lifecycle::Scheduled {
            at: now + time::Duration::days(1),
        };
        let repo = FakeContentRepo::new(vec![existing]);
        let later = now + time::Duration::days(5);
        let saved = ChangeLifecycle::new(&repo)
            .execute(
                &Slug::parse("queued").unwrap(),
                Status::Scheduled,
                Some(later),
                now,
            )
            .await
            .unwrap()
            .unwrap();
        assert_eq!(saved.doc.lifecycle, Lifecycle::Scheduled { at: later });
        assert!(!saved.went_live);
        let stored = repo
            .get_by_slug(&Slug::parse("queued").unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(stored.lifecycle, Lifecycle::Scheduled { at: later });
    }

    #[tokio::test]
    async fn setting_a_due_date_keeps_the_rest_of_the_metadata_and_clearing_removes_it() {
        let mut draft = sample_doc("wip", Status::Draft);
        draft.metadata = serde_json::json!({ "notify": false });
        let repo = FakeContentRepo::new(vec![draft]);
        let slug = Slug::parse("wip").unwrap();
        let now = time::OffsetDateTime::now_utc();

        SetDueDate::new(&repo)
            .execute(&slug, Some("2026-12-29"), now)
            .await
            .unwrap()
            .unwrap();
        let stored = repo.get_by_slug(&slug).await.unwrap().unwrap();
        assert_eq!(
            stored.metadata,
            serde_json::json!({ "notify": false, "due": "2026-12-29" })
        );

        SetDueDate::new(&repo)
            .execute(&slug, None, now)
            .await
            .unwrap();
        let stored = repo.get_by_slug(&slug).await.unwrap().unwrap();
        assert_eq!(stored.metadata, serde_json::json!({ "notify": false }));
    }

    #[tokio::test]
    async fn a_cover_is_set_and_taken_back_without_touching_the_rest_of_a_live_post() {
        let mut live = sample_doc("queue", Status::Published);
        live.metadata = serde_json::json!({ "topic": "systems" });
        let repo = FakeContentRepo::new(vec![live]);
        let slug = Slug::parse("queue").unwrap();
        let cover = serde_json::json!({ "motif": "ds-queue", "seed": 7 });
        let stored = || async { repo.get_by_slug(&slug).await.unwrap().unwrap() };

        let chosen: DrawnCover = serde_json::from_value(cover.clone()).unwrap();
        set_drawn_cover(&repo, &slug, Some(chosen), time::OffsetDateTime::now_utc())
            .await
            .unwrap();
        assert_eq!(
            stored().await.metadata,
            serde_json::json!({ "topic": "systems", "cover": cover })
        );
        assert_eq!(stored().await.status(), Status::Published);

        set_drawn_cover(&repo, &slug, None, time::OffsetDateTime::now_utc())
            .await
            .unwrap();
        assert_eq!(
            stored().await.metadata,
            serde_json::json!({ "topic": "systems" })
        );
    }

    #[tokio::test]
    async fn a_due_date_that_is_not_a_date_changes_nothing() {
        let repo = FakeContentRepo::new(vec![sample_doc("wip", Status::Draft)]);
        let slug = Slug::parse("wip").unwrap();
        let outcome = SetDueDate::new(&repo)
            .execute(&slug, Some("soon"), time::OffsetDateTime::now_utc())
            .await;
        assert!(outcome.is_err());
        let stored = repo.get_by_slug(&slug).await.unwrap().unwrap();
        assert_eq!(stored.metadata, serde_json::json!({}));
    }

    #[tokio::test]
    async fn a_due_date_for_a_missing_document_is_none() {
        let repo = FakeContentRepo::new(vec![]);
        let outcome = SetDueDate::new(&repo)
            .execute(
                &Slug::parse("nope").unwrap(),
                Some("2026-12-29"),
                time::OffsetDateTime::now_utc(),
            )
            .await
            .unwrap();
        assert!(outcome.is_none());
    }

    #[tokio::test]
    async fn publishing_a_draft_from_the_library_counts_as_going_live() {
        let repo = FakeContentRepo::new(vec![sample_doc("ready", Status::Draft)]);
        let saved = ChangeLifecycle::new(&repo)
            .execute(
                &Slug::parse("ready").unwrap(),
                Status::Published,
                None,
                time::OffsetDateTime::now_utc(),
            )
            .await
            .unwrap()
            .unwrap();
        assert!(saved.went_live);
    }

    #[tokio::test]
    async fn undoing_a_move_to_draft_keeps_the_publish_date_and_is_not_a_new_publication() {
        let now = time::OffsetDateTime::now_utc();
        let first_published = now - time::Duration::days(90);
        let repo = FakeContentRepo::new(vec![sample_doc("pulled", Status::Draft)]);
        let slug = Slug::parse("pulled").unwrap();
        let saved = ChangeLifecycle::new(&repo)
            .back_to_published(&slug, first_published, now)
            .await
            .unwrap()
            .unwrap();
        assert!(!saved.went_live);
        let stored = repo.get_by_slug(&slug).await.unwrap().unwrap();
        assert_eq!(stored.published_at(), Some(first_published));
    }

    #[tokio::test]
    async fn a_document_cannot_go_back_to_a_publish_date_in_the_future() {
        let now = time::OffsetDateTime::now_utc();
        let repo = FakeContentRepo::new(vec![sample_doc("pulled", Status::Draft)]);
        let slug = Slug::parse("pulled").unwrap();
        let outcome = ChangeLifecycle::new(&repo)
            .back_to_published(&slug, now + time::Duration::days(1), now)
            .await;
        assert!(outcome.is_err());
        let stored = repo.get_by_slug(&slug).await.unwrap().unwrap();
        assert_eq!(stored.lifecycle, Lifecycle::Draft);
    }

    #[derive(Default)]
    struct FakeStorage {
        stored: Mutex<Vec<Vec<u8>>>,
    }

    impl StorageBackend for FakeStorage {
        async fn put(&self, bytes: &[u8], extension: &str) -> Result<String, AppError> {
            let mut stored = self.stored.lock().unwrap();
            stored.push(bytes.to_vec());
            Ok(format!("/uploads/{}.{extension}", stored.len()))
        }

        async fn put_as(&self, file_name: &str, bytes: &[u8]) -> Result<String, AppError> {
            self.stored.lock().unwrap().push(bytes.to_vec());
            Ok(format!("/uploads/{file_name}"))
        }
    }

    #[derive(Default)]
    struct FakeMedia {
        names: Mutex<Vec<String>>,
    }

    impl MediaRepository for FakeMedia {
        async fn insert(
            &self,
            _url: &str,
            original_name: &str,
            _mime: &str,
            _byte_size: i64,
        ) -> Result<(), AppError> {
            self.names.lock().unwrap().push(original_name.to_owned());
            Ok(())
        }

        async fn mark_generated(&self, _url: &str, _prompt: &str) -> Result<(), AppError> {
            Ok(())
        }

        async fn list(&self) -> Result<Vec<crate::app::ports::MediaAsset>, AppError> {
            Ok(Vec::new())
        }

        async fn restore(
            &self,
            _url: &str,
            _original_name: &str,
            _mime: &str,
            _byte_size: i64,
            _created_at: time::OffsetDateTime,
            _note: Option<&ChangeNote>,
        ) -> Result<bool, AppError> {
            Ok(false)
        }
    }

    fn imported(title: &str, body: &str) -> ImportedDraft {
        ImportedDraft {
            title: title.to_owned(),
            body: body.to_owned(),
            ..ImportedDraft::default()
        }
    }

    async fn import(
        repo: &FakeContentRepo,
        storage: &FakeStorage,
        media: &FakeMedia,
        draft: ImportedDraft,
    ) -> Result<ImportedDocument, AppError> {
        let links = FakeLinkRepo::default();
        let save = SaveDocument::new(repo, &FakeRenderer, &FakeRevisionRepo, &links);
        ImportDraft::new(save, storage, media)
            .execute(draft, &NoLinkTargets)
            .await
    }

    #[tokio::test]
    async fn an_import_is_a_new_draft_beside_a_post_with_the_same_title() {
        let repo = FakeContentRepo::new(vec![sample_doc("ms-queue", Status::Published)]);
        let mut draft = imported("MS queue", "## Push\n\nText.\n\n```rust\nfn push() {}\n```");
        draft.topic = Some("rust".to_owned());
        draft.tags = vec!["atomics".to_owned()];
        let imported = import(&repo, &FakeStorage::default(), &FakeMedia::default(), draft)
            .await
            .unwrap();
        assert_eq!(imported.doc.slug, "ms-queue-2");
        assert_eq!(imported.doc.lifecycle, Lifecycle::Draft);
        assert_eq!(
            imported.doc.metadata,
            serde_json::json!({ "imported": true, "topic": "rust", "tags": ["atomics"] })
        );
        assert_eq!(
            (
                imported.counts.headings,
                imported.counts.code_blocks,
                imported.counts.paragraphs
            ),
            (1, 1, 1)
        );
    }

    #[tokio::test]
    async fn an_imported_notebook_figure_is_stored_and_the_body_points_at_it() {
        let repo = FakeContentRepo::new(vec![]);
        let storage = FakeStorage::default();
        let media = FakeMedia::default();
        let png = b"\x89PNG\r\n\x1a\nrest";
        let mut draft = imported(
            "Plot",
            "![Output 1](notebook-figure-1)\n\n![Output 10](notebook-figure-10)",
        );
        for n in [1, 10] {
            draft.figures.push(NotebookFigure {
                placeholder: format!("notebook-figure-{n}"),
                png_base64: BASE64_STANDARD.encode(png),
            });
        }
        let imported = import(&repo, &storage, &media, draft).await.unwrap();
        assert_eq!(
            imported.doc.body_markdown,
            "![Output 1](/uploads/1.png)\n\n![Output 10](/uploads/2.png)"
        );
        assert_eq!(storage.stored.lock().unwrap()[0], png);
        assert_eq!(media.names.lock().unwrap().len(), 2);
        assert_eq!(imported.counts.figures, 2);
    }

    #[tokio::test]
    async fn an_import_with_a_figure_that_is_not_a_png_saves_nothing() {
        let repo = FakeContentRepo::new(vec![]);
        let mut draft = imported("Plot", "![Output 1](notebook-figure-1)");
        draft.figures.push(NotebookFigure {
            placeholder: "notebook-figure-1".to_owned(),
            png_base64: BASE64_STANDARD.encode(b"GIF89a"),
        });
        let result = import(&repo, &FakeStorage::default(), &FakeMedia::default(), draft).await;
        assert!(matches!(result, Err(AppError::Validation(_))));
        assert!(repo.docs.lock().unwrap().is_empty());
    }
}
