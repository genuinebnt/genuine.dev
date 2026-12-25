//! The renderer as a WebAssembly module for the admin editor.
//!
//! The ABI is deliberately small and needs no generated glue: the host reserves memory with
//! [`alloc`], encodes a UTF-8 request into it, calls an operation with the block's pointer, the
//! request's length and the block's capacity, and reads the UTF-8 reply from [`output_ptr`] /
//! [`output_len`]. `frontend/lib/editor/renderWasm.ts`
//! is the only caller.
//!
//! Requests are plain strings where the input is one string (Markdown, an editor document),
//! and JSON otherwise. Link targets are sent once per editor session ([`set_link_targets`])
//! rather than with every render, which keeps the per-keystroke boundary cost to the
//! document itself.

use std::cell::RefCell;
use std::collections::HashMap;

use render::editor::{from_wire, parse_markdown, to_markdown};
use render::project::{ProjectData, parse_project, write_project};
use render::{Diagnostic, LinkTarget, LinkTargets, MarkdownRenderer, Renderer, WikiLinkRef};
use serde::{Deserialize, Serialize};

thread_local! {
    static RENDERER: MarkdownRenderer = MarkdownRenderer::new();
    static TARGETS: RefCell<TargetIndex> = RefCell::new(TargetIndex::default());
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// The documents a `[[wikilink]]` can resolve to, keyed by slug.
#[derive(Default)]
struct TargetIndex(HashMap<String, (String, String)>);

impl LinkTargets for TargetIndex {
    fn resolve(&self, slug: &str) -> Option<LinkTarget> {
        self.0.get(slug).map(|(href, title)| LinkTarget {
            href: href.clone(),
            title: title.clone(),
        })
    }
}

#[derive(Deserialize)]
struct TargetIn {
    slug: String,
    href: String,
    title: String,
}

#[derive(Serialize)]
struct RenderOut<'a> {
    html: &'a str,
    reading_min: i32,
    diagnostics: &'a [Diagnostic],
    /// The diagnostics sorted by what can be done about them, so the Checks tab can offer an honest button.
    directives: Vec<render::lint::DirectiveIssue>,
    /// What a reader who cannot see, cannot bear motion or reads in another theme would meet (`render::access`).
    access: Vec<render::access::AccessIssue>,
    /// Sentences that state a figure, a date, a version, a quotation or "studies show", with what they cite.
    claims: Vec<render::claims::Claim>,
    /// The runnable blocks and projects in the order the server numbers them, so the editor can tell which of its code
    /// blocks is which number (a project counts once, however many files it has).
    runnable: Vec<RunnableOut>,
    links: Vec<LinkOut<'a>>,
}

#[derive(Serialize)]
struct RunnableOut {
    project: bool,
    language: String,
}

impl From<render::RunnableSource> for RunnableOut {
    fn from(source: render::RunnableSource) -> Self {
        match source {
            render::RunnableSource::Block(block) => Self {
                project: false,
                language: block.language,
            },
            render::RunnableSource::Project(project) => Self {
                project: true,
                language: project.language,
            },
        }
    }
}

#[derive(Serialize)]
struct LinkOut<'a> {
    target: &'a str,
    label: &'a str,
    resolved: bool,
}

impl<'a> From<&'a WikiLinkRef> for LinkOut<'a> {
    fn from(link: &'a WikiLinkRef) -> Self {
        Self {
            target: &link.target_slug,
            label: &link.label,
            resolved: link.resolved,
        }
    }
}

/// Reserve `capacity` bytes for a request. The host writes into them and passes them to one
/// operation, which takes ownership and frees them. The host can't know a request's UTF-8
/// length without encoding it twice, so it reserves the most it could be and says how much it
/// wrote; the block is left uninitialised rather than zeroed for the same reason.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(capacity: usize) -> *mut u8 {
    Box::into_raw(Box::<[u8]>::new_uninit_slice(capacity)).cast()
}

#[unsafe(no_mangle)]
pub extern "C" fn output_ptr() -> *const u8 {
    OUTPUT.with_borrow(|output| output.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> usize {
    OUTPUT.with_borrow(Vec::len)
}

/// Markdown → the editor document, as ProseMirror JSON.
///
/// # Safety
/// `pointer` must come from [`alloc`] with `capacity`, its first `len` bytes written; it is
/// freed here.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn parse(pointer: *mut u8, len: usize, capacity: usize) {
    let markdown = unsafe { take_input(pointer, len, capacity) };
    write_json(&parse_markdown(&markdown));
}

/// Markdown → the passages a grammar checker reads (`render::passages`), as JSON. The editor asks for one `:::` block at a
/// time; the paragraphs around it are read from its own document.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn passages(pointer: *mut u8, len: usize, capacity: usize) {
    let markdown = unsafe { take_input(pointer, len, capacity) };
    write_json(&render::passages::passages(&markdown));
}

