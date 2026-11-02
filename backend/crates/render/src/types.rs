//! What a render produces, and the port it is produced through.

/// Something the renderer understood well enough to render, but not the way the
/// author probably meant. Directives have no error path of their own: a malformed
/// block still produces HTML, so without these the author gets no signal at all.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Diagnostic {
    /// 1-based line in the source markdown.
    pub line: usize,
    pub message: String,
}

/// One fenced code block as the author wrote it, kept so readers can search code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CodeBlock {
    /// The fence's language token (`rust`, `sql`); empty when the fence named none.
    pub language: String,
    /// The fence's `filename=`, when the author named the file.
    pub filename: Option<String>,
    pub code: String,
    /// The fence carries `run="true"`: readers get a Run button for it.
    pub runnable: bool,
}

/// One `[[wikilink]]` found while rendering, in source order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiLinkRef {
    /// The slug inside the brackets — `[[ownership|how it works]]` → `ownership`.
    pub target_slug: String,
    /// The text the reader sees; the slug itself when no `|label` was given.
    pub label: String,
    /// Whether `target_slug` resolved to a real document at render time. An
    /// unresolved link is still recorded: linking forward to a page you
    /// haven't written yet is normal, and the graph shows it as a stub.
    pub resolved: bool,
}

/// Output of rendering markdown.
pub struct Rendered {
    pub html: String,
    pub reading_min: i32,
    /// Empty when the document is clean. Never fatal — always rendered anyway.
    pub diagnostics: Vec<Diagnostic>,
    /// Outgoing `[[wikilinks]]`, deduplicated by target — what the caller
    /// persists into `document_links`.
    pub links: Vec<WikiLinkRef>,
    /// Fenced code blocks in source order: what code search indexes.
    pub code_blocks: Vec<CodeBlock>,
}

/// Where a `[[wikilink]]` points once its slug has been looked up.
pub struct LinkTarget {
    pub href: String,
    pub title: String,
}

/// Resolves a `[[wikilink]]`'s slug to the page it should link to.
///
/// A port rather than a repository call inside the renderer for two reasons:
/// the renderer is pure and synchronous (no `async`, no `sqlx`), and the
/// caller already knows the whole set of candidate targets — seeding renders
/// a corpus it is about to insert, and a save renders against the documents
/// that exist now. Both build the lookup once and hand it over, instead of
/// one query per link.
///
/// `Send + Sync` because a `&dyn LinkTargets` is held across the awaits in
/// `SaveDocument::execute`, which axum requires to be a `Send` future.
pub trait LinkTargets: Send + Sync {
    fn resolve(&self, slug: &str) -> Option<LinkTarget>;
}

/// Resolves nothing — every `[[wikilink]]` renders as an unresolved stub.
///
/// The honest choice for the admin's live preview: the preview re-renders on
/// every keystroke and has no corpus loaded, so pretending a link resolves
/// would be a guess. The real render on save has the index and gets it right.
pub struct NoLinkTargets;

impl LinkTargets for NoLinkTargets {
    fn resolve(&self, _slug: &str) -> Option<LinkTarget> {
        None
    }
}

/// Renders markdown to HTML. The registry of rich blocks/directives grows here.
pub trait Renderer: Send + Sync {
    /// `targets` resolves `[[wikilink]]` slugs to hrefs; pass
    /// [`NoLinkTargets`] where no corpus is available.
    fn render(&self, markdown: &str, targets: &dyn LinkTargets) -> Rendered;
}
