//! The renderer as a WebAssembly module for the admin editor.
//!
//! The ABI is deliberately small and needs no generated glue: the host copies a UTF-8 request
//! into memory from [`alloc`], calls an operation with its pointer and length, and reads the
//! UTF-8 JSON reply from [`output_ptr`] / [`output_len`]. `frontend/lib/editor/renderWasm.ts`
//! is the only caller.
//!
//! Requests are plain strings where the input is one string (Markdown, an editor document),
//! and JSON otherwise. Link targets are sent once per editor session ([`set_link_targets`])
//! rather than with every render, which keeps the per-keystroke boundary cost to the
//! document itself.

use std::cell::RefCell;
use std::collections::HashMap;

use render::editor::{EditorNode, parse_markdown, to_markdown};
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

#[derive(Deserialize)]
struct HighlightIn {
    code: String,
    language: String,
}

#[derive(Serialize)]
struct RenderOut<'a> {
    html: &'a str,
    reading_min: i32,
    diagnostics: &'a [Diagnostic],
    links: Vec<LinkOut<'a>>,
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

/// Reserve `len` bytes for a request. The host writes into them and passes them to one
/// operation, which takes ownership and frees them.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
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
/// `pointer` must come from [`alloc`] with `len` initialised bytes; it is freed here.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn parse(pointer: *mut u8, len: usize) {
    let markdown = unsafe { take_input(pointer, len) };
    write_json(&parse_markdown(&markdown));
}

/// ProseMirror JSON → Markdown. Replies with the Markdown itself, or an empty reply when the
/// JSON isn't an editor document (the editor only ever sends what `parse` gave it).
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn serialize(pointer: *mut u8, len: usize) {
    let json = unsafe { take_input(pointer, len) };
    let markdown = serde_json::from_str::<EditorNode>(&json)
        .map(|doc| to_markdown(&doc))
        .unwrap_or_default();
    write_bytes(markdown.into_bytes());
}

/// Markdown → the HTML the site would show, plus diagnostics and wikilinks.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn render(pointer: *mut u8, len: usize) {
    let markdown = unsafe { take_input(pointer, len) };
    let rendered = RENDERER
        .with(|renderer| TARGETS.with_borrow(|targets| renderer.render(&markdown, targets)));
    write_json(&RenderOut {
        html: &rendered.html,
        reading_min: rendered.reading_min,
        diagnostics: &rendered.diagnostics,
        links: rendered.links.iter().map(LinkOut::from).collect(),
    });
}

/// `{code, language}` → one string of classed spans per line, exactly as the site highlights.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn highlight(pointer: *mut u8, len: usize) {
    let json = unsafe { take_input(pointer, len) };
    let lines = match serde_json::from_str::<HighlightIn>(&json) {
        Ok(request) => {
            RENDERER.with(|renderer| renderer.highlight_lines(&request.code, &request.language))
        }
        Err(_) => Vec::new(),
    };
    write_json(&lines);
}

/// `[{slug, href, title}]`: the documents wikilinks resolve to until the next call.
///
/// # Safety
/// As for [`parse`].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_link_targets(pointer: *mut u8, len: usize) {
    let json = unsafe { take_input(pointer, len) };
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
/// `pointer` must come from [`alloc`] with `len` initialised bytes.
unsafe fn take_input(pointer: *mut u8, len: usize) -> String {
    let bytes: Box<[u8]> =
        unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, len)) };
    let bytes = bytes.into_vec();
    // The host encodes with `TextEncoder`, so this is always valid UTF-8; a lossy decode keeps a
    // corrupt request from trapping the module.
    String::from_utf8(bytes)
        .unwrap_or_else(|error| String::from_utf8_lossy(error.as_bytes()).into_owned())
}

fn write_json<T: Serialize + ?Sized>(value: &T) {
    write_bytes(serde_json::to_vec(value).unwrap_or_default());
}

fn write_bytes(bytes: Vec<u8>) {
    OUTPUT.with_borrow_mut(|output| *output = bytes);
}