/// The editor's document, in the stream `frontend/lib/editor/wire.ts` writes → Markdown.
/// Replies with the Markdown itself, or an empty reply when the stream is malformed, which
/// the host treats as a failed save rather than an empty document.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn serialize(pointer: *mut u8, len: usize, capacity: usize) {
    let stream = unsafe { take_input(pointer, len, capacity) };
    let markdown = from_wire(&stream)
        .map(|doc| to_markdown(&doc))
        .unwrap_or_default();
    write_bytes(markdown.into_bytes());
}

/// Markdown → the HTML the site would show, plus diagnostics and wikilinks. Code comes back
/// escaped but not highlighted: the editor highlights it itself (see the render crate's
/// `highlight` module).
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn render(pointer: *mut u8, len: usize, capacity: usize) {
    let markdown = unsafe { take_input(pointer, len, capacity) };
    let rendered = RENDERER
        .with(|renderer| TARGETS.with_borrow(|targets| renderer.render(&markdown, targets)));
    write_json(&RenderOut {
        html: &rendered.html,
        reading_min: rendered.reading_min,
        diagnostics: &rendered.diagnostics,
        directives: render::lint::issues_from(&markdown, &rendered.diagnostics),
        access: render::access::audit(&markdown),
        claims: render::claims::extract(&markdown),
        runnable: render::runnable_sources(&markdown)
            .into_iter()
            .map(RunnableOut::from)
            .collect(),
        links: rendered.links.iter().map(LinkOut::from).collect(),
    });
}

/// A stretch of the editor's text → where its formulas stand (`[[from, to]]`, dollars included), counted in UTF-16 units as
/// the editor counts.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn formulas(pointer: *mut u8, len: usize, capacity: usize) {
    let text = unsafe { take_input(pointer, len, capacity) };
    let units = |bytes: usize| text[..bytes].encode_utf16().count();
    let found: Vec<[usize; 2]> = render::formulas_in(&text)
        .into_iter()
        .map(|at| [units(at.start), units(at.end)])
        .collect();
    write_json(&found);
}

/// `[{slug, href, title}]`: the documents wikilinks resolve to until the next call.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_link_targets(pointer: *mut u8, len: usize, capacity: usize) {
    let json = unsafe { take_input(pointer, len, capacity) };
    let targets: Vec<TargetIn> = serde_json::from_str(&json).unwrap_or_default();
    TARGETS.with_borrow_mut(|index| {
        index.0 = targets
            .into_iter()
            .map(|target| (target.slug, (target.href, target.title)))
            .collect();
    });
    write_bytes(Vec::new());
}

/// # Safety
/// `pointer` must come from [`alloc`] with `capacity`, its first `len` bytes written.
unsafe fn take_input(pointer: *mut u8, len: usize, capacity: usize) -> String {
    // A boxed slice of `capacity` bytes has the layout a `Vec<u8>` of that capacity expects.
    let bytes = unsafe { Vec::from_raw_parts(pointer, len, capacity) };
    // The host encodes with `TextEncoder`, so this is always valid UTF-8; a lossy decode keeps a
    // corrupt request from trapping the module.
    String::from_utf8(bytes)
        .unwrap_or_else(|error| String::from_utf8_lossy(error.as_bytes()).into_owned())
}

/// A `:::codebase` block's Markdown → its project as JSON (`{project, problems}`), or `null` when
/// the text holds no such block. `problems` lists what the form could not keep; when it is not
/// empty the editor offers the block's source only.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn codebase_parse(pointer: *mut u8, len: usize, capacity: usize) {
    let source = unsafe { take_input(pointer, len, capacity) };
    write_json(&parse_project(&source));
}

/// A project as JSON → the block's Markdown. An empty reply means the JSON was not a project,
/// which the host treats as a failed edit rather than an empty block.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn codebase_write(pointer: *mut u8, len: usize, capacity: usize) {
    let json = unsafe { take_input(pointer, len, capacity) };
    let markdown = serde_json::from_str::<ProjectData>(&json)
        .map(|project| write_project(&project))
        .unwrap_or_default();
    write_bytes(markdown.into_bytes());
}

/// `{markdown, line?}` → `{markdown, mended, left}`: the text with every deterministic directive mend
/// applied (or only the one at `line`), and what is still wrong. A request that is not that JSON
/// replies with nothing, which the host treats as a bug.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mend_directives(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        markdown: String,
        line: Option<usize>,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => write_json(&render::lint::mend_directives(
            &request.markdown,
            request.line,
        )),
        Err(_) => write_bytes(Vec::new()),
    }
}

