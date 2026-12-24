//! The document renderer: markdown plus `:::` directives in, HTML and what the editor and
//! search need out. No IO, so the API links it natively and the admin editor runs the same
//! code as WASM (`crates/render-wasm`), which keeps the editor and the site rendering alike.

pub mod access;
mod address;
pub mod catalogue;
mod chart;
pub mod claims;
mod codebase;
mod comment;
pub mod diagram;
pub mod directive;
pub mod editor;
mod escape;
mod explore;
pub mod fallback;
mod formula;
mod highlight;
mod html;
mod kept;
mod line_marks;
mod linked;
pub mod lint;
mod memory;
#[cfg(feature = "charts")]
mod mermaid;
mod names;
mod page;
pub mod passages;
pub mod project;
pub mod proposal;
pub mod prose_only;
mod steps;
pub mod svg;
mod tabs;
mod tag;
mod toy;
mod types;
pub mod uploads;

pub use codebase::file_fence_info;
pub use formula::formulas_in;
pub use html::{
    CodeEntry, MarkdownRenderer, RENDERER_VERSION, RunnableEntry, RunnableProject, RunnableSource,
    code_blocks, code_entries, runnable_entries, runnable_sources,
};
pub use types::{
    CodeBlock, Diagnostic, LinkTarget, LinkTargets, NoLinkTargets, Rendered, Renderer, WikiLinkRef,
};
