//! Markdown renderer (comrak + syntect) with a directive preprocessor.
//!
//! Custom `:::directive` fences are pre-processed before the Comrak pass.
//! Each registered handler takes the fence name, an optional argument line,
//! and the inner markdown body — it returns raw HTML that is stitched back
//! into the document before the comrak + syntect pass runs on the rest.
//!
//! Directives supported (mirrors `ui_mockups.html` + `notiq_portfolio.html`):
//!   aside, callout, cards (+ card), matrix (+ mrow), accordion (+ phase),
//!   grid (+ gitem), signals (+ signal), tabs (+ tab, tab-panel), timeline, icon-cards,
//!   uses-section, now-status, now-progress, now-chips, now-reading, portfolio-projects,
//!   eyebrow, meta-pills, home-divider, featured-articles, featured-projects,
//!   mermaid, math (display math block for client KaTeX).
//!
//! Fenced code blocks are highlighted with syntect *before* the comrak pass and
//! emitted as raw `.code` HTML (filename header, copy button, per-line numbers,
//! highlighted lines) so the frontend can attach copy-button handlers.
//!
//! ` ```ansi `/` ```terminal ` fences are the one exception to syntect: real
//! captured terminal output (`cargo build --color=always 2>&1`, `cargo test`,
//! …) gets its SGR escape codes converted to theme-aware colors/weights
//! instead of being tokenized as a language — see `render_ansi_block`.

use std::collections::HashSet;

use comrak::nodes::{Ast, AstNode, NodeValue};
use comrak::{Arena, Options, format_html, markdown_to_html, parse_document};
use syntect::html::{ClassStyle, line_tokens_to_classed_spans};
use syntect::parsing::{ParseState, ScopeStack, SyntaxSet};
use syntect::util::LinesWithEndings;

use crate::app::ports::{CodeBlock, Diagnostic, LinkTargets, Rendered, Renderer, WikiLinkRef};
use crate::infra::directive::{self, Args, Block, Node};

/// Bump whenever rendering output changes in a way stored documents should pick
/// up: markup, a directive, or a new derived output. Startup re-renders the
/// corpus once when it changes (`infra::rerender`).
pub const RENDERER_VERSION: i64 = 1;

pub struct MarkdownRenderer {
    syntax_set: SyntaxSet,
}

impl MarkdownRenderer {
    pub fn new() -> Self {
        Self {
            // Syntect's own bundled defaults are missing common languages (notably
            // PowerShell, Dockerfile) — an unrecognised fence language silently
            // falls back to unhighlighted plain text, which reads as broken next
            // to every other highlighted block on the same page. `two-face`
            // bundles `bat`'s much larger, actively-maintained syntax collection
            // as a drop-in extra `SyntaxSet` — real grammars, not a hand-rolled
            // one, and it re-exports the same syntect version this crate uses.
            syntax_set: two_face::syntax::extra_newlines(),
        }
    }
}

impl Default for MarkdownRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl Renderer for MarkdownRenderer {
    #[tracing::instrument(skip_all, fields(markdown_len = markdown.len()))]
    fn render(&self, markdown: &str, targets: &dyn LinkTargets) -> Rendered {
        // Code fences are highlighted first (so their `filename=`/`highlight=`
        // attributes survive), then `:::` directives, then the markdown body.
        let (with_code, source_lines, code_blocks) = self.preprocess_code_blocks(markdown);
        let (nodes, mut diagnostics) = directive::parse(&with_code);
        let preprocessed = render_nodes(&nodes, &mut diagnostics);
        // Diagnostics are found in the code-preprocessed text; report them against the
        // markdown the author actually wrote.
        for diagnostic in &mut diagnostics {
            if let Some(&line) = source_lines.get(diagnostic.line - 1) {
                diagnostic.line = line;
            }
        }

        let mut options = Options::default();
        options.extension.table = true;
        options.extension.strikethrough = true;
        options.extension.tasklist = true;
        options.extension.footnotes = true;
        options.extension.autolink = true;
        // Slugified ids on headings so the frontend can build an anchored TOC.
        options.extension.header_id_prefix = Some(String::new());
        // `[[slug]]` / `[[slug|label]]` — Obsidian's order, target first. Left
        // to comrak rather than a pre-pass of our own so the syntax inherits
        // the inline parser's rules for free: a `[[…]]` inside a code span
        // stays literal, which a regex over the raw source would happily
        // rewrite into a link.
        options.extension.wikilinks_title_after_pipe = true;
        // Allow the raw HTML emitted by our preprocessors to pass through.
        options.render.r#unsafe = true;

        let arena = Arena::new();
        let root = parse_document(&arena, &preprocessed, &options);
        let links = resolve_wikilinks(root, &arena, targets, &mut diagnostics);

        let mut html = String::new();
        format_html(root, &options, &mut html).expect("formatting into a String cannot fail");

        Rendered {
            search_text: crate::infra::search_text::reader_text(&html),
            html,
            reading_min: reading_time(markdown),
            diagnostics,
            links,
            code_blocks,
        }
    }
}

// ── Wikilinks ─────────────────────────────────────────────────────────────────

/// Rewrites every `[[wikilink]]` in the tree into an anchor pointing at the
/// resolved page, and returns the outgoing links in source order,
/// deduplicated by target.
///
/// Comrak's own wikilink output is `<a href="{raw slug}">` — the raw slug is
/// not a URL on this site, so each node is replaced with inline HTML built
/// from the resolved target instead. Replacing rather than editing the node
/// in place is what buys the two states: an unresolved link renders as a
/// `<span>`, because a link to a page that does not exist has nowhere to go
/// and should not be clickable.
fn resolve_wikilinks<'a>(
    root: &'a AstNode<'a>,
    arena: &'a Arena<'a>,
    targets: &dyn LinkTargets,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<WikiLinkRef> {
    let mut links: Vec<WikiLinkRef> = Vec::new();

    // Collected up front: detaching a node mid-walk would cut the traversal
    // off from the rest of the tree.
    let wikilinks: Vec<&'a AstNode<'a>> = root
        .descendants()
        .filter(|node| matches!(node.data().value, NodeValue::WikiLink(_)))
        .collect();

    for node in wikilinks {
        let (target_slug, line) = {
            let data = node.data();
            let NodeValue::WikiLink(ref wikilink) = data.value else {
                unreachable!("filtered to wikilinks above");
            };
            (wikilink.url.trim().to_owned(), data.sourcepos.start)
        };
        let label = {
            let text = collect_text(node);
            if text.trim().is_empty() {
                target_slug.clone()
            } else {
                text
            }
        };

        let resolved = targets.resolve(&target_slug);
        let html = match &resolved {
            Some(target) => format!(
                r#"<a class="wikilink" href="{}" data-wikilink="{}" title="{}">{}</a>"#,
                escape_html(&target.href),
                escape_html(&target_slug),
                escape_html(&target.title),
                escape_html(&label),
            ),
            None => format!(
                r#"<span class="wikilink is-unresolved" data-wikilink="{}" title="No page with slug “{}” yet">{}</span>"#,
                escape_html(&target_slug),
                escape_html(&target_slug),
                escape_html(&label),
            ),
        };

        let replacement = arena.alloc(AstNode::new(std::cell::RefCell::new(Ast::new(
            NodeValue::HtmlInline(html),
            line,
        ))));
        node.insert_before(replacement);
        node.detach();

        if resolved.is_none() {
            diagnostics.push(Diagnostic {
                line: line.line,
                message: format!("`[[{target_slug}]]` links to a page that doesn't exist yet"),
            });
        }
        // First mention wins the label: a page linked twice is one edge, and
        // the graph names it by the first thing the author called it.
        if !links.iter().any(|l| l.target_slug == target_slug) {
            links.push(WikiLinkRef {
                target_slug,
                label,
                resolved: resolved.is_some(),
            });
        }
    }

    links
}

/// The visible text under `node`, which for a wikilink is its label.
fn collect_text<'a>(node: &'a AstNode<'a>) -> String {
    let mut out = String::new();
    for descendant in node.descendants() {
        if let NodeValue::Text(ref text) = descendant.data().value {
            out.push_str(text);
        }
    }
    out
}

// ── Directive preprocessor ────────────────────────────────────────────────────

/// Emit HTML for a parsed document. Text passes through untouched; directives are
/// rendered from the tree, so nesting is resolved once, by the parser.
fn render_nodes(nodes: &[Node], diagnostics: &mut Vec<Diagnostic>) -> String {
    let mut out = String::new();
    for node in nodes {
        match node {
            Node::Text(text) => out.push_str(text),
            Node::Directive(block) => {
                out.push_str(&render_directive(block, diagnostics));
                out.push('\n');
            }
        }
    }
    out
}

/// Render a container's children, reporting any child it doesn't understand.
fn render_children<F>(
    block: &Block,
    child: &str,
    diagnostics: &mut Vec<Diagnostic>,
    render_item: F,
) -> String
where
    F: Fn(&Block, &mut Vec<Diagnostic>) -> String,
{
    block.diagnose_unexpected_children(&[child], diagnostics);
    let children: Vec<&Block> = block.children_named(child).collect();
    children
        .into_iter()
        .map(|c| render_item(c, diagnostics))
        .collect()
}