/// `{markdown, before?}` → the accessibility and motion problems in `markdown`; with `before`, only those worth acting on that it adds to
/// that text, headings that skip a level included. A request that is not that JSON replies with nothing, which the host treats as a bug.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn access_issues(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        markdown: String,
        before: Option<String>,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => write_json(&match request.before {
            Some(before) => render::access::added_problems(&before, &request.markdown),
            None => render::access::audit(&request.markdown),
        }),
        Err(_) => write_bytes(Vec::new()),
    }
}

/// A block's Markdown → the same block with its motion slowed and shortened until nothing can flash or play on unasked
/// (`render::access::calm`). An empty reply means times and repeat counts alone do not settle it.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn calm_motion(pointer: *mut u8, len: usize, capacity: usize) {
    let block = unsafe { take_input(pointer, len, capacity) };
    let calmed = render::access::calm::calmed(&block).unwrap_or_default();
    write_bytes(calmed.into_bytes());
}

/// `{before, markdown}` → what a model's `markdown` would add in place of `before` that a proposal may not (script, a
/// load from another site, an unknown block), as a list of strings. The server holds its own answers to the same rule.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn proposal_problems(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        before: String,
        markdown: String,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => write_json(&RENDERER.with(|renderer| {
            render::proposal::problems_with(renderer, &request.before, &request.markdown)
        })),
        Err(_) => write_bytes(Vec::new()),
    }
}

/// A pasted SVG cleaned: sanitized, colours mapped to theme tokens, semantic ids, and a report of what changed
/// (`render::svg`). The request is `{"svg": "...", "title"?: "...", "desc"?: "..."}`; the answer is `{"ok": {...}}` or
/// `{"error": "why it could not be read"}`.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn clean_svg(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        svg: String,
        #[serde(flatten)]
        options: render::svg::Options,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => match render::svg::clean(&request.svg, &request.options) {
            Ok(cleaned) => write_json(&serde_json::json!({ "ok": cleaned })),
            Err(error) => write_json(&serde_json::json!({ "error": error.to_string() })),
        },
        Err(_) => write_bytes(Vec::new()),
    }
}

/// A diagram spec compiled (`render::diagram`). The request is `{"spec": {...}}`, whose title is the figure's caption; the answer is
/// `{"ok": {"compiled": {...}, "block": "..."}}` (`block` is the `:::flow` to insert) or `{"error": ["what is wrong with the spec", ...]}`.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compile_diagram(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        spec: render::diagram::Spec,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => match render::diagram::compile(&request.spec) {
            Ok(compiled) => {
                let block = render::diagram::recipe::block(&request.spec);
                write_json(&serde_json::json!({ "ok": { "compiled": compiled, "block": block } }));
            }
            Err(error) => write_json(&serde_json::json!({ "error": error.problems })),
        },
        Err(error) => write_json(
            &serde_json::json!({ "error": [format!("the spec is not the expected JSON: {error}")] }),
        ),
    }
}

/// A drawing told in steps from a list (`render::diagram::stepped`): the request is `{"spec": {"nodes": [...], "steps": [...]}}`; the
/// answer is `{"ok": {block, problems}}` (`block` is the `:::step-by-step` to insert) or `{"error": ["what is wrong", ...]}`.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compile_stepped(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        spec: render::diagram::stepped::SteppedSpec,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    let answer = serde_json::from_str::<Request>(&json)
        .map_err(|error| vec![format!("the steps are not the expected JSON: {error}")])
        .and_then(|request| {
            render::diagram::stepped::compile(&request.spec).map_err(|error| error.problems)
        });
    match answer {
        Ok(ok) => write_json(&serde_json::json!({ "ok": ok })),
        Err(problems) => write_json(&serde_json::json!({ "error": problems })),
    }
}

/// The list that a `:::step-by-step` was drawn from (`render::diagram::stepped::read`): `{nodes, steps}`, or `null` for a block that
/// somebody drew or changed by hand.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_stepped(pointer: *mut u8, len: usize, capacity: usize) {
    let block = unsafe { take_input(pointer, len, capacity) };
    write_json(&serde_json::json!(render::diagram::stepped::read(&block)));
}

/// A `:::flow` read, changed and drawn (`render::diagram::edit`). The request is `{"block": ":::flow ...", "edits": [{"do": "add", ...}]}`;
/// the answer is `{"ok": {spec, block, outcomes, drawn: {wide, narrow}}}`, with one outcome per edit, or `{"error": ["what is wrong", ...]}`.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn edit_flow(pointer: *mut u8, len: usize, capacity: usize) {
    use render::diagram::{draw, edit, recipe};

    #[derive(Deserialize)]
    struct Request {
        block: String,
        #[serde(default)]
        edits: Vec<edit::Edit>,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    let answer = serde_json::from_str::<Request>(&json)
        .map_err(|error| vec![format!("the changes are not the expected JSON: {error}")])
        .and_then(|request| {
            let spec = recipe::from_markdown(&request.block)?;
            let (spec, outcomes) = edit::apply(&spec, &request.edits);
            let drawn = draw(&spec).map_err(|error| error.problems)?;
            Ok(serde_json::json!({ "spec": spec, "block": recipe::block(&spec), "outcomes": outcomes, "drawn": drawn }))
        });
    match answer {
        Ok(ok) => write_json(&serde_json::json!({ "ok": ok })),
        Err(problems) => write_json(&serde_json::json!({ "error": problems })),
    }
}

/// A choreography compiled against a drawing (`render::svg::choreo`). The request is `{"svg": "...", "spec": {"steps": [...]}}`; the
/// answer is `{"ok": {block, frames, timeline, total_ms, css, warnings}}` or `{"error": ["what is wrong", ...]}`.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compile_choreography(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        svg: String,
        spec: render::svg::choreo::Spec,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => match render::svg::choreo::compile(&request.svg, &request.spec) {
            Ok(compiled) => write_json(&serde_json::json!({ "ok": compiled })),
            Err(error) => write_json(&serde_json::json!({ "error": error.problems })),
        },
        Err(error) => write_json(
            &serde_json::json!({ "error": [format!("the steps are not the expected JSON: {error}")] }),
        ),
    }
}

/// A block proposed as `{"directive", "args", "body"}` written as directive Markdown (`render::catalogue::block_markdown`). The answer
/// is `{"ok": "<markdown>"}` or `{"error": "why the registry refuses it"}`, so a model's arguments either become a valid opening line
/// or come back with the reason.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn block_markdown(pointer: *mut u8, len: usize, capacity: usize) {
    #[derive(Deserialize)]
    struct Request {
        directive: String,
        #[serde(default)]
        args: serde_json::Map<String, serde_json::Value>,
        #[serde(default)]
        body: String,
    }
    let json = unsafe { take_input(pointer, len, capacity) };
    match serde_json::from_str::<Request>(&json) {
        Ok(request) => match render::catalogue::block_markdown(
            &request.directive,
            &request.args,
            &request.body,
        ) {
            Ok(markdown) => write_json(&serde_json::json!({ "ok": markdown })),
            Err(why) => write_json(&serde_json::json!({ "error": why })),
        },
        Err(error) => write_json(
            &serde_json::json!({ "error": format!("the block is not the expected JSON: {error}") }),
        ),
    }
}

/// Markdown with every `:::` block turned into the plain Markdown a feed, a print or a cross-post can show
/// (`render::fallback`).
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn plain_markdown(pointer: *mut u8, len: usize, capacity: usize) {
    let markdown = unsafe { take_input(pointer, len, capacity) };
    write_bytes(render::fallback::plain_markdown(&markdown).into_bytes());
}

fn write_json<T: Serialize + ?Sized>(value: &T) {
    write_bytes(serde_json::to_vec(value).unwrap_or_default());
}

fn write_bytes(bytes: Vec<u8>) {
    OUTPUT.with_borrow_mut(|output| *output = bytes);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Calls an operation the way the host does: request in through `alloc`, reply out through `output_ptr`.
    fn call(operation: unsafe extern "C" fn(*mut u8, usize, usize), request: &str) -> String {
        let pointer = alloc(request.len());
        unsafe {
            std::ptr::copy_nonoverlapping(request.as_ptr(), pointer, request.len());
            operation(pointer, request.len(), request.len());
            String::from_utf8(std::slice::from_raw_parts(output_ptr(), output_len()).to_vec())
                .unwrap()
        }
    }

    const BLOCK: &str = ":::codebase \"t\"\n```rust filename=\"a.rs\" run=\"true\"\nfn main() {}\n```\n:::step a.rs 1\nStart.\n:::\n:::";

    #[test]
    fn a_project_goes_out_as_json_and_comes_back_as_the_same_block() {
        let reply = call(codebase_parse, BLOCK);
        let parsed: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(parsed["problems"], serde_json::json!([]));
        assert_eq!(parsed["project"]["entry"], "a.rs");
        assert_eq!(call(codebase_write, &parsed["project"].to_string()), BLOCK);
    }

    #[test]
    fn a_mend_request_replies_with_the_mended_text() {
        let request =
            serde_json::json!({ "markdown": ":::callout info \"Hi\"\nBody.\n" }).to_string();
        let reply: serde_json::Value =
            serde_json::from_str(&call(mend_directives, &request)).unwrap();
        assert_eq!(reply["markdown"], ":::callout info \"Hi\"\nBody.\n:::\n");
        assert_eq!(reply["mended"], 1);
        assert_eq!(call(mend_directives, "not json"), "");
    }

    #[test]
    fn text_with_no_project_is_null_and_bad_json_writes_nothing() {
        assert_eq!(call(codebase_parse, "just prose"), "null");
        assert_eq!(call(codebase_write, "{\"nope\":1}"), "");
    }
}