fn render_directive(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let (name, arg, body, line) = (
        block.name.as_str(),
        block.arg.as_str(),
        block.body.as_str(),
        block.line,
    );
    match name {
        "aside" => render_aside(block, diagnostics),
        "callout" => render_callout(block, diagnostics),
        "quote" => render_quote(arg, body),
        "details" => render_details(arg, body),
        "diagram" | "svg" => render_diagram(body),
        "diagram-sequence" => render_diagram_sequence(block, diagnostics),
        "stack" => render_stack(body),
        "section" => format!(r#"<div class="section-label">{}</div>"#, escape_html(arg)),
        "cards" => render_cards(block, diagnostics),
        "matrix" => render_matrix(body),
        "accordion" => render_accordion(block, diagnostics),
        "grid" => render_grid(block, diagnostics),
        "signals" => render_signals(block, diagnostics),
        "tabs" => render_tabs(block, diagnostics),
        "timeline" => render_timeline(body, line, diagnostics),
        "icon-cards" => render_icon_cards(block, diagnostics),
        "uses-section" => render_uses_section(block, diagnostics),
        "now-status" => render_now_status(body),
        "now-progress" => render_now_progress(body),
        "now-chips" => render_now_chips(body),
        "now-reading" => render_now_reading(body),
        "portfolio-projects" => {
            r#"<div class="now-portfolio-slot"><div class="now-portfolio-label">portfolio projects</div></div>"#
                .to_string()
        }
        "eyebrow" => format!(r#"<div class="eyebrow">{}</div>"#, escape_html(arg)),
        "meta-pills" => render_meta_pills(body),
        "hero" => render_hero(block, diagnostics),
        "rainbow" => render_rainbow(block, diagnostics),
        "signal-list" => render_signal_list(block, diagnostics),
        "comm-table" => render_comm_table(block, diagnostics),
        "footer-links" => render_footer_links(body),
        "home-divider" => render_home_divider(),
        "featured-articles" => render_featured_slot("articles", arg, "featured articles"),
        "featured-projects" => render_featured_slot("projects", arg, "selected projects"),
        "mermaid" => format!(
            r#"<div class="mermaid-wrap"><pre class="mermaid">{}</pre></div>"#,
            escape_html(body.trim())
        ),
        "math" => format!(
            r#"<div class="math-block" data-math="display">{}</div>"#,
            escape_html(body.trim())
        ),
        _ => {
            // Unknown directive — pass through as a blockquote so nothing is lost, but
            // say so: a typo like `:::callou` otherwise renders as a silent blockquote.
            diagnostics.push(Diagnostic {
                line,
                message: format!("unknown directive `:::{name}` — rendered as a blockquote"),
            });
            format!(
                "<blockquote><p><strong>{}</strong>: {}</p></blockquote>",
                escape_html(name),
                escape_html(body)
            )
        }
    }
}

/// `:::hero "Eyebrow" "Title"` with a body of `lead` prose, then `label | value` pill
/// lines after a `---` separator. Mirrors the `PortfolioHero` component exactly, so a
/// project page authored in the editor is indistinguishable from the hand-built one.
fn render_hero(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let eyebrow = escape_html(args.text(0));
    // `[[…]]` in the title paints that run in the accent colour, matching the hand-built
    // hero where the second half of the project name is highlighted.
    let title = accent_highlight(args.text(1));

    let (lead_lines, pill_lines) = match block.body.split_once("\n---") {
        Some((lead, pills)) => (lead, pills),
        None => (block.body.as_str(), ""),
    };
    let lead = escape_html(lead_lines.trim());

    let mut pills = String::new();
    for line in pill_lines.lines() {
        let line = line.trim().trim_start_matches('-').trim();
        if line.is_empty() {
            continue;
        }
        let (label, value) = line.split_once('|').unwrap_or((line, ""));
        pills.push_str(&format!(
            r#"<span class="portfolio-pill"><strong>{}</strong> {}</span>"#,
            escape_html(label.trim()),
            escape_html(value.trim()),
        ));
    }

    format!(
        r#"<header class="portfolio-hero"><div class="now-eyebrow">{eyebrow}</div><h1 class="portfolio-title">{title}</h1><p class="portfolio-lead">{lead}</p><div class="portfolio-meta">{pills}</div></header>"#
    )
}

/// Escape a hero title, turning `[[run]]` into an accent-coloured span.
fn accent_highlight(title: &str) -> String {
    let mut out = String::with_capacity(title.len());
    let mut rest = title;
    while let Some(start) = rest.find("[[") {
        let Some(end) = rest[start + 2..].find("]]") else {
            break;
        };
        out.push_str(&escape_html(&rest[..start]));
        out.push_str(&format!(
            r#"<span style="color:var(--acc)">{}</span>"#,
            escape_html(&rest[start + 2..start + 2 + end])
        ));
        rest = &rest[start + 2 + end + 2..];
    }
    out.push_str(&escape_html(rest));
    out
}

/// `:::rainbow` — the five-band portfolio divider. Colours may be overridden:
/// `:::rainbow var(--acc) var(--blue) var(--purple) var(--warn) var(--faint)`.
fn render_rainbow(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    const DEFAULT: [&str; 5] = [
        "var(--warn)",
        "var(--purple)",
        "var(--blue)",
        "var(--acc)",
        "var(--faint)",
    ];
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let colors: Vec<String> = if args.is_empty() {
        DEFAULT.iter().map(|c| (*c).to_owned()).collect()
    } else {
        (0..args.len()).map(|i| args.text(i).to_owned()).collect()
    };
    let bands: String = colors
        .iter()
        .map(|c| format!(r#"<div style="background:{}"></div>"#, escape_html(c)))
        .collect();
    format!(r#"<div class="divider5 portfolio-rainbow">{bands}</div>"#)
}

/// `:::footer-links` — one link per line: `Label | /href`. An absolute URL opens in a
/// new tab, matching `PortfolioFooterLinks`.
fn render_footer_links(body: &str) -> String {
    let mut links = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Some((label, href)) = line.split_once('|') else {
            continue;
        };
        let (label, href) = (label.trim(), href.trim());
        let external = href.starts_with("http://") || href.starts_with("https://");
        let rel = if external {
            r#" target="_blank" rel="noopener noreferrer""#
        } else {
            ""
        };
        links.push_str(&format!(
            r#"<a href="{}"{rel} class="btn">{}</a>"#,
            escape_html(href),
            escape_html(label)
        ));
    }
    format!(r#"<div class="portfolio-footer-links">{links}</div>"#)
}

/// `:::signal-list` containing `:::sig tag class` blocks — the portfolio's tagged
/// design-signal list. Distinct from `:::signals`, which is the decision grid.
fn render_signal_list(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "sig", diagnostics, render_sig_item);
    format!(r#"<div class="signal-list">{inner}</div>"#)
}

fn render_sig_item(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `tag class` — e.g. `storage db`.
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let tag = escape_html(args.text(0));
    let class = escape_html(args.text(1));
    let text = escape_html(block.body.trim());
    format!(
        r#"<div class="signal-item"><span class="signal-tag {class}">{tag}</span><div class="signal-text">{text}</div></div>"#
    )
}

/// `:::comm-table` — service communication table. One row per line:
/// `call | protocol | protocol-class | pattern | failure handling`.
fn render_comm_table(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let mut rows = String::new();
    for (offset, raw) in block.body.lines().enumerate() {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        let cells: Vec<&str> = line.split('|').map(str::trim).collect();
        // A short row would silently shift every column left of it.
        let Ok([call, protocol, class, pattern, failure]) = <[&str; 5]>::try_from(cells.as_slice())
        else {
            diagnostics.push(Diagnostic {
                line: block.line + offset + 1,
                message: format!(
                    "comm-table row needs 5 fields separated by `|` (call, protocol, class, pattern, failure), found {}",
                    cells.len()
                ),
            });
            continue;
        };
        let protocol_cell = if class.is_empty() {
            escape_html(protocol)
        } else {
            format!(
                r#"<span class="tag-{}">{}</span>"#,
                escape_html(class),
                escape_html(protocol)
            )
        };
        rows.push_str(&format!(
            r#"<tr><td>{}</td><td>{protocol_cell}</td><td>{}</td><td>{}</td></tr>"#,
            escape_html(call),
            escape_html(pattern),
            escape_html(failure),
        ));
    }
    format!(
        r#"<div class="table-scroll-wide"><table class="comm-table"><thead><tr><th>call</th><th>protocol</th><th>pattern</th><th>failure handling</th></tr></thead><tbody>{rows}</tbody></table></div>"#
    )
}

/// `:::aside 🦀 "Ferris' hot tip"`
/// Renders the character aside used for personality callouts.
fn render_aside(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let emoji = args.word(0).unwrap_or("🦀");
    let title = match args.quoted(1) {
        Some(quoted) => quoted.to_owned(),
        None if args.len() > 1 => args.rest(1),
        None => "Ferris' hot tip".to_owned(),
    };
    let body_html = markdown_to_html(block.body.trim(), &Options::default());
    format!(
        r#"<div class="aside"><div class="avatar">{emoji}</div><div><div class="who">{title}</div><div class="say">{body_html}</div></div></div>"#
    )
}

/// `:::callout "Gotcha"` or, with a color family, `:::callout info "Heads up"`.
/// A leading variant keyword picks the accent colour (the only signal — no icon,
/// no label); absent → `warn` (the historical amber look).
fn render_callout(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    const VARIANTS: [&str; 6] = ["note", "info", "tip", "warn", "danger", "success"];
    let args = Args::parse(&block.arg, block.line, diagnostics);

    // A leading variant keyword picks the accent; anything else is part of the title.
    let variant = args
        .word(0)
        .filter(|w| VARIANTS.contains(w))
        .unwrap_or("warn");
    let skip = usize::from(args.word(0).is_some_and(|w| VARIANTS.contains(&w)));

    // The title is the first quoted argument; a legacy leading icon token is ignored.
    let title = match (0..args.len()).find_map(|i| args.quoted(i)) {
        Some(quoted) => quoted.to_owned(),
        None => args.rest(skip),
    };
    let body_html = markdown_to_html(block.body.trim(), &Options::default());
    format!(
        r#"<div class="callout callout-{variant}"><div class="ctitle">{icon}{title}</div>{body_html}</div>"#,
        icon = callout_icon(variant),
        title = escape_html(&title),
    )
}

/// The small glyph before a callout's title, one per variant (the Post board's set).
fn callout_icon(variant: &str) -> String {
    let paths = match variant {
        "info" | "note" => r#"<circle cx="8" cy="8" r="6"/><path d="M8 7.5v3.5M8 5v.01"/>"#,
        "tip" => r#"<path d="M6 13.5h4M8 2a4 4 0 0 0-2.5 7.1V11h5V9.1A4 4 0 0 0 8 2z"/>"#,
        "success" => r#"<circle cx="8" cy="8" r="6"/><path d="m5.5 8.2 1.8 1.8 3.4-3.6"/>"#,
        _ => r#"<path d="M8 2 14.5 13.5h-13z"/><path d="M8 6.5v3M8 11.5v.01"/>"#,
    };
    format!(
        r#"<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">{paths}</svg>"#
    )
}

/// `:::quote "Ada Lovelace — Notes, 1843"` — pull quote with optional attribution.
/// Body is rendered as markdown so emphasis/links work inside the quote.
fn render_quote(arg: &str, body: &str) -> String {
    let attribution = arg.trim().trim_matches('"');
    let inner = markdown_to_html(body.trim(), &Options::default());
    let cite = if attribution.is_empty() {
        String::new()
    } else {
        format!(
            r#"<figcaption class="pullquote-cite">{}</figcaption>"#,
            escape_html(attribution)
        )
    };
    format!(r#"<figure class="pullquote"><blockquote>{inner}</blockquote>{cite}</figure>"#)
}

/// `:::details "Show the exploit"` — native `<details>` disclosure (no JS needed).
/// Body is markdown; doubles as the spoiler primitive for CTF write-ups.
fn render_details(arg: &str, body: &str) -> String {
    let summary = arg.trim().trim_matches('"');
    let summary = if summary.is_empty() {
        "Details"
    } else {
        summary
    };
    let mut options = Options::default();
    options.extension.table = true;
    options.extension.strikethrough = true;
    let inner = markdown_to_html(body.trim(), &options);
    format!(
        r#"<details class="details"><summary>{}</summary><div class="details-body">{inner}</div></details>"#,
        escape_html(summary)
    )
}

/// Strips blank lines from hand-authored SVG so comrak keeps it as a single
/// raw-HTML block (a blank line would otherwise terminate the block and
/// mangle the rest). Content is owner-authored — the same trust level as the
/// raw HTML the renderer already passes through — so it's not otherwise altered.
fn compact_svg(body: &str) -> String {
    body.trim()
        .lines()
        .filter(|line| !line.trim().is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

/// `:::diagram` / `:::svg` — passthrough for hand-authored inline SVG, framed like
/// the other block figures. Authors use CSS vars (`var(--acc)`, `var(--mono)`, …),
/// which resolve inside SVG presentation attributes, so diagrams are theme-adaptive.
fn render_diagram(body: &str) -> String {
    format!(r#"<div class="diagram-wrap">{}</div>"#, compact_svg(body))
}

/// `:::diagram-sequence` — an ordered run of `:::step "caption"` SVGs a reader
/// steps through, drawn as the player block: a stage, a line saying what the
/// current step shows, Back / Next / Play / Restart, and a tick per step. No
/// inline JS handlers; `DocInteractive` wires the controls by class, same
/// approach as `render_tabs`. `:::diagram-sequence wide` lifts the reading-width cap
/// for a diagram that needs more room.
fn render_diagram_sequence(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    block.diagnose_unexpected_children(&["step"], diagnostics);
    let steps: Vec<&Block> = block.children_named("step").collect();
    if steps.is_empty() {
        diagnostics.push(Diagnostic {
            line: block.line,
            message: "diagram-sequence needs at least one :::step".to_owned(),
        });
        return String::new();
    }
    let wide = if block.arg.trim() == "wide" {
        " pl-wide"
    } else {
        ""
    };
    let count = steps.len();

    let mut stage = String::new();
    let mut ticks = String::new();
    let mut first_caption = String::new();
    for (i, step) in steps.iter().enumerate() {
        let args = Args::parse(&step.arg, step.line, diagnostics);
        let caption = escape_html(args.text(0));
        let (step_class, tick_class) = if i == 0 { (" on", " now") } else { ("", "") };
        if i == 0 {
            first_caption.clone_from(&caption);
        }
        stage.push_str(&format!(
            r#"<div class="pl-step{step_class}" data-index="{i}" data-say="{caption}">{}</div>"#,
            compact_svg(&step.body),
        ));
        ticks.push_str(&format!(
            r#"<button type="button" class="pl-tick{tick_class}" data-index="{i}" aria-label="Step {n}"></button>"#,
            n = i + 1,
        ));
    }

    format!(
        r#"<figure class="pl{wide}" data-count="{count}" tabindex="0" aria-label="Diagram, {count} steps">
<div class="pl-h"><span class="lab">diagram · {count} steps</span></div>
<div class="pl-body solo"><div class="pl-stage">{stage}</div></div>
<div class="pl-say" aria-live="polite"><b>STEP 1</b><span>{first_caption}</span></div>
<div class="pl-ctl"><button type="button" class="pl-back" disabled>{back}Back</button><button type="button" class="pl-next"{next_disabled}>Next{next}</button><button type="button" class="pl-play">Play</button><button type="button" class="pl-restart">Restart</button><span class="n">step 1 of {count}</span></div>
<div class="pl-ticks" role="group" aria-label="Steps">{ticks}<span class="pl-keys"><kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play</span></div>
</figure>"#,
        back = r#"<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5"/></svg>"#,
        next = r#"<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 2.5 8 6 4.5 9.5"/></svg>"#,
        next_disabled = if count == 1 { " disabled" } else { "" },
    )
}

/// `:::stack` — tech-stack grid (reuses the portfolio `.stack-grid` styling).
/// Body lines: `name | role`.
fn render_stack(body: &str) -> String {
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let (name, role) = line
            .split_once('|')
            .map(|(a, b)| (a.trim(), b.trim()))
            .unwrap_or((line, ""));
        items.push_str(&format!(
            r#"<div class="stack-item"><div class="stack-crate">{}</div><div class="stack-role">{}</div></div>"#,
            escape_html(name),
            escape_html(role),
        ));
    }
    format!(r#"<div class="stack-grid">{items}</div>"#)
}

/// `:::cards` — service / bounded-context card grid.
/// Inner body may contain `:::card color "Name" "Owns" "tags..."` sub-directives.
fn render_cards(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "card", diagnostics, render_card_item);
    format!(r#"<div class="service-grid">{inner}</div>"#)
}

fn render_card_item(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `color "Name" "Owns"`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let color = args.word(0).unwrap_or_default();
    let name = args.quoted(1).unwrap_or_default();
    let owns = args.quoted(2).unwrap_or_default();
    let body = &block.body;
    // Tags from body: one per line starting with `-`
    let tags: String = body
        .lines()
        .filter(|l| l.trim_start().starts_with('-'))
        .map(|l| {
            format!(
                r#"<span class="svc-tag">{}</span>"#,
                l.trim_start_matches([' ', '-']).trim()
            )
        })
        .collect();
    // Details: remaining non-tag lines
    let details = escape_html(
        &body
            .lines()
            .filter(|l| !l.trim_start().starts_with('-') && !l.trim().is_empty())
            .collect::<Vec<_>>()
            .join(" "),
    );
    format!(
        r#"<div class="svc-card {color}"><div class="svc-name">{name}</div><div class="svc-owns">{owns}</div><div class="svc-tags">{tags}</div><div class="svc-details">{details}</div></div>"#
    )
}

/// `:::matrix` — communication matrix. Body is a markdown table.
fn render_matrix(body: &str) -> String {
    // The body must be rendered to an HTML `<table>` here: the outer `<div>` makes
    // this a raw HTML block in the main pass, which comrak would otherwise leave
    // un-parsed (the table markdown would render as literal text).
    let mut options = Options::default();
    options.extension.table = true;
    let table_html = markdown_to_html(body, &options);
    format!(r#"<div class="comm-matrix-wrap">{table_html}</div>"#)
}

/// `:::accordion 1 "Phase title" "subtitle" [color] [open]`
fn render_accordion(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `1 "Phase title" "subtitle" [color] [open]`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let num: u32 = args.word(0).and_then(|w| w.parse().ok()).unwrap_or(0);
    let title = args.quoted(1).unwrap_or("Phase");
    let subtitle = args.quoted(2).unwrap_or_default();
    // A trailing `open` renders the phase expanded, as the hand-built portfolio pages do
    // for their first phase. `DocInteractive` toggles the same class on click.
    let expanded = (0..args.len()).any(|i| args.word(i) == Some("open"));
    let open = if expanded { " open" } else { "" };
    // An optional bare color word (`blue`/`purple`/`pink`/`green`/`warn`) picks a
    // `.phase-num` variant, mirroring `:::card`'s color arg — omit it for the default accent.
    let color = args.word(3).filter(|w| *w != "open").unwrap_or_default();

    let inner = render_children(block, "decision", diagnostics, render_decision_item);
    // Interactivity (toggling `.open`) is attached client-side by `DocInteractive`.
    format!(
        r#"<div class="phase{open}"><div class="phase-header"><div class="phase-num {color}">{num:02}</div><div><div class="phase-title">{title}</div><div class="phase-sub">{subtitle}</div></div></div><div class="phase-body"><div class="decision-grid">{inner}</div></div></div>"#
    )
}

/// `:::decision Title` / `:::signal Title` — the argument is free text, not structured,
/// so it is used verbatim rather than tokenised.
fn render_decision_item(block: &Block, _diagnostics: &mut Vec<Diagnostic>) -> String {
    let arg = block.arg.as_str();
    let escaped_body = escape_html(&block.body);
    format!(
        r#"<div class="decision"><div class="decision-title">{arg}</div><p>{escaped_body}</p></div>"#
    )
}

/// `:::grid` — infra / coverage grid.
fn render_grid(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "gitem", diagnostics, render_grid_item);
    format!(r#"<div class="coverage-grid">{inner}</div>"#)
}

/// `:::gitem Service name` — free text argument.
fn render_grid_item(block: &Block, _diagnostics: &mut Vec<Diagnostic>) -> String {
    let arg = block.arg.as_str();
    let escaped_body = escape_html(&block.body);
    format!(
        r#"<div class="cov-item"><div class="cov-service">{arg}</div><div class="cov-impl">{escaped_body}</div></div>"#
    )
}

/// `:::signals` — design-decision signals grid.
fn render_signals(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let inner = render_children(block, "signal", diagnostics, render_signal_item);
    format!(r#"<div class="decision-grid">{inner}</div>"#)
}

fn render_signal_item(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    render_decision_item(block, diagnostics)
}

/// `:::tabs` — engineering-depth tabs with concept-card panels.
/// Inner body: `:::tab "Label" … :::` blocks, each containing concept cards.
fn render_tabs(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let mut buttons = String::new();
    let mut panels = String::new();

    block.diagnose_unexpected_children(&["tab"], diagnostics);
    // Tab switching is wired client-side by `DocInteractive` (index-based), so the
    // buttons carry no inline handler.
    let tabs: Vec<&Block> = block.children_named("tab").collect();
    for (i, tab) in tabs.into_iter().enumerate() {
        let tab_args = Args::parse(&tab.arg, tab.line, diagnostics);
        let label = tab_args.text(0);
        let id = slug_id(label);
        let active = if i == 0 { " active" } else { "" };
        buttons.push_str(&format!(r#"<button class="tab{active}">{label}</button>"#));
        let cards = render_children(tab, "concept", diagnostics, render_concept_card);
        panels.push_str(&format!(
            r#"<div class="tab-panel{active}" id="tab-{id}"><div class="concept-grid">{cards}</div></div>"#
        ));
    }

    format!(r#"<div class="tabs-wrap"><div class="tabs">{buttons}</div>{panels}</div>"#)
}

fn render_concept_card(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `domain "Card name"`
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let domain = args.word(0).unwrap_or_default();
    let card_name = args.quoted(1).unwrap_or(&block.arg);
    let body = &block.body;
    let escaped_body = escape_html(body);
    format!(
        r#"<div class="concept-card"><span class="concept-domain {domain}">{domain}</span><div class="concept-name">{card_name}</div><div class="concept-desc">{escaped_body}</div></div>"#
    )
}

/// `:::timeline` — chronological entries.
/// Each line: `YEAR Title — description`
/// Separators accepted between a timeline entry's title and its description.
/// The em dash is the canonical form, but it is hard to type — accepting the hyphen
/// and en dash means the common typo renders correctly instead of silently dropping
/// the description into the title.
const TIMELINE_SEPARATORS: [&str; 3] = [" — ", " – ", " - "];

/// Icons a directive entry may carry, as inner SVG for a 24-grid stroke icon.
///
/// A fixed vocabulary rather than author-supplied SVG: the entry is markdown the
/// owner types, and accepting arbitrary markup there would put raw HTML into the
/// rendered page from a field that is otherwise plain text. Shared by
/// `:::timeline` and `:::icon-cards` so one name means one glyph everywhere.
const DIRECTIVE_ICONS: [(&str, &str); 11] = [
    (
        "home",
        r#"<path d="M3 12l2-2 7-7 7 7 2 2"/><path d="M5 10v10a1 1 0 001 1h12a1 1 0 001-1V10"/><path d="M9 21v-6h6v6"/>"#,
    ),
    (
        "work",
        r#"<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M8 8V6a4 4 0 018 0v2"/>"#,
    ),
    (
        "layers",
        r#"<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>"#,
    ),
    (
        "book",
        r#"<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>"#,
    ),
    (
        "shield",
        r#"<path d="M12 2l8 4v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-4z"/>"#,
    ),
    (
        "terminal",
        r#"<path d="M4 17l6-5-6-5"/><path d="M12 19h8"/>"#,
    ),
    ("flag", r#"<path d="M4 22V4h13l-2 4 2 4H4"/>"#),
    (
        "star",
        r#"<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>"#,
    ),
    (
        "chip",
        r#"<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>"#,
    ),
    (
        "network",
        r#"<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v5m0 0L6.8 17M12 12.5L17.2 17"/>"#,
    ),
    (
        "clock",
        r#"<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>"#,
    ),
];

fn directive_icon(name: &str) -> Option<&'static str> {
    DIRECTIVE_ICONS
        .iter()
        .find(|(key, _)| *key == name)
        .map(|(_, svg)| *svg)
}

/// Renders one 24-grid stroke icon.
fn icon_svg(svg: &str) -> String {
    format!(
        r#"<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{svg}</svg>"#
    )
}

/// `:::icon-cards` — a stack of `icon | Title | Description` cards.
///
/// `:::icon-cards accent` tints the icons with the page accent, which is what
/// separates a single "Currently" card from a list of equal-weight ones.
fn render_icon_cards(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    let accent = block.arg.trim() == "accent";
    let mut cards = String::new();

    for (offset, raw) in block.body.lines().enumerate() {
        let entry = raw.trim();
        if entry.is_empty() {
            continue;
        }
        let line = block.line + offset + 1;
        let fields: Vec<&str> = entry.split('|').map(str::trim).collect();
        let (icon_name, title, desc) = match fields.as_slice() {
            [i, t, d, ..] => (*i, *t, *d),
            [i, t] => (*i, *t, ""),
            _ => {
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "icon-cards entry `{entry}` needs `icon | Title | Description`, e.g. `clock | Currently | What I am working on.`"
                    ),
                });
                continue;
            }
        };

        // A wrong icon name shouldn't delete the card's content, so an unknown
        // one is reported and the card renders with an empty icon well.
        let icon = match directive_icon(icon_name) {
            Some(svg) => icon_svg(svg),
            None => {
                let known: Vec<&str> = DIRECTIVE_ICONS.iter().map(|(k, _)| *k).collect();
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "icon-cards entry `{entry}`: unknown icon `{icon_name}` — expected one of {}",
                        known.join(", ")
                    ),
                });
                String::new()
            }
        };

        cards.push_str(&format!(
            r#"<div class="icard"><div class="icard-icon">{icon}</div><div class="icard-body"><h3 class="icard-title">{title}</h3>{desc}</div></div>"#,
            title = escape_html(title),
            desc = if desc.is_empty() {
                String::new()
            } else {
                format!(r#"<p class="icard-desc">{}</p>"#, escape_html(desc))
            }
        ));
    }

    format!(
        r#"<div class="icard-stack{accent}">{cards}</div>"#,
        accent = if accent { " is-accent" } else { "" }
    )
}

/// One parsed timeline entry, before it is turned into markup.
struct TimelineEntry {
    year: String,
    title: String,
    desc: String,
    icon: Option<&'static str>,
    current: bool,
}

/// Splits one entry line into its fields.
///
/// Two forms, because the richer one arrived after people had already written
/// timelines in the plain one:
///   - `2026 genuine.dev — built this site`            (year, then free text)
///   - `2026 | genuine.dev | Built this site. | home | current`  (pipe fields,
///     the same convention `:::uses-section` and `:::now-status` already use)
///
/// The pipe form is detected by the presence of a `|`, so a description
/// containing an em dash can't be mistaken for the other form.
fn parse_timeline_entry(
    entry: &str,
    line: usize,
    diagnostics: &mut Vec<Diagnostic>,
) -> Option<TimelineEntry> {
    if entry.contains('|') {
        let fields: Vec<&str> = entry.split('|').map(str::trim).collect();
        let year = fields[0];
        let title = fields.get(1).copied().unwrap_or("");
        if year.is_empty() || title.is_empty() {
            diagnostics.push(Diagnostic {
                line,
                message: format!(
                    "timeline entry `{entry}` needs a year and a title, e.g. `2026 | genuine.dev | Built this site. | home | current`"
                ),
            });
            return None;
        }

        let desc = fields.get(2).copied().unwrap_or("");
        let mut icon = None;
        let mut current = false;
        for field in fields.iter().skip(3).filter(|f| !f.is_empty()) {
            if *field == "current" {
                current = true;
            } else if let Some(svg) = directive_icon(field) {
                icon = Some(svg);
            } else {
                let known: Vec<&str> = DIRECTIVE_ICONS.iter().map(|(k, _)| *k).collect();
                diagnostics.push(Diagnostic {
                    line,
                    message: format!(
                        "timeline entry `{entry}`: unknown field `{field}` — expected `current` or an icon ({})",
                        known.join(", ")
                    ),
                });
            }
        }

        return Some(TimelineEntry {
            year: year.to_owned(),
            title: title.to_owned(),
            desc: desc.to_owned(),
            icon,
            current,
        });
    }

    let Some((year, rest)) = entry.split_once(' ') else {
        diagnostics.push(Diagnostic {
            line,
            message: format!(
                "timeline entry `{entry}` needs a year and a title, e.g. `2026 genuine.dev — built this site`"
            ),
        });
        return None;
    };

    // A description is optional — an em-dash-separated entry gets one, a bare
    // `year title` entry is equally valid and renders with just the title.
    let (title, desc) = TIMELINE_SEPARATORS
        .iter()
        .find_map(|sep| rest.split_once(sep))
        .unwrap_or((rest, ""));

    Some(TimelineEntry {
        year: year.to_owned(),
        title: title.trim().to_owned(),
        desc: desc.trim().to_owned(),
        icon: None,
        current: false,
    })
}

/// `:::timeline` — one entry per line, newest first.
///
/// The first entry is highlighted as the current one unless another is explicitly
/// marked `current`: a timeline's top row is where the reader looks for "and now",
/// and making that automatic means an existing timeline gains it without an edit.
fn render_timeline(body: &str, open_line: usize, diagnostics: &mut Vec<Diagnostic>) -> String {
    let mut entries: Vec<TimelineEntry> = body
        .lines()
        .enumerate()
        .filter(|(_, raw)| !raw.trim().is_empty())
        // Entries start on the line after the opening `:::timeline`.
        .filter_map(|(offset, raw)| {
            parse_timeline_entry(raw.trim(), open_line + offset + 1, diagnostics)
        })
        .collect();

    if !entries.iter().any(|e| e.current)
        && let Some(first) = entries.first_mut()
    {
        first.current = true;
    }

    let items: String = entries
        .iter()
        .map(|entry| {
            let icon = entry.icon.unwrap_or_else(|| {
                directive_icon(if entry.current { "star" } else { "layers" }).unwrap_or("")
            });
            format!(
                r#"<div class="tl-item{current}"><div class="tl-icon">{icon}</div><div class="tl-body"><div class="tl-top"><span class="tl-title">{title}</span><span class="tl-year">{year}</span></div>{desc}</div></div>"#,
                current = if entry.current { " current" } else { "" },
                icon = icon_svg(icon),
                title = escape_html(&entry.title),
                year = escape_html(&entry.year),
                desc = if entry.desc.is_empty() {
                    String::new()
                } else {
                    format!(r#"<p class="tl-desc">{}</p>"#, escape_html(&entry.desc))
                }
            )
        })
        .collect();

    format!(r#"<div class="timeline">{items}</div>"#)
}

/// `:::uses-section #f0703c Languages` — gear list for `/uses`.
/// Body lines: `Name | Description | frequency-tag`
fn render_uses_section(block: &Block, diagnostics: &mut Vec<Diagnostic>) -> String {
    // `#f0703c Security and bug bounty` — a colour, then the title as free text.
    // `rsplit_once(' ')` used to title this section "bounty".
    let args = Args::parse(&block.arg, block.line, diagnostics);
    let (color, title) = match args.len() {
        0 => ("var(--acc)".to_owned(), String::new()),
        1 => ("var(--acc)".to_owned(), args.text(0).to_owned()),
        _ => (args.text(0).to_owned(), args.rest(1)),
    };
    let (color, title) = (color.as_str(), title.as_str());
    let body = &block.body;
    let id = slug_id(title);
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(3, '|').map(str::trim).collect();
        let (name, desc, tag) = match parts.as_slice() {
            [n, d, t] => (*n, *d, *t),
            [n, d] => (*n, *d, ""),
            _ => continue,
        };
        items.push_str(&format!(
            r#"<div class="uses-item"><div class="ui-name">{name}</div><div class="ui-desc">{desc}</div><span class="ui-tag">{tag}</span></div>"#
        ));
    }
    format!(
        r#"<div id="{id}"><h2 class="uses-h2"><div class="uses-h2-bar" style="background:{color}"></div>{title}</h2>{items}</div>"#
    )
}

/// `:::now-status` — two-up status cards on `/now`.
/// Lines: `label | value | sub | purple|warn|acc`
fn render_now_status(body: &str) -> String {
    let mut cards = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(4, '|').map(str::trim).collect();
        let (label, value, sub, variant) = match parts.as_slice() {
            [l, v, s, var] => (*l, *v, *s, *var),
            [l, v, s] => (*l, *v, *s, "acc"),
            _ => continue,
        };
        let val_class = match variant {
            "acc" => " nsc-val-acc",
            "purple" => " nsc-val-purple",
            "warn" => " nsc-val-warn",
            _ => "",
        };
        cards.push_str(&format!(
            r#"<div class="now-status-card"><div class="nsc-label">{label}</div><div class="nsc-val{val_class}">{value}</div><div class="nsc-sub">{sub}</div></div>"#
        ));
    }
    format!(r#"<div class="now-status-grid">{cards}</div>"#)
}

/// `:::now-progress` — roadmap progress bars on `/now`.
/// Lines: `label | percent | acc|blue|purple|warn`. Optional first line `# title` overrides the section label.
fn render_now_progress(body: &str) -> String {
    let mut lines: Vec<&str> = body
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    let mut title = "roadmap progress";
    if let Some(first) = lines.first()
        && let Some(rest) = first.strip_prefix('#')
    {
        title = rest.trim();
        lines.remove(0);
    }

    let mut items = String::new();
    for line in lines {
        let parts: Vec<&str> = line.splitn(3, '|').map(str::trim).collect();
        if parts.len() < 2 {
            continue;
        }
        let label = parts[0];
        let pct = parts[1]
            .trim_end_matches('%')
            .parse::<u32>()
            .unwrap_or(0)
            .min(100);
        let color = match parts.get(2).copied().unwrap_or("acc") {
            "blue" => "var(--blue)",
            "purple" => "var(--purple)",
            "warn" => "var(--warn)",
            _ => "var(--acc)",
        };
        items.push_str(&format!(
            r#"<div class="now-prog-item"><span class="npi-label">{label}</span><div class="npi-bar-wrap"><div class="npi-bar" style="width:{pct}%;background:{color};"></div></div><span class="npi-pct">{pct}%</span></div>"#,
            label = escape_html(label),
        ));
    }

    format!(
        r#"<div class="now-prog-block"><div class="now-prog-label">{title}</div><div class="now-prog-list">{items}</div></div>"#,
        title = escape_html(title),
    )
}

/// `:::now-chips` — pill row; prefix line with `*` for accent styling.
fn render_now_chips(body: &str) -> String {
    let mut chips = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let (accent, text) = if let Some(rest) = line.strip_prefix('*') {
            (true, rest.trim())
        } else {
            (false, line)
        };
        let class = if accent {
            "now-chip now-acc"
        } else {
            "now-chip"
        };
        chips.push_str(&format!(r#"<span class="{class}">{text}</span>"#));
    }
    format!(r#"<div class="now-chip-row">{chips}</div>"#)
}

/// `:::now-reading` — book rows. Lines: `color | title | author | progress`
fn render_now_reading(body: &str) -> String {
    let mut items = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(4, '|').map(str::trim).collect();
        if parts.len() < 4 {
            continue;
        }
        items.push_str(&format!(
            r#"<div class="now-reading"><div class="nr-spine" style="background:{}"></div><div><div class="nr-title">{}</div><div class="nr-author">{}</div><div class="nr-progress">{}</div></div></div>"#,
            escape_html(parts[0]),
            escape_html(parts[1]),
            escape_html(parts[2]),
            escape_html(parts[3]),
        ));
    }
    if items.is_empty() {
        return items;
    }
    format!(r#"<div class="now-reading-list">{items}</div>"#)
}

/// `:::meta-pills` — label | value rows rendered as `.meta-pill` spans.
fn render_meta_pills(body: &str) -> String {
    let mut pills = String::new();
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parts: Vec<&str> = line.splitn(2, '|').map(str::trim).collect();
        let (label, value) = match parts.as_slice() {
            [l, v] => (*l, *v),
            [l] => (*l, ""),
            _ => continue,
        };
        pills.push_str(&format!(
            r#"<span class="meta-pill"><strong>{label}</strong> {value}</span>"#
        ));
    }
    format!(r#"<div class="meta-row">{pills}</div>"#)
}

fn render_home_divider() -> String {
    r#"<div class="divider5"><div style="background:var(--warn)"></div><div style="background:var(--purple)"></div><div style="background:var(--blue)"></div><div style="background:var(--acc)"></div><div style="background:var(--faint)"></div></div>"#.to_string()
}

fn render_featured_slot(slot: &str, arg: &str, default_label: &str) -> String {
    let label = if arg.is_empty() { default_label } else { arg };
    format!(r#"<div class="home-featured-slot" data-slot="{slot}" data-label="{label}"></div>"#)
}

// ── Sub-directive helper ──────────────────────────────────────────────────────

// ── Fenced code blocks (syntect) ──────────────────────────────────────────────

impl MarkdownRenderer {
    /// Replace ```` ```lang filename="…" highlight="…" ```` fences with the themed
    /// `.code` layout, syntax-highlighted line by line via syntect.
    /// Replace fenced code with highlighted HTML, and return a map from each output
    /// line to the source line it came from.
    ///
    /// A fence collapses many source lines into a block of HTML, so without this map
    /// every diagnostic after the first code block would point at the wrong line.
    fn preprocess_code_blocks(&self, src: &str) -> (String, Vec<usize>, Vec<CodeBlock>) {
        let mut out = String::with_capacity(src.len());
        let mut source_line_of_output_line: Vec<usize> = Vec::new();
        let mut code_blocks = Vec::new();
        let mut lines = src.lines().enumerate();

        while let Some((index, line)) = lines.next() {
            let source_line = index + 1;
            let Some(info) = line.trim_start().strip_prefix("```") else {
                out.push_str(line);
                out.push('\n');
                source_line_of_output_line.push(source_line);
                continue;
            };

            let mut body: Vec<&str> = Vec::new();
            for (_, l) in lines.by_ref() {
                if l.trim_start().starts_with("```") {
                    break;
                }
                body.push(l);
            }
            let fence = parse_code_fence(info.trim());
            let code = body.join("\n");
            code_blocks.push(CodeBlock {
                language: fence.language.clone(),
                filename: fence.filename.clone(),
                code: code.clone(),
            });
            let html = self.render_code_block(fence, &code);
            // Every line the fence emits points back at its opening line.
            let emitted = html.matches('\n').count() + 1;
            out.push_str(&html);
            out.push('\n');
            source_line_of_output_line.extend(std::iter::repeat_n(source_line, emitted));
        }
        (out, source_line_of_output_line, code_blocks)
    }

    fn render_code_block(&self, fence: CodeFence, code: &str) -> String {
        let CodeFence {
            language,
            filename,
            highlight,
            wrap,
            line_numbers,
        } = fence;

        if language.eq_ignore_ascii_case("ansi") || language.eq_ignore_ascii_case("terminal") {
            return render_ansi_block(code, filename, highlight, wrap, line_numbers);
        }

        let syntax = self
            .syntax_set
            .find_syntax_by_token(&language)
            .unwrap_or_else(|| self.syntax_set.find_syntax_plain_text());
        // Classed spans (not a fixed syntect `Theme`'s literal RGB) so code blocks pick up
        // colors from the active site theme's CSS vars instead of always rendering the
        // same syntax colors regardless of light/dark or which theme is selected.
        let mut parse_state = ParseState::new(syntax);
        let mut scope_stack = ScopeStack::new();
        // `line_tokens_to_classed_spans` is designed for one continuous HTML string across
        // all lines — a scope spanning several source lines (e.g. a `{ }` block) opens a
        // `<span>` on one line's output and only closes it on a later line's. We instead wrap
        // every line in its own `.code-txt`, which must be independently well-formed, so we
        // track the exact opening-tag text still open at each line boundary (carry_open) and
        // replay it: reopen at the start of the next line, close out at the end of this one.
        let mut carry_open: Vec<String> = Vec::new();

        let code = code.trim_end_matches('\n');
        let line_count = code.lines().count().max(1);
        let ln_width = line_count.to_string().len().max(2);

        let mut pre = String::new();
        for (i, raw_line) in LinesWithEndings::from(code).enumerate() {
            let line_no = i + 1;
            let hl = if highlight.contains(&line_no) {
                " hl"
            } else {
                ""
            };
            let mut line_html = format!(
                r#"<span class="code-line{hl}" data-line="{line_no}"><span class="ln">{line_no}</span><span class="code-txt">"#
            );
            for tag in &carry_open {
                line_html.push_str(tag);
            }

            let ops = parse_state
                .parse_line(raw_line, &self.syntax_set)
                .unwrap_or_default();
            let (classed, _depth) =
                line_tokens_to_classed_spans(raw_line, &ops, ClassStyle::Spaced, &mut scope_stack)
                    .unwrap_or_default();
            if classed.trim().is_empty() && carry_open.is_empty() {
                line_html.push_str("<span>&nbsp;</span>");
            } else {
                // `carry_open` mirrors exactly what's open at any scanning point, whether it
                // was opened on this line or replayed from a previous one: every `<span
                // class="...">` pushes, every `</span>` pops. Scanning for these substrings is
                // reliable because syntect HTML-escapes real `<`/`>` in the source, so a
                // literal `<span`/`</span>` in the string can only be a tag it emitted.
                let mut rest = classed.as_str();
                while let Some(next) = find_next_span_tag(rest) {
                    match next {
                        SpanTag::Open(tag, after) => {
                            carry_open.push(tag.to_owned());
                            rest = after;
                        }
                        SpanTag::Close(after) => {
                            carry_open.pop();
                            rest = after;
                        }
                    }
                }
                let classed_no_nl = classed.replace(['\n', '\r'], "");
                line_html.push_str(&classed_no_nl);
                line_html.push_str(&"</span>".repeat(carry_open.len()));
            }

            line_html.push_str("</span></span>");
            pre.push_str(&line_html);
        }
        let pre = pre.trim_end_matches('\n');

        code_block_shell(
            CodeShell {
                filename: filename.as_deref(),
                language: &language,
                wrap,
                line_numbers,
                ln_width,
            },
            code,
            pre,
        )
    }
}

/// Renders a ` ```ansi `/` ```terminal ` fence — real captured terminal output
/// (`cargo build --color=always 2>&1`, `cargo test`, etc.), not a language
/// syntect knows how to tokenize. Same `.chead`/gutter/`<pre>` shell as
/// `render_code_block` for visual consistency, but each line's SGR escape
/// codes are converted to real color/weight/decoration instead of being
/// syntax-highlighted.
///
/// Colors resolve through the site's own theme tokens (`ansi-to-html`'s
/// default output is `color:var(--red,#a00)` etc. — the CSS variable names
/// it emits for the 16 ANSI colors are aliased onto `--red`/`--warn`/`--acc`/
/// etc. in `_tokens.scss`), so a pasted `rustc` error picks up the reader's
/// active theme instead of hardcoded ANSI hex that might not read well
/// against it.
///
/// Deliberately per-line, not whole-block: converting the entire block in one
/// pass would let an unclosed SGR sequence's styling bleed across a line
/// boundary, but splitting *that* HTML back into `.code-line` wrappers (for
/// the shared gutter/highlight-line machinery) risks cutting a still-open
/// `<span>` in half — the same problem `render_code_block`'s `carry_open`
/// solves for syntect, which isn't reproducible against a black-box
/// converter. In practice this is a non-issue: well-behaved CLI output
/// (`rustc`, `cargo`, `clippy`) resets styling before every newline.
fn render_ansi_block(
    code: &str,
    filename: Option<String>,
    highlight: HashSet<usize>,
    wrap: bool,
    line_numbers: bool,
) -> String {
    let code = code.trim_end_matches('\n');
    let line_count = code.lines().count().max(1);
    let ln_width = line_count.to_string().len().max(2);

    let mut pre = String::new();
    for (i, raw_line) in code.lines().enumerate() {
        let line_no = i + 1;
        let hl = if highlight.contains(&line_no) {
            " hl"
        } else {
            ""
        };
        // A malformed/unsupported escape sequence degrades to plain escaped
        // text for that line rather than failing the whole block — consistent
        // with every other directive here: a rendering hiccup is never fatal.
        let converted = ansi_to_html::convert(raw_line).unwrap_or_else(|_| escape_html(raw_line));
        let body = if converted.trim().is_empty() {
            "<span>&nbsp;</span>".to_owned()
        } else {
            converted
        };
        pre.push_str(&format!(
            r#"<span class="code-line{hl}" data-line="{line_no}"><span class="ln">{line_no}</span><span class="code-txt">{body}</span></span>"#
        ));
    }

    // Copy button grabs the plain text a reader would actually want to paste
    // (into a search, an issue, a shell) — not raw ANSI escape bytes.
    let plain = strip_ansi_escapes::strip_str(code);
    code_block_shell(
        CodeShell {
            filename: filename.as_deref(),
            language: "terminal",
            wrap,
            line_numbers,
            ln_width,
        },
        &plain,
        &pre,
    )
}

/// How a code block's frame is drawn, from its fence attributes.
struct CodeShell<'a> {
    filename: Option<&'a str>,
    language: &'a str,
    wrap: bool,
    line_numbers: bool,
    ln_width: usize,
}

/// The frame every code block shares: a header with the file name (when the fence
/// names one), the language and a copy button, then the lines.
///
/// Presentation flags carried by the fence attrs (`wrap`, `linenos`) become classes the
/// frontend CSS reacts to: `.wrap` soft-wraps long lines, `.nolines` hides the gutter.
fn code_block_shell(shell: CodeShell<'_>, copy_text: &str, pre: &str) -> String {
    let mut classes = String::from("code");
    if shell.wrap {
        classes.push_str(" wrap");
    }
    if !shell.line_numbers {
        classes.push_str(" nolines");
    }
    let file = shell
        .filename
        .map(|name| format!(r#"<span class="cfile">{}</span>"#, escape_html(name)))
        .unwrap_or_default();
    let language = if shell.language.is_empty() {
        String::new()
    } else {
        format!(
            r#"<span class="clang">{}</span>"#,
            escape_html(shell.language)
        )
    };
    // Raw source lives in `data-copy` so the copy button never grabs line numbers.
    // Newlines must be entity-encoded — literal breaks in attributes split comrak's HTML pass.
    format!(
        r#"<div class="{classes}"><div class="chead">{file}{language}<span class="csp"></span><button type="button" class="ccopy" data-copy="{copy}">Copy</button></div><pre style="--code-ln-col:{ln_width}ch">{pre}</pre></div>"#,
        copy = encode_attr_value(copy_text),
        ln_width = shell.ln_width,
    )
}

struct CodeFence {
    language: String,
    filename: Option<String>,
    highlight: HashSet<usize>,
    wrap: bool,
    line_numbers: bool,
}

/// Parse a fence info string: `rust filename="queue.rs" highlight="1,3-5" wrap="true" linenos="false"`.
fn parse_code_fence(info: &str) -> CodeFence {
    let language = info
        .split_whitespace()
        .next()
        .filter(|t| !t.contains('='))
        .unwrap_or("")
        .to_owned();

    CodeFence {
        language,
        filename: fence_attr(info, "filename"),
        highlight: fence_attr(info, "highlight")
            .map(|h| parse_line_ranges(&h))
            .unwrap_or_default(),
        wrap: fence_attr(info, "wrap").as_deref() == Some("true"),
        // Line numbers are on by default; only an explicit `linenos="false"` hides them.
        line_numbers: fence_attr(info, "linenos").as_deref() != Some("false"),
    }
}

/// Pull a `key="value"` attribute out of a fence info string.
fn fence_attr(info: &str, key: &str) -> Option<String> {
    let start = info.find(&format!("{key}=\""))? + key.len() + 2;
    let len = info[start..].find('"')?;
    Some(info[start..start + len].to_owned())
}

/// `"1,3-5"` → {1, 3, 4, 5}.
fn parse_line_ranges(spec: &str) -> HashSet<usize> {
    let mut lines = HashSet::new();
    for part in spec.split(',') {
        let part = part.trim();
        match part.split_once('-') {
            Some((a, b)) => {
                if let (Ok(a), Ok(b)) = (a.trim().parse(), b.trim().parse::<usize>()) {
                    lines.extend(a..=b);
                }
            }
            None => {
                if let Ok(n) = part.parse() {
                    lines.insert(n);
                }
            }
        }
    }
    lines
}

// ── Utilities ─────────────────────────────────────────────────────────────────

/// One `<span class="...">` or `</span>` tag found while scanning a classed-spans string,
/// used to track scope nesting across the artificial per-line boundaries `render_code_block`
/// wraps around syntect's naturally-continuous output. See its call site for why.
enum SpanTag<'a> {
    Open(&'a str, &'a str),
    Close(&'a str),
}

/// Finds the next `<span class="...">` or `</span>` in `s`, returning the matched tag (for
/// `Open`, the exact tag text to replay verbatim) and the remaining unscanned string. `None`
/// once no more tags are found. Safe to scan for these substrings literally: syntect
/// HTML-escapes real `<`/`>` characters from the source, so any literal `<span`/`</span>` in
/// the string can only be a tag it emitted, never source text.
fn find_next_span_tag(s: &str) -> Option<SpanTag<'_>> {
    let open_pos = s.find("<span");
    let close_pos = s.find("</span>");
    match (open_pos, close_pos) {
        (Some(o), Some(c)) if o < c => find_open_tag_at(s, o),
        (Some(_), Some(c)) => Some(SpanTag::Close(&s[c + "</span>".len()..])),
        (Some(o), None) => find_open_tag_at(s, o),
        (None, Some(c)) => Some(SpanTag::Close(&s[c + "</span>".len()..])),
        (None, None) => None,
    }
}

fn find_open_tag_at(s: &str, start: usize) -> Option<SpanTag<'_>> {
    let end = s[start..].find('>')? + start + 1;
    Some(SpanTag::Open(&s[start..end], &s[end..]))
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// HTML attribute value: escape + keep newlines off the wire as `&#10;`.
fn encode_attr_value(s: &str) -> String {
    escape_html(s).replace('\r', "").replace('\n', "&#10;")
}

fn slug_id(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .to_owned()
}

/// ~200 words per minute, minimum 1.
fn reading_time(markdown: &str) -> i32 {
    let words = markdown.split_whitespace().count();
    ((words as f64 / 200.0).ceil() as i32).max(1)
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod wikilink_tests {
    use super::*;
    use crate::app::ports::{LinkTarget, NoLinkTargets};

    /// Knows one page, so every test can exercise both the resolved and the
    /// unresolved branch without a second fixture.
    struct OnePage;

    impl LinkTargets for OnePage {
        fn resolve(&self, slug: &str) -> Option<LinkTarget> {
            (slug == "ownership").then(|| LinkTarget {
                href: "/wiki/rust/ownership".to_owned(),
                title: "Ownership".to_owned(),
            })
        }
    }

    fn render(markdown: &str) -> Rendered {
        MarkdownRenderer::new().render(markdown, &OnePage)
    }

    #[test]
    fn a_resolved_wikilink_becomes_an_anchor_to_the_public_path() {
        let out = render("See [[ownership]] for details.");
        assert!(
            out.html
                .contains(r#"<a class="wikilink" href="/wiki/rust/ownership""#),
            "{}",
            out.html
        );
        assert!(out.html.contains(">ownership</a>"), "{}", out.html);
        assert!(out.diagnostics.is_empty());
    }

    #[test]
    fn a_label_after_the_pipe_is_what_the_reader_sees() {
        let out = render("See [[ownership|how borrowing works]].");
        assert!(
            out.html.contains(">how borrowing works</a>"),
            "{}",
            out.html
        );
        assert_eq!(out.links[0].target_slug, "ownership");
        assert_eq!(out.links[0].label, "how borrowing works");
    }

    #[test]
    fn an_unresolved_wikilink_is_not_clickable_and_reports_a_diagnostic() {
        let out = render("See [[not-written-yet]].");
        assert!(
            out.html.contains(r#"<span class="wikilink is-unresolved"#),
            "{}",
            out.html
        );
        assert!(
            !out.html.contains(r#"href="not-written-yet"#),
            "{}",
            out.html
        );
        assert_eq!(out.diagnostics.len(), 1);
        assert!(out.diagnostics[0].message.contains("not-written-yet"));
        assert!(!out.links[0].resolved);
    }

    #[test]
    fn a_wikilink_inside_a_code_span_stays_literal() {
        // The whole reason wikilinks are parsed by comrak rather than by a
        // pass of our own: a post *about* wikilink syntax must be able to
        // show the syntax without it turning into a link.
        let out = render("Write `[[ownership]]` to link a page.");
        assert!(!out.html.contains("class=\"wikilink\""), "{}", out.html);
        assert!(out.links.is_empty());
    }

    #[test]
    fn a_wikilink_inside_a_fenced_code_block_stays_literal() {
        let out = render("```md\n[[ownership]]\n```\n");
        assert!(!out.html.contains("class=\"wikilink\""), "{}", out.html);
        assert!(out.links.is_empty());
    }

    #[test]
    fn the_same_target_twice_is_one_outgoing_link() {
        let out = render("[[ownership]] and again [[ownership|second time]].");
        assert_eq!(out.links.len(), 1);
        // First mention wins the label — the edge is named once.
        assert_eq!(out.links[0].label, "ownership");
    }

    #[test]
    fn a_wikilink_label_is_escaped_rather_than_injected_as_html() {
        let out = render("[[ownership|<script>alert(1)</script>]]");
        assert!(!out.html.contains("<script>"), "{}", out.html);
        assert!(out.html.contains("&lt;script&gt;"), "{}", out.html);
    }

    #[test]
    fn without_a_corpus_every_wikilink_is_an_unresolved_stub() {
        let out = MarkdownRenderer::new().render("[[ownership]]", &NoLinkTargets);
        assert!(out.html.contains("is-unresolved"), "{}", out.html);
    }

    #[test]
    fn a_hero_titles_double_brackets_stay_an_accent_run_not_a_link() {
        // `:::hero` claimed `[[…]]` first, as "paint this run in the accent
        // colour". The two survive together only because directives are
        // preprocessed into HTML before comrak parses anything — so comrak
        // never sees a hero's brackets. Pinned here because that ordering is
        // load-bearing and nothing else would fail if it changed.
        let out = render(":::hero \"eyebrow\" \"NotiQ — [[ownership]]\"\nlead\n:::\n");
        assert!(out.html.contains("portfolio-title"), "{}", out.html);
        assert!(!out.html.contains("class=\"wikilink\""), "{}", out.html);
        assert!(out.links.is_empty());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::NoLinkTargets;

    #[test]
    fn highlights_fenced_code() {
        let out = MarkdownRenderer::new().render("```rust\nlet x = 1;\n```", &NoLinkTargets);
        // syntect emits classed spans (themed via CSS, not inline colors); our wrapper
        // adds `.code` chrome around them.
        assert!(out.html.contains("class=\"code\""));
        assert!(out.html.contains("class=\"ccopy\""));
        assert!(out.html.contains("class=\"ln\""));
        assert!(
            out.html.contains("class=\"storage type rust\""),
            "{}",
            out.html
        );
        assert!(!out.html.contains("style=\"color:#"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_converts_sgr_color_codes_to_theme_variables() {
        let md = "```ansi\n\x1b[31merror[E0502]\x1b[0m: cannot borrow\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("var(--red"), "{}", out.html);
        assert!(out.html.contains("error[E0502]"), "{}", out.html);
        // The escape bytes themselves must never reach the page.
        assert!(!out.html.contains('\x1b'), "{}", out.html);
    }

    #[test]
    fn ansi_fence_bold_becomes_a_real_tag_not_a_color_hack() {
        let md = "```ansi\n\x1b[1mbold text\x1b[0m\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<b>bold text</b>"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_reuses_the_same_chrome_as_a_regular_code_block() {
        let md = "```ansi filename=\"cargo build\"\nplain line\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"<span class="cfile">cargo build</span>"#)
        );
        assert!(out.html.contains("class=\"ccopy\""));
        assert!(out.html.contains("class=\"ln\""));
    }

    #[test]
    fn terminal_is_an_alias_for_ansi() {
        let md = "```terminal\n\x1b[32mok\x1b[0m\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("var(--green"), "{}", out.html);
    }

    #[test]
    fn ansi_fence_copy_button_gets_plain_text_not_escape_codes() {
        let md = "```ansi\n\x1b[31merror\x1b[0m: bad thing\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html.contains(r#"data-copy="error: bad thing""#),
            "{}",
            out.html
        );
    }

    #[test]
    fn ansi_fence_highlight_attr_still_marks_the_line() {
        let md = "```ansi highlight=\"2\"\nfirst\nsecond\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="code-line hl""#), "{}", out.html);
    }

    #[test]
    fn ansi_fence_malformed_escape_degrades_to_plain_text_instead_of_failing() {
        // An incomplete/invalid CSI sequence must never take down the whole render.
        let md = "```ansi\n\x1b[9999999999999999999mnot a real code\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("not a real code"), "{}", out.html);
    }

    #[test]
    fn powershell_fences_are_actually_highlighted_not_plain_text() {
        // Syntect's own bundled defaults don't include PowerShell — this would
        // silently fall back to `text plain` without the `two-face` syntax set.
        let out =
            MarkdownRenderer::new().render("```powershell\n# comment\n$x = 1\n```", &NoLinkTargets);
        assert!(!out.html.contains("text plain"), "{}", out.html);
        assert!(out.html.contains("comment"), "{}", out.html);
    }

    #[test]
    fn code_fence_attrs_set_filename_and_highlight() {
        let md = "```rust filename=\"queue.rs\" highlight=\"2\"\nlet a = 1;\nlet b = 2;\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<span class="cfile">queue.rs</span>"#));
        assert!(out.html.contains(r#"class="code-line hl""#));
        assert!(out.html.contains(r#"class="code-txt""#));
        assert!(!out.html.contains("</div></p>"));
        assert!(
            out.html
                .contains(r#"data-copy="let a = 1;&#10;let b = 2;""#)
        );
    }

    #[test]
    fn code_fence_blank_line_does_not_break_html() {
        let md = r#"```rust filename="handoff.rs" highlight="4-5"
data.write(payload);
ready.store(true, Ordering::Release);

if ready.load(Ordering::Acquire) {
    let v = data.read();
}
```"#;
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(!out.html.contains("<p>if"));
        assert!(!out.html.contains("</div></p>"));
        assert!(out.html.contains("Ordering::Acquire"));
        assert!(out.html.contains("code-line hl"));
    }

    #[test]
    fn code_fence_scope_spanning_multiple_lines_stays_balanced() {
        // A `{ }` block is one continuous syntect scope across several source lines.
        // `line_tokens_to_classed_spans` is designed for one continuous HTML string, so
        // naively concatenating its per-line output (each wrapped in its own `.code-txt`)
        // used to leak an unclosed `<span>` past that wrapper on the opening line, and an
        // unmatched `</span>` with nothing to close on the line that closes the brace.
        let md = r#"```rust
if self.head.compare_exchange(head, next, Acquire, Relaxed).is_ok() {
    break;
}
```"#;
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        // Every `.code-line` fragment must be independently well-formed: each opens exactly
        // as many spans as it closes, since it's meant to stand alone inside its own
        // `.code-txt`/`.code-line` wrapper rather than as part of one continuous HTML blob.
        for segment in out.html.split("<span class=\"code-line").skip(1) {
            let opens = segment.matches("<span").count() + 1; // +1 for the split delimiter itself
            let closes = segment.matches("</span>").count();
            assert_eq!(
                opens, closes,
                "unbalanced spans in a code-line fragment: <span class=\"code-line{segment}"
            );
        }
    }

    #[test]
    fn code_fence_wrap_and_nolines_flags_set_classes() {
        let md = "```rust wrap=\"true\" linenos=\"false\"\nlet a = 1;\n```";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="code wrap nolines""#));
        // Defaults: neither flag → plain `.code`.
        let plain = MarkdownRenderer::new().render("```rust\nlet a = 1;\n```", &NoLinkTargets);
        assert!(plain.html.contains(r#"class="code""#));
        assert!(!plain.html.contains("nolines"));
    }

    #[test]
    fn parse_line_ranges_expands_spans() {
        let lines = parse_line_ranges("1,3-5");
        assert_eq!(lines, HashSet::from([1, 3, 4, 5]));
    }

    #[test]
    fn reading_time_is_at_least_one() {
        assert_eq!(
            MarkdownRenderer::new()
                .render("one two three", &NoLinkTargets)
                .reading_min,
            1
        );
    }

    #[test]
    fn aside_directive_renders_character_aside() {
        let md = ":::aside 🦀 \"Ferris' hot tip\"\nwatch your pointers!\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"aside\""));
        assert!(out.html.contains("Ferris' hot tip"));
        assert!(out.html.contains("🦀"));
    }

    #[test]
    fn aside_body_renders_inline_markdown_not_literal_backticks() {
        let md = ":::aside \"Tip\"\nwatch out for `unsafe` blocks\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<code>unsafe</code>"), "{}", out.html);
        assert!(!out.html.contains('`'), "{}", out.html);
    }

    #[test]
    fn callout_directive_renders_callout() {
        let md = ":::callout \"Gotcha\"\nPointers are tricky.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        // No variant keyword → historical warn look.
        assert!(out.html.contains(r#"class="callout callout-warn""#));
        assert!(out.html.contains(">Gotcha<"));
    }

    #[test]
    fn callout_body_renders_inline_markdown_not_literal_backticks() {
        let md = ":::callout warn \"Careful\"\nA `SLEEP()` payload can hang the app.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("<code>SLEEP()</code>"), "{}", out.html);
        assert!(!out.html.contains('`'), "{}", out.html);
    }

    #[test]
    fn callout_variant_keyword_sets_family_class() {
        let md = ":::callout info \"Heads up\"\nContext here.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="callout callout-info""#));
        assert!(out.html.contains(">Heads up<"));
        // The keyword must not leak into the visible title.
        assert!(!out.html.contains("info Heads up"));
    }

    #[test]
    fn quote_directive_renders_pullquote_with_attribution() {
        let md =
            ":::quote \"Ada Lovelace\"\nThe *Analytical Engine* weaves algebraic patterns.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<figure class="pullquote">"#));
        assert!(out.html.contains("<em>Analytical Engine</em>"));
        assert!(
            out.html
                .contains(r#"class="pullquote-cite">Ada Lovelace</figcaption>"#)
        );
    }

    #[test]
    fn details_directive_renders_native_disclosure() {
        let md = ":::details \"Show the flag\"\nThe flag is `CTF{...}`.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"<details class="details"><summary>Show the flag</summary>"#)
        );
        assert!(out.html.contains("<code>CTF{...}</code>"));
    }

    #[test]
    fn stack_directive_renders_crate_role_grid() {
        let md = ":::stack\naxum | HTTP API\ntokio | async runtime\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<div class="stack-grid">"#));
        assert!(out.html.contains(
            r#"<div class="stack-crate">axum</div><div class="stack-role">HTTP API</div>"#
        ));
    }

    #[test]
    fn diagram_directive_passes_svg_through_theme_adaptive() {
        let md =
            ":::diagram\n<svg viewBox=\"0 0 10 10\">\n\n<rect fill=\"var(--acc)\"/>\n</svg>\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<div class="diagram-wrap">"#));
        // SVG + CSS-var colours pass through unescaped (not a blockquote fallback).
        assert!(out.html.contains(r#"<rect fill="var(--acc)"/>"#));
        assert!(!out.html.contains("<blockquote"));
        // Blank line inside the SVG must be removed so it stays one HTML block.
        assert!(!out.html.contains("\n\n<rect"));
    }

    #[test]
    fn callout_tolerates_legacy_leading_icon() {
        // Old content authored as `:::callout ⚠ "Gotcha"` must not show the icon.
        let md = ":::callout ⚠ \"Gotcha\"\nbody\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(">Gotcha<"));
        assert!(!out.html.contains("⚠"));
    }

    #[test]
    fn nested_container_directive_renders_all_children() {
        // The depth-aware preprocessor must capture every nested sub-directive,
        // not stop at the first inner `:::`.
        let md = ":::cards\n\
             :::card gateway \"one\" \"owns: a\"\n- t1\nfirst card body.\n:::\n\
             :::card queue \"two\" \"owns: b\"\n- t2\nsecond card body.\n:::\n\
             :::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("svc-card").count(), 2);
        assert!(out.html.contains("one"));
        assert!(out.html.contains("two"));
        // No stray directive markers leak into the output.
        assert!(!out.html.contains(":::"));
    }

    #[test]
    fn matrix_directive_renders_markdown_table() {
        let md = ":::matrix\n| From | To |\n|---|---|\n| a | b |\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("comm-matrix-wrap"));
        assert!(out.html.contains("<table>"));
        assert!(out.html.contains("<td>a</td>"));
        // The raw pipe syntax must not leak through as literal text.
        assert!(!out.html.contains("| a | b |"));
    }

    #[test]
    fn timeline_directive_renders_entries() {
        let md = ":::timeline\n2026 genuine.dev — built this site\n2025 NotiQ — Rust platform\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"timeline\""));
        assert!(out.html.contains("genuine.dev"));
        assert!(out.html.contains("NotiQ"));
    }

    #[test]
    fn icon_cards_render_a_card_per_entry() {
        let md = ":::icon-cards\nchip | Systems programming | Lock-free concurrency.\nnetwork | Distributed systems | Consensus and gossip.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("class=\"icard\"").count(), 2);
        assert!(out.html.contains("Systems programming"));
        assert!(out.html.contains("Lock-free concurrency."));
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn icon_cards_accent_variant_is_marked_for_the_stylesheet() {
        let md = ":::icon-cards accent\nclock | Currently | Building everything myself.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("icard-stack is-accent"));
    }

    #[test]
    fn icon_cards_keep_the_card_when_the_icon_name_is_wrong() {
        let md = ":::icon-cards\nrocket | Systems programming | Lock-free concurrency.\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("Systems programming"), "content survives");
        assert!(
            out.diagnostics.iter().any(|d| d.message.contains("rocket")),
            "the unknown icon is reported: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn timeline_highlights_the_first_entry_when_none_is_marked_current() {
        let md = ":::timeline\n2026 genuine.dev — built this site\n2025 NotiQ — Rust platform\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert_eq!(out.html.matches("tl-item current").count(), 1);
        let current = out.html.find("tl-item current").unwrap();
        let notiq = out.html.find("NotiQ").unwrap();
        assert!(current < notiq, "the newest entry is the highlighted one");
    }

    #[test]
    fn timeline_pipe_form_carries_an_icon_and_an_explicit_current_entry() {
        let md = ":::timeline\n2026 | genuine.dev | Built this site. | home\n2025 | NotiQ | Rust platform. | work | current\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("Built this site."));
        // Only the entry that asked for it is highlighted — not the first.
        assert_eq!(out.html.matches("tl-item current").count(), 1);
        let current = out.html.find("tl-item current").unwrap();
        let genuine = out.html.find("genuine.dev").unwrap();
        assert!(current > genuine, "the marked entry is the highlighted one");
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn timeline_reports_an_unknown_icon_without_dropping_the_entry() {
        let md = ":::timeline\n2026 | genuine.dev | Built this site. | rocket\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("genuine.dev"), "the entry still renders");
        assert!(
            out.diagnostics.iter().any(|d| d.message.contains("rocket")),
            "the unknown icon is reported: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn timeline_pipe_form_needs_a_year_and_a_title() {
        let md = ":::timeline\n2026 |  | no title\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(!out.diagnostics.is_empty(), "a titleless entry is reported");
    }

    #[test]
    fn timeline_entry_without_a_description_renders_title_only_with_no_diagnostic() {
        let md = ":::timeline\n2026 genuine.dev\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("genuine.dev"));
        assert!(
            !out.html.contains("tl-desc"),
            "no description element is emitted"
        );
        assert!(
            out.diagnostics.is_empty(),
            "a description-less entry is valid, not a warning: {:?}",
            out.diagnostics
        );
    }

    #[test]
    fn uses_section_renders_gear_rows() {
        let md = ":::uses-section #f0703c Languages\nRust | systems lang | daily\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("id=\"languages\""));
        assert!(out.html.contains("class=\"uses-item\""));
        assert!(out.html.contains("Rust"));
    }

    #[test]
    fn home_directives_render_featured_slots() {
        let md = ":::eyebrow Rust · Systems\n:::\n\n:::featured-articles\n:::\n\n:::featured-projects selected projects\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"eyebrow\""));
        assert!(out.html.contains("data-slot=\"articles\""));
        assert!(out.html.contains("data-slot=\"projects\""));
        assert!(out.html.contains("data-label=\"selected projects\""));
    }

    #[test]
    fn now_progress_directive_renders_roadmap_bars() {
        let md = ":::now-progress\nNotiQ | 100 | acc\ngenuine.dev | 70 | blue\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("class=\"now-prog-block\""));
        assert!(out.html.contains("roadmap progress"));
        assert!(out.html.contains("width:100%"));
        assert!(out.html.contains("width:70%"));
        assert!(out.html.contains("NotiQ"));
    }

    #[test]
    fn now_status_accent_variant_gets_acc_class() {
        let md = ":::now-status\ncurrent project | genuine.dev | this site | acc\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("nsc-val-acc"));
        assert!(out.html.contains("genuine.dev"));
    }

    #[test]
    fn now_reading_directive_wraps_rows_in_spaced_list() {
        let md = ":::now-reading\nvar(--acc) | Database Internals | Alex Petrov | ch. 4\nvar(--purple) | Rust Atomics | Mara Bos | done\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains("now-reading-list"));
        assert_eq!(out.html.matches("class=\"now-reading\"").count(), 2);
    }

    #[test]
    fn diagram_sequence_renders_a_player_on_its_first_step() {
        let md = ":::diagram-sequence\n:::step \"Client connects\"\n<svg><circle/></svg>\n:::\n:::step \"Server responds\"\n<svg><rect/></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"<figure class="pl" data-count="2""#));
        assert!(
            out.html
                .contains(r#"class="pl-step on" data-index="0" data-say="Client connects""#)
        );
        assert!(
            out.html
                .contains(r#"class="pl-step" data-index="1" data-say="Server responds""#)
        );
        assert!(out.html.contains("<circle/>"));
        assert!(out.html.contains("<rect/>"));
        assert!(
            out.html
                .contains("<b>STEP 1</b><span>Client connects</span>")
        );
        assert!(out.html.contains("step 1 of 2"));
        assert!(out.html.contains(r#"class="pl-back" disabled"#));
        assert!(out.html.contains(r#"class="pl-tick now" data-index="0""#));
        assert_eq!(out.html.matches(r#"aria-label="Step "#).count(), 2);
    }

    #[test]
    fn diagram_sequence_with_one_step_disables_next() {
        let md = ":::diagram-sequence\n:::step\n<svg></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="pl-next" disabled"#));
    }

    #[test]
    fn diagram_sequence_escapes_captions_in_the_say_attribute() {
        let md = ":::diagram-sequence\n:::step \"heads <up> & tails\"\n<svg></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(
            out.html
                .contains(r#"data-say="heads &lt;up&gt; &amp; tails""#),
            "{}",
            out.html
        );
    }

    #[test]
    fn diagram_sequence_wide_arg_adds_the_wide_class() {
        let md = ":::diagram-sequence wide\n:::step\n<svg></svg>\n:::\n:::";
        let out = MarkdownRenderer::new().render(md, &NoLinkTargets);
        assert!(out.html.contains(r#"class="pl pl-wide""#));
    }
}

#[cfg(test)]
mod diagnostic_tests {
    use super::*;
    use crate::app::ports::NoLinkTargets;

    fn diagnose(markdown: &str) -> Vec<Diagnostic> {
        MarkdownRenderer::new()
            .render(markdown, &NoLinkTargets)
            .diagnostics
    }

    #[test]
    fn a_well_formed_document_reports_nothing() {
        let md = "# Title\n\n:::timeline\n2026 genuine.dev — built this site\n:::\n";
        assert_eq!(diagnose(md), vec![]);
    }

    #[test]
    fn timeline_accepts_a_hyphen_and_still_renders_the_description() {
        // The em dash is near-impossible to type; a hyphen used to leave the whole
        // line as the title and silently drop the description.
        let out = MarkdownRenderer::new().render(
            ":::timeline\n2026 genuine.dev - built this\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(r#"class="tl-title">genuine.dev<"#),
            "{}",
            out.html
        );
        assert!(out.html.contains("built this"), "{}", out.html);
    }

    #[test]
    fn timeline_entry_without_a_separator_is_not_reported_a_description_is_optional() {
        let md = "intro\n\n:::timeline\n2026 genuine.dev built this site\n:::\n";
        let diagnostics = diagnose(md);
        assert!(
            diagnostics.is_empty(),
            "a title with no em-dash description is valid, not a warning: {diagnostics:?}"
        );
    }

    #[test]
    fn timeline_entry_without_a_title_is_reported() {
        let diagnostics = diagnose(":::timeline\n2026\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(diagnostics[0].message.contains("needs a year and a title"));
    }

    #[test]
    fn an_unknown_directive_is_reported_rather_than_silently_becoming_a_blockquote() {
        let diagnostics = diagnose(":::callou\nheads up\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 1);
        assert!(
            diagnostics[0]
                .message
                .contains("unknown directive `:::callou`")
        );
    }

    #[test]
    fn an_unclosed_directive_is_reported() {
        // Without a closing fence the block eats the rest of the document.
        let diagnostics = diagnose("intro\n\n:::callout\nbody text\n\nmore prose\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 3);
        assert!(diagnostics[0].message.contains("never closed"));
    }

    #[test]
    fn an_unexpected_child_is_reported_instead_of_vanishing() {
        // The old nested collector kept only the child name it was looking for, so a
        // typo deleted the block and its content with no warning at all.
        let diagnostics = diagnose(":::cards\n:::car \"Typo\"\ngone\n:::\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].line, 2);
        assert!(
            diagnostics[0]
                .message
                .contains("not valid inside `:::cards`")
        );
    }

    #[test]
    fn a_nested_child_reports_its_absolute_line() {
        let diagnostics = diagnose("pad\npad\npad\n:::cards\n:::gitem wrong\nx\n:::\n:::\n");
        assert_eq!(diagnostics[0].line, 5, "not relative to the parent block");
    }

    #[test]
    fn a_stray_closing_fence_is_reported() {
        let diagnostics = diagnose("text\n:::\nmore\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(diagnostics[0].message.contains("stray closing"));
    }

    #[test]
    fn containers_still_render_their_valid_children() {
        let out = MarkdownRenderer::new().render(
            ":::cards\n:::card blue \"A\" \"B\"\n- tag\n:::\n:::\n",
            &NoLinkTargets,
        );
        assert!(out.html.contains("service-grid"), "{}", out.html);
        assert!(out.html.contains("A"), "{}", out.html);
        assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    }

    #[test]
    fn diagnostics_point_at_the_authors_line_not_the_preprocessed_one() {
        // Code fences are replaced by a block of HTML before directives are parsed, so
        // a naive line number drifts by however many lines the fence collapsed.
        let md = "intro\n\n```rust\nlet a = 1;\nlet b = 2;\nlet c = 3;\n```\n\n:::callou\nx\n:::\n";
        let diagnostics = diagnose(md);
        assert_eq!(diagnostics.len(), 1);
        let authored_line = md.lines().position(|l| l == ":::callou").unwrap() + 1;
        assert_eq!(
            diagnostics[0].line, authored_line,
            "line drifted past the code fence"
        );
    }

    #[test]
    fn uses_section_keeps_a_multi_word_title() {
        // `rsplit_once(' ')` titled this section "bounty" and made the colour
        // "#f0703c Security and bug".
        let out = MarkdownRenderer::new().render(
            ":::uses-section #f0703c Security and bug bounty\nBurp | proxy | daily\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(">Security and bug bounty</h2>"),
            "{}",
            out.html
        );
        assert!(out.html.contains("background:#f0703c"), "{}", out.html);
    }

    #[test]
    fn an_unterminated_quote_is_reported_and_the_block_still_renders() {
        let out = MarkdownRenderer::new().render(
            ":::cards\n:::card blue \"Gateway\nx\n:::\n:::\n",
            &NoLinkTargets,
        );
        assert_eq!(out.diagnostics.len(), 1);
        assert!(out.diagnostics[0].message.contains("unterminated quote"));
        assert!(out.html.contains("Gateway"), "{}", out.html);
    }

    #[test]
    fn a_quoted_title_may_contain_the_variant_keyword() {
        // "info" inside quotes is a title, not a variant — the old prefix split
        // could not tell the difference.
        let out = MarkdownRenderer::new().render(
            ":::callout \"info about caching\"\nbody\n:::\n",
            &NoLinkTargets,
        );
        assert!(out.html.contains("callout-warn"), "{}", out.html);
        assert!(out.html.contains("info about caching"), "{}", out.html);
    }

    #[test]
    fn timeline_escapes_author_html() {
        let out = MarkdownRenderer::new().render(
            ":::timeline\n2026 <script>alert(1)</script> — x\n:::\n",
            &NoLinkTargets,
        );
        assert!(!out.html.contains("<script>"), "{}", out.html);
    }

    #[test]
    fn diagram_sequence_with_no_steps_is_reported() {
        let diagnostics = diagnose(":::diagram-sequence\n:::\n");
        assert_eq!(diagnostics.len(), 1);
        assert!(
            diagnostics[0]
                .message
                .contains("needs at least one :::step")
        );
    }

    #[test]
    fn diagram_sequence_rejects_an_unexpected_child() {
        let diagnostics = diagnose(
            ":::diagram-sequence\n:::frame\n<svg></svg>\n:::\n:::step\n<svg></svg>\n:::\n:::\n",
        );
        assert_eq!(diagnostics.len(), 1);
        assert!(
            diagnostics[0]
                .message
                .contains("`:::frame` is not valid inside `:::diagram-sequence`")
        );
    }
}

#[cfg(test)]
mod portfolio_directive_tests {
    use super::*;
    use crate::app::ports::NoLinkTargets;

    fn html(md: &str) -> String {
        MarkdownRenderer::new().render(md, &NoLinkTargets).html
    }

    #[test]
    fn hero_matches_the_portfolio_hero_component() {
        let out = html(
            ":::hero \"Rust · Distributed\" \"NotiQ\"\nA notification platform.\n---\nrole | sole engineer\nscale | 8 services\n:::\n",
        );
        assert!(out.contains(r#"<header class="portfolio-hero">"#), "{out}");
        assert!(
            out.contains(r#"<div class="now-eyebrow">Rust · Distributed</div>"#),
            "{out}"
        );
        assert!(
            out.contains(r#"<h1 class="portfolio-title">NotiQ</h1>"#),
            "{out}"
        );
        assert!(
            out.contains(r#"<p class="portfolio-lead">A notification platform.</p>"#),
            "{out}"
        );
        assert!(
            out.contains(
                r#"<span class="portfolio-pill"><strong>role</strong> sole engineer</span>"#
            ),
            "{out}"
        );
    }

    #[test]
    fn a_hero_without_pills_still_renders_its_lead() {
        let out = html(":::hero \"eyebrow\" \"Title\"\nJust a lead.\n:::\n");
        assert!(
            out.contains(r#"<p class="portfolio-lead">Just a lead.</p>"#),
            "{out}"
        );
        assert!(
            out.contains(r#"<div class="portfolio-meta"></div>"#),
            "{out}"
        );
    }

    #[test]
    fn signal_list_carries_its_tag_and_class() {
        let out = html(
            ":::signal-list\n:::sig storage db\nSKIP LOCKED gives lock-free rows.\n:::\n:::\n",
        );
        assert!(out.contains(r#"<div class="signal-list">"#), "{out}");
        assert!(
            out.contains(r#"<span class="signal-tag db">storage</span>"#),
            "{out}"
        );
        assert!(
            out.contains(r#"<div class="signal-text">SKIP LOCKED gives lock-free rows.</div>"#),
            "{out}"
        );
    }

    #[test]
    fn comm_table_tags_the_protocol_cell() {
        let out =
            html(":::comm-table\ngateway → enqueue | gRPC | grpc | sync | breaker trips\n:::\n");
        assert!(
            out.contains(r#"<div class="table-scroll-wide"><table class="comm-table">"#),
            "{out}"
        );
        assert!(
            out.contains(r#"<span class="tag-grpc">gRPC</span>"#),
            "{out}"
        );
        assert!(out.contains("<td>breaker trips</td>"), "{out}");
        // The class column is a style hint, not a visible cell.
        assert!(!out.contains("<td>grpc</td>"), "{out}");
    }

    #[test]
    fn a_comm_row_with_too_few_cells_is_skipped_rather_than_shifting_columns() {
        let out = html(":::comm-table\nonly | two\n:::\n");
        assert!(out.contains("<tbody></tbody>"), "{out}");
    }

    #[test]
    fn rainbow_emits_the_five_portfolio_bands() {
        let out = html(":::rainbow\n:::\n");
        assert!(
            out.contains(r#"<div class="divider5 portfolio-rainbow">"#),
            "{out}"
        );
        assert_eq!(out.matches("<div style=\"background:").count(), 5, "{out}");
    }
}

#[cfg(test)]
mod hero_title_tests {
    use super::accent_highlight;

    #[test]
    fn plain_titles_are_escaped_and_unchanged() {
        assert_eq!(accent_highlight("NotiQ & co"), "NotiQ &amp; co");
    }

    #[test]
    fn a_bracketed_run_becomes_an_accent_span() {
        assert_eq!(
            accent_highlight("NotiQ — [[Distributed Platform]]"),
            r#"NotiQ — <span style="color:var(--acc)">Distributed Platform</span>"#
        );
    }

    #[test]
    fn an_unclosed_bracket_is_left_as_text_rather_than_swallowing_the_title() {
        assert_eq!(accent_highlight("NotiQ [[oops"), "NotiQ [[oops");
    }

    #[test]
    fn the_highlighted_run_is_escaped_too() {
        assert!(accent_highlight("[[<script>]]").contains("&lt;script&gt;"));
    }
}

#[cfg(test)]
mod accordion_open_tests {
    use super::MarkdownRenderer;
    use crate::app::ports::{NoLinkTargets, Renderer};

    #[test]
    fn a_phase_is_closed_by_default() {
        let out =
            MarkdownRenderer::new().render(":::accordion 1 \"T\" \"s\"\n:::\n", &NoLinkTargets);
        assert!(out.html.contains(r#"<div class="phase">"#), "{}", out.html);
    }

    #[test]
    fn a_trailing_open_expands_the_phase() {
        let out = MarkdownRenderer::new()
            .render(":::accordion 1 \"T\" \"s\" open\n:::\n", &NoLinkTargets);
        assert!(
            out.html.contains(r#"<div class="phase open">"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn a_color_word_picks_a_phase_num_variant() {
        let out = MarkdownRenderer::new()
            .render(":::accordion 2 \"T\" \"s\" blue\n:::\n", &NoLinkTargets);
        assert!(
            out.html.contains(r#"<div class="phase-num blue">"#),
            "{}",
            out.html
        );
    }

    #[test]
    fn color_and_open_can_combine_in_either_order() {
        let out = MarkdownRenderer::new().render(
            ":::accordion 3 \"T\" \"s\" purple open\n:::\n",
            &NoLinkTargets,
        );
        assert!(
            out.html.contains(r#"<div class="phase open">"#),
            "{}",
            out.html
        );
        assert!(
            out.html.contains(r#"<div class="phase-num purple">"#),
            "{}",
            out.html
        );
    }
}

#[cfg(test)]
mod portfolio_extra_tests {
    use super::MarkdownRenderer;
    use crate::app::ports::{NoLinkTargets, Renderer};

    fn html(md: &str) -> String {
        MarkdownRenderer::new().render(md, &NoLinkTargets).html
    }

    #[test]
    fn rainbow_accepts_custom_colours() {
        let out = html(":::rainbow var(--acc) var(--blue)\n:::\n");
        assert_eq!(out.matches("<div style=\"background:").count(), 2, "{out}");
        assert!(out.contains("background:var(--acc)"), "{out}");
    }

    #[test]
    fn footer_links_open_absolute_urls_in_a_new_tab() {
        let out = html(
            ":::footer-links\n← All projects | /projects\nGitHub → | https://github.com/x\n:::\n",
        );
        assert!(out.contains(r#"<a href="/projects" class="btn">"#), "{out}");
        assert!(
            out.contains(r#"target="_blank" rel="noopener noreferrer""#),
            "{out}"
        );
        assert_eq!(out.matches("class=\"btn\"").count(), 2, "{out}");
    }
}
