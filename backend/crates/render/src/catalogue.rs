//! The directive registry (docs/AGENT-PLAN.md §34.0): every `:::` block, as data.
//!
//! An entry is the only place a directive exists. It names the function that draws it, how the editor holds it and what a
//! *writer* (a person at the slash menu, or the AI composer) needs to know: a summary, when to reach for it, the exact
//! syntax and a real example. The renderer and the editor codec look the name up here, so a block with no entry is not
//! rendered, and the prompt reference, the feed fallbacks, the audits and the proposal schema all follow from the entry.
//! Tests keep it honest: every example renders with no diagnostics.

use crate::directive::Block;
use crate::html::{self, DocumentFence, MarkdownRenderer};
use crate::linked;
use crate::tabs::SIDE_BY_SIDE;
use crate::types::Diagnostic;

mod ai_actions;
mod arguments;
mod asked;
mod conversions;
mod evals;
mod manifest;

pub use arguments::{ArgumentRule, RULES as ARGUMENT_RULES, broken_by as broken_arguments};

pub use ai_actions::{AiAction, ai_actions};
pub use asked::{AskedBlock, asked_blocks, asked_guide};
pub use conversions::{
    ArgumentChoices, CHOICES, Conversion, Kind, PLAIN, Route, choice_problems, conversions, kinds,
    page_only_directives,
};
pub use evals::{DirectiveCase, eval_cases, judge};
pub use manifest::{block_markdown, block_schema, describe, manifest};

/// Where a directive makes sense.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scope {
    /// Any post, wiki chapter or note.
    Content,
    /// Built for one page (the home page, `/now`, `/uses`); the composer never offers these in a post.
    Page,
}

impl DirectiveSpec {
    /// Whether the body is something other than sentences (a drawing, a table, numbers, source text), so a check on
    /// wording has nothing to read in it. A code project holds files.
    pub fn body_is_data(&self) -> bool {
        if self.name == "codebase" {
            return true;
        }
        // No catch-all, so a new kind of block has to say which it is.
        match self.fallback {
            Fallback::Figure
            | Fallback::Steps
            | Fallback::Fence(_)
            | Fallback::Table
            | Fallback::Numbers
            | Fallback::Layout
            | Fallback::Values
            | Fallback::Arrows => true,
            Fallback::Callout
            | Fallback::Aside
            | Fallback::Quote
            | Fallback::Details
            | Fallback::Label
            | Fallback::List
            | Fallback::Headings
            | Fallback::Procedure
            | Fallback::Words
            | Fallback::Link
            | Fallback::Body
            | Fallback::Drop => false,
        }
    }

    /// How the body is read for its wording. A code project holds files, which are fences, and steps, which are sentences.
    pub fn body_words(&self) -> BodyWords {
        match self.name {
            "icon-cards" => return BodyWords::Fields { skip: 1 },
            "now-status" | "now-progress" | "uses-section" => {
                return BodyWords::Fields { skip: 0 };
            }
            _ => {}
        }
        // No catch-all, so a new kind of block has to say which it is.
        match self.fallback {
            Fallback::Figure
            | Fallback::Steps
            | Fallback::Fence(_)
            | Fallback::Numbers
            | Fallback::Layout
            | Fallback::Values => BodyWords::Data,
            Fallback::Arrows => BodyWords::Settings,
            Fallback::List => BodyWords::Fields { skip: 0 },
            Fallback::Callout
            | Fallback::Aside
            | Fallback::Quote
            | Fallback::Details
            | Fallback::Label
            | Fallback::Table
            | Fallback::Headings
            | Fallback::Procedure
            | Fallback::Words
            | Fallback::Link
            | Fallback::Body
            | Fallback::Drop => BodyWords::Sentences,
        }
    }
}

/// What a block's body is to someone who reads it for its wording.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BodyWords {
    /// Markdown: sentences, lists, tables.
    Sentences,
    /// `name | what it is` on each line; the first `skip` fields are not words (an icon).
    Fields { skip: usize },
    /// Boxes and arrows, with sentences only in its `@about` and `@step` settings.
    Settings,
    /// Nothing to read: a drawing, numbers, source text.
    Data,
}

/// One directive as a writer sees it.
#[derive(Debug, Clone, Copy)]
pub struct DirectiveSpec {
    pub name: &'static str,
    /// Other names the renderer accepts for the same block.
    pub aliases: &'static [&'static str],
    pub scope: Scope,
    pub summary: &'static str,
    pub when_to_use: &'static str,
    /// The written form, with the argument and body rules a writer needs.
    pub syntax: &'static str,
    /// Child directives this one understands (each is written inside it, never on its own).
    pub children: &'static [&'static str],
    /// A valid snippet: documentation, few-shot for the model and test input in one.
    pub example: &'static str,
    /// The renderer version it first appeared in, so an old document is never read as a newer form.
    pub since: u32,
    /// What a reader without the visual gets: the plain Markdown the block becomes (feeds, print, cross-posts).
    pub fallback: Fallback,
    /// The typed arguments on the opening line, in order. The `propose_block` schema is generated from these.
    pub args: &'static [ArgSpec],
    /// The text alternative or keyboard behaviour the block requires; empty when it needs nothing beyond its own text.
    pub a11y: &'static str,
    /// True when the block moves, so the motion audit looks at it.
    pub animates: bool,
    /// How the editor holds the block.
    pub editor: EditorForm,
    /// What tells the block to a reader who cannot see it. The accessibility audit takes its rule for the block from here.
    pub told_by: ToldBy,
    /// How the editor's menus offer the block and what they call it. `None` for a block built for one page.
    pub menu: Option<Menu>,
    /// Draws the block. The renderer has no other way to reach a directive.
    pub(crate) render: RenderFn,
}

/// A directive in the editor's Insert and slash menus, and in the outline.
#[derive(Debug, Clone, Copy, serde::Serialize)]
pub struct Menu {
    /// The two or three characters the outline and find results lead with.
    pub code: &'static str,
    /// What a block of this kind is called, everywhere: the menus, the block's bar, the outline, the assistant and the model.
    pub label: &'static str,
    /// One line under the name in the slash menu.
    pub hint: &'static str,
    /// Extra words the slash menu matches on.
    pub keywords: &'static str,
    pub icon: &'static str,
    /// A CSS colour for the icon.
    pub tone: Option<&'static str>,
    pub group: MenuGroup,
    /// The choice to make before the block can be written; without one the menu writes the example.
    pub picker: Option<Picker>,
}

/// The columns of the Insert menu.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub enum MenuGroup {
    Text,
    Diagrams,
    Structure,
    Data,
    Media,
}

impl MenuGroup {
    /// The heading over the group.
    pub fn name(self) -> &'static str {
        match self {
            Self::Text => "Text",
            Self::Diagrams => "Diagrams",
            Self::Structure => "Structure",
            Self::Data => "Data",
            Self::Media => "Media",
        }
    }
}

/// A dialog that picks what the block holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Picker {
    /// The list of exported assistant runs.
    Trace,
    /// The code project templates.
    Codebase,
}

/// The one shape every directive's render function takes.
pub(crate) type RenderFn =
    for<'a> fn(&MarkdownRenderer, &Block, &[DocumentFence<'a>], &mut Vec<Diagnostic>) -> String;

/// How the editor holds a block.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EditorForm {
    /// A callout node with its own editable prose.
    Callout,
    /// An aside node with its own editable prose.
    Aside,
    /// An atom kept as its source, which the editor's forms rewrite.
    Source,
}

/// What tells a block to a reader who cannot see it, as the rule `access::audit` holds it to. The entry's `a11y` sentence says the
/// same thing to a writer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ToldBy {
    /// Its own words.
    Words,
    /// A quoted title or caption that the renderer or the linter already asks for, so the audit does not ask twice.
    Checked,
    /// The quoted caption on its opening line.
    Caption,
    /// The quoted caption, or the `<title>` or `aria-label` of the SVG it holds.
    Drawing,
    /// A quoted caption on each `:::step`, or the title of that step's SVG. The reader plays the steps, so nothing in it runs unasked.
    Steps,
    /// A sentence in the text before it.
    SentenceBefore,
}

/// How a directive reads once the visual is gone (docs/AGENT-PLAN.md §34 W19). `fallback::plain_markdown` does the work.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Fallback {
    /// A labelled blockquote: the title in bold, then the body.
    Callout,
    /// A blockquote that starts with the speaker's name.
    Aside,
    /// A blockquote followed by its attribution.
    Quote,
    /// The summary in bold, then the body, always open.
    Details,
    /// A bold line (a section label).
    Label,
    /// One italic line from the caption, title or description.
    Figure,
    /// A numbered list of the steps' captions.
    Steps,
    /// The body as a code fence in this language.
    Fence(&'static str),
    /// One bullet per entry.
    List,
    /// The body is already a Markdown table.
    Table,
    /// The chart's title, then its numbers as a Markdown table.
    Numbers,
    /// The offsets, field by field, as one Markdown table per layout.
    Layout,
    /// The sliders' starting values and what follows from them, as words.
    Values,
    /// The title as a link, then what is said about it.
    Link,
    /// A heading or bold name per child, then its text.
    Headings,
    /// A numbered list, each step's title in bold with what it holds under it.
    Procedure,
    /// The title in bold and the block's own words, without the code that works beside them.
    Words,
    /// What the drawing shows in words, then one bullet per arrow.
    Arrows,
    /// The body, without the block around it.
    Body,
    /// Nothing: a page decoration with no meaning of its own.
    Drop,
}

/// What kind of value an argument takes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ArgKind {
    /// One bare word.
    Word,
    /// A whole number.
    Number,
    /// A `"quoted string"` that may hold spaces.
    Quoted,
    /// One of these words.
    Choice(&'static [&'static str]),
    /// This word, present or absent.
    Flag(&'static str),
    /// The rest of the line, as words without quotes. Only the last argument can be one.
    Text,
}

/// One argument on a directive's opening line.
#[derive(Debug, Clone, Copy, serde::Serialize)]
pub struct ArgSpec {
    pub name: &'static str,
    pub kind: ArgKind,
    pub required: bool,
}

/// Every directive the renderer accepts at the top level, plus the children they own.
pub const DIRECTIVES: &[DirectiveSpec] = &[
    DirectiveSpec {
        name: "callout",
        aliases: &[],
        scope: Scope::Content,
        summary: "A highlighted box with a title, tinted by a tone.",
        when_to_use: "A warning, tip or aside the reader must not miss. Not for ordinary emphasis.",
        syntax: "`:::callout [tone] \"Title\"`, tone is one of note, info, tip, warn, danger, success (default warn). Body is Markdown.",
        children: &[],
        since: 1,
        fallback: Fallback::Callout,
        args: &[
            ArgSpec {
                name: "tone",
                kind: ArgKind::Choice(&["note", "info", "tip", "warn", "danger", "success"]),
                required: false,
            },
            ArgSpec {
                name: "title",
                kind: ArgKind::Quoted,
                required: false,
            },
        ],
        a11y: "The title says what the box is for.",
        animates: false,
        example: ":::callout warn \"Heads up\"\nSomething worth flagging.\n:::",
        editor: EditorForm::Callout,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "CO",
            label: "Callout",
            hint: "warning, info, tip, success, danger, note",
            keywords: "warn note tip alert",
            icon: "!",
            tone: Some("var(--warn)"),
            group: MenuGroup::Text,
            picker: None,
        }),
        render: MarkdownRenderer::render_callout,
    },
    DirectiveSpec {
        name: "aside",
        aliases: &[],
        scope: Scope::Content,
        summary: "A short note in a character's voice, with an emoji avatar.",
        when_to_use: "A personal aside or joke that would break the flow of the paragraph.",
        syntax: "`:::aside <emoji> \"Name\"`. Body is Markdown.",
        children: &[],
        since: 1,
        fallback: Fallback::Aside,
        args: &[
            ArgSpec {
                name: "emoji",
                kind: ArgKind::Word,
                required: true,
            },
            ArgSpec {
                name: "name",
                kind: ArgKind::Quoted,
                required: true,
            },
        ],
        a11y: "",
        animates: false,
        example: ":::aside 🦀 \"Ferris\"\nA personal note, in a character's voice.\n:::",
        editor: EditorForm::Aside,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "AS",
            label: "Aside",
            hint: "avatar, name, a line in your voice",
            keywords: "character voice note",
            icon: "gb",
            tone: Some("var(--vio)"),
            group: MenuGroup::Text,
            picker: None,
        }),
        render: MarkdownRenderer::render_aside,
    },
    DirectiveSpec {
        name: "quote",
        aliases: &[],
        scope: Scope::Content,
        summary: "A pull quote with an attribution.",
        when_to_use: "A real quotation worth setting apart, with its source.",
        syntax: "`:::quote \"Author — Source, year\"`. Body is the quoted text (Markdown).",
        children: &[],
        since: 1,
        fallback: Fallback::Quote,
        args: &[ArgSpec {
            name: "attribution",
            kind: ArgKind::Quoted,
            required: false,
        }],
        a11y: "",
        animates: false,
        example: ":::quote \"Ada Lovelace — Notes, 1843\"\nThe Analytical Engine weaves algebraic patterns.\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "QT",
            label: "Pull quote",
            hint: "a quote with its source",
            keywords: "citation",
            icon: "\"",
            tone: None,
            group: MenuGroup::Text,
            picker: None,
        }),
        render: MarkdownRenderer::render_quote,
    },
    DirectiveSpec {
        name: "details",
        aliases: &[],
        scope: Scope::Content,
        summary: "A section collapsed until the reader opens it.",
        when_to_use: "A solution, spoiler or long aside the reader can skip.",
        syntax: "`:::details \"Summary line\"`. Body is Markdown.",
        children: &[],
        since: 1,
        fallback: Fallback::Details,
        args: &[ArgSpec {
            name: "summary",
            kind: ArgKind::Quoted,
            required: true,
        }],
        a11y: "The summary line is the control's name.",
        animates: false,
        example: ":::details \"Show the solution\"\nThe hidden content goes here.\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "TG",
            label: "Details",
            hint: "collapsed until the reader opens it",
            keywords: "toggle spoiler collapse",
            icon: "▸",
            tone: None,
            group: MenuGroup::Text,
            picker: None,
        }),
        render: MarkdownRenderer::render_details,
    },
    DirectiveSpec {
        name: "section",
        aliases: &[],
        scope: Scope::Content,
        summary: "A small label above a group of blocks.",
        when_to_use: "Naming a run of blocks without making it a heading.",
        syntax: "`:::section label text` (no quotes), then a closing `:::` on the next line. No body.",
        children: &[],
        since: 1,
        fallback: Fallback::Label,
        args: &[ArgSpec {
            name: "label",
            kind: ArgKind::Text,
            required: true,
        }],
        a11y: "",
        animates: false,
        example: ":::section system architecture\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "§",
            label: "Section label",
            hint: "a small label over a section",
            keywords: "eyebrow",
            icon: "§",
            tone: None,
            group: MenuGroup::Text,
            picker: None,
        }),
        render: |_, block, _, _| html::render_section(&block.arg),
    },
    DirectiveSpec {
        name: "flow",
        aliases: &[],
        scope: Scope::Content,
        summary: "Boxes joined by arrows, written one to a line and laid out by the site for a wide screen and for a phone.",
        when_to_use: "What talks to what, in which order, and what happens when it fails. The first choice for any drawing of boxes and arrows: a later change is one line, not a new picture. With `@step` lines it is an animation the reader plays, so write them whenever the parts act in an order. Add `follow` when the steps are the explanation itself: they are read as paragraphs while the drawing stays in view and lights the part being read. `@box` draws a box round the ones that live together: the same machine, database or service.",
        syntax: "`:::flow \"What it shows\"`; body is one line per box, `id: Label` or `id tone: Label` (tone is acc, fnc, vio, grn, warn, bad or dim), and one per arrow, `from -> to: label` or `from --> to: label` for a dashed one. `@about` and a sentence says what it shows to a reader who cannot see it; `@direction down` runs it top to bottom everywhere. `@box Worker machine: one, two` draws a named box round two others, up to 6, each round boxes no other goes round. `@step queue, queue -> worker: A worker takes the next job.` is one step a reader can play through, up to 12: what it lights, then a sentence. `:::flow \"What it shows\" follow` makes the steps paragraphs of up to 400 characters beside a drawing that stays in view. Ids are lower-case letters, digits and hyphens. Up to 24 boxes; labels up to 32 characters. Never write coordinates.",
        children: &[],
        since: 32,
        fallback: Fallback::Arrows,
        args: &[
            ArgSpec {
                name: "caption",
                kind: ArgKind::Quoted,
                required: true,
            },
            ArgSpec {
                name: "follow",
                kind: ArgKind::Flag(crate::diagram::recipe::FOLLOW),
                required: false,
            },
        ],
        a11y: "The caption names the drawing and `@about` describes it; both are read out in place of the boxes.",
        animates: false,
        example: ":::flow \"How a job is retried\"\n@about The API puts a job on the queue, and a worker that fails puts it back.\napi fnc: API\nqueue: Job queue\nworker vio: Worker\n@box One server: api, queue\napi -> queue: push\nqueue -> worker: take\nworker --> queue: retry\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Checked,
        menu: Some(Menu {
            code: "FL",
            label: "Boxes and arrows",
            hint: "what connects to what",
            keywords: "flow diagram architecture boxes arrows drawing flowchart graph",
            icon: "⇢",
            tone: Some("var(--fnc)"),
            group: MenuGroup::Diagrams,
            picker: None,
        }),
        render: |_, block, _, problems| crate::diagram::render(block, problems),
    },
    DirectiveSpec {
        name: "diagram",
        aliases: &["svg"],
        scope: Scope::Content,
        summary: "A still picture drawn by hand as SVG, in the site's colours.",
        when_to_use: "A small static figure no other block draws: a data layout, a shape, a curve. For boxes and arrows use flow.",
        syntax: "`:::diagram` or `:::diagram \"Caption\"` (a caption numbers it as a figure and lets the text link to it with \"Figure 3\"), body is one `<svg viewBox=\"0 0 W H\" xmlns=\"http://www.w3.org/2000/svg\">`. Use theme variables (`var(--acc)`, `var(--acc-bg)`, `var(--fnc)`, `var(--fnc-bg)`, `var(--dim)`, `var(--mono)`), never raw hex colours. No blank lines inside the SVG. A drawing wider than a phone may bring its phone layout: a second `<svg data-for=\"phone\" viewBox=\"0 0 372 H\">` after the first, the same picture rearranged to run down the page, text 13 or larger. Never the same drawing made smaller.",
        children: &[],
        since: 1,
        fallback: Fallback::Figure,
        args: &[ArgSpec {
            name: "caption",
            kind: ArgKind::Quoted,
            required: false,
        }],
        a11y: "A figure needs a quoted caption or an SVG <title> that says what it shows; a <desc> carries the longer text.",
        animates: false,
        example: ":::diagram \"Source to output\"\n<svg viewBox=\"0 0 320 120\" xmlns=\"http://www.w3.org/2000/svg\">\n  <rect x=\"20\" y=\"40\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--acc-bg)\" stroke=\"var(--acc)\"/>\n  <text x=\"80\" y=\"65\" text-anchor=\"middle\" fill=\"var(--acc)\" font-family=\"var(--mono)\" font-size=\"12\">source</text>\n  <line x1=\"140\" y1=\"60\" x2=\"178\" y2=\"60\" stroke=\"var(--dim)\" stroke-width=\"1.5\"/>\n  <rect x=\"180\" y=\"40\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--fnc-bg)\" stroke=\"var(--fnc)\"/>\n  <text x=\"240\" y=\"65\" text-anchor=\"middle\" fill=\"var(--fnc)\" font-family=\"var(--mono)\" font-size=\"12\">output</text>\n</svg>\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Drawing,
        menu: Some(Menu {
            code: "DG",
            label: "SVG drawing",
            hint: "an SVG drawn in the post's colours",
            keywords: "svg figure diagram picture",
            icon: "◇",
            tone: Some("var(--fnc)"),
            group: MenuGroup::Diagrams,
            picker: None,
        }),
        render: |renderer, block, _, problems| renderer.render_diagram(block, problems),
    },
    DirectiveSpec {
        name: "safe-svg",
        aliases: &[],
        scope: Scope::Content,
        summary: "An SVG from elsewhere, with scripts, links and embedded content taken out.",
        when_to_use: "A drawing that was not written by hand: exported from a design tool, pasted from elsewhere or generated. `:::diagram` keeps an SVG as drawn, its own CSS included, and takes out only what could run or load something.",
        syntax: "`:::safe-svg` or `:::safe-svg \"Caption\"`, body is one `<svg viewBox=\"0 0 W H\">` with a `<title>` and a `<desc>`. Colours are theme variables (`var(--acc)`). No scripts, links, images, `<style>` or `foreignObject`.",
        children: &[],
        since: 1,
        fallback: Fallback::Figure,
        args: &[ArgSpec {
            name: "caption",
            kind: ArgKind::Quoted,
            required: false,
        }],
        a11y: "The SVG needs a <title> that says what it shows and a <desc> for the longer text.",
        animates: false,
        example: ":::safe-svg \"One queue\"\n<svg viewBox=\"0 0 320 80\" xmlns=\"http://www.w3.org/2000/svg\">\n  <title>One queue</title>\n  <desc>Producers write to a single queue.</desc>\n  <rect x=\"100\" y=\"20\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--acc-bg)\" stroke=\"var(--acc)\"/>\n  <text x=\"160\" y=\"45\" text-anchor=\"middle\" fill=\"var(--acc)\" font-family=\"var(--mono)\" font-size=\"12\">queue</text>\n</svg>\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Drawing,
        menu: Some(Menu {
            code: "SV",
            label: "Pasted SVG",
            hint: "an SVG from elsewhere, made safe",
            keywords: "svg figure paste sanitize safe",
            icon: "◇",
            tone: Some("var(--fnc)"),
            group: MenuGroup::Diagrams,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_safe_svg(block, problems),
    },
    DirectiveSpec {
        name: "step-by-step",
        aliases: &["diagram-sequence"],
        scope: Scope::Content,
        summary: "A drawing told in steps: one picture and one caption at a time, with Back, Next and Play.",
        when_to_use: "A process that is clearer one stage at a time, where each stage needs a picture of its own: an algorithm, a request path, a state change. It is not a sequence diagram: that is one still picture of who sends what to whom, a `sequenceDiagram` in `:::mermaid`. When the same boxes and arrows stay and only what is lit changes, `:::flow` with `@step` is shorter.",
        syntax: "`:::step-by-step [wide]` containing one or more `:::step \"Caption\"` children, each with its own `<svg>` (same rules as diagram). Repeat the unchanged parts of the figure in every step. When one step has a phone layout, every step has one, all with the same viewBox.",
        children: &["step"],
        since: 1,
        fallback: Fallback::Steps,
        args: &[ArgSpec {
            name: "wide",
            kind: ArgKind::Flag("wide"),
            required: false,
        }],
        a11y: "Every :::step needs a quoted caption; a stepper has its own Play, Pause and Back.",
        animates: true,
        example: ":::step-by-step\n:::step \"Step 1\"\n<svg viewBox=\"0 0 320 120\" xmlns=\"http://www.w3.org/2000/svg\">\n  <rect x=\"20\" y=\"40\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--acc-bg)\" stroke=\"var(--acc)\"/>\n</svg>\n:::\n:::step \"Step 2\"\n<svg viewBox=\"0 0 320 120\" xmlns=\"http://www.w3.org/2000/svg\">\n  <rect x=\"20\" y=\"40\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--acc-bg)\" stroke=\"var(--acc)\"/>\n  <rect x=\"180\" y=\"40\" width=\"120\" height=\"40\" rx=\"6\" fill=\"var(--fnc-bg)\" stroke=\"var(--fnc)\"/>\n</svg>\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Steps,
        menu: Some(Menu {
            code: "SEQ",
            label: "Step-by-step drawing",
            hint: "a drawing the reader plays",
            keywords: "diagram sequence animation animate frames steps player play next restart",
            icon: "▶",
            tone: Some("var(--vio)"),
            group: MenuGroup::Diagrams,
            picker: None,
        }),
        render: |renderer, block, _, problems| renderer.render_diagram_sequence(block, problems),
    },
    DirectiveSpec {
        name: "mermaid",
        aliases: &[],
        scope: Scope::Content,
        summary: "One still picture drawn from Mermaid text: a sequence diagram, a state diagram or another kind Mermaid has.",
        when_to_use: "What `flow` has no form for: who sends what to whom in order (`sequenceDiagram`), or how one thing changes state (`stateDiagram-v2`). Boxes and arrows are `:::flow`, and steps the reader plays are `:::step-by-step`; nothing in a Mermaid diagram moves or has buttons.",
        syntax: "`:::mermaid`, body is any valid Mermaid source (no code fence inside).",
        children: &[],
        since: 1,
        fallback: Fallback::Fence("mermaid"),
        args: &[],
        a11y: "Add a sentence before it that says what the diagram shows.",
        animates: false,
        example: ":::mermaid\ngraph TD\n  A[Client] --> B[Gateway]\n  B --> C[Service]\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::SentenceBefore,
        menu: Some(Menu {
            code: "MMD",
            label: "Mermaid diagram",
            hint: "a picture from Mermaid text",
            keywords: "graph flowchart sequence state diagram",
            icon: "⟶",
            tone: Some("var(--grn)"),
            group: MenuGroup::Diagrams,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_mermaid(block, problems),
    },
    DirectiveSpec {
        name: "chart",
        aliases: &[],
        scope: Scope::Content,
        summary: "A bar chart drawn from a table of numbers.",
        when_to_use: "Benchmarks and measurements compared across a few cases. Only numbers that were measured or given, never made up.",
        syntax: "`:::chart \"What is measured\" [unit] [lower|higher]` (which way is better); body is one line naming the categories and each series, then one line per category, cells separated by `|`. Numbers are zero or more; up to 8 series and 24 lines.",
        children: &[],
        since: 27,
        fallback: Fallback::Numbers,
        args: &[
            ArgSpec {
                name: "title",
                kind: ArgKind::Quoted,
                required: true,
            },
            ArgSpec {
                name: "unit",
                kind: ArgKind::Word,
                required: false,
            },
            ArgSpec {
                name: "better",
                kind: ArgKind::Choice(&["lower", "higher"]),
                required: false,
            },
        ],
        a11y: "Every bar says its series and value in text, and the numbers are also a table under the chart.",
        animates: false,
        example: ":::chart \"p99 latency\" ms lower\nqueue | 8 threads | 32 threads\nMutex | 104 | 410\nLock-free | 38 | 71\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Checked,
        menu: Some(Menu {
            code: "CH",
            label: "Chart",
            hint: "numbers side by side",
            keywords: "bar graph benchmark latency throughput measurements",
            icon: "▥",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, problems| crate::chart::render(block, problems),
    },
    DirectiveSpec {
        name: "memory",
        aliases: &[],
        scope: Scope::Content,
        summary: "A struct's fields drawn byte by byte, with offsets, padding and size worked out from the types.",
        when_to_use: "Explaining padding, field order, `repr`, cache lines or why a struct has the size it has. Never work the offsets out by hand or draw them as an SVG.",
        syntax: "`:::memory [\"Caption\"]`; body is a struct, either pasted Rust or `struct Name repr=C|Rust|packed|align(N)` and one `field: Type` per line. `compare repr=Rust` on its own line draws the struct above again under another representation. A type whose size its name does not give is written `field: Type (size 24, align 8)`.",
        children: &[],
        since: 28,
        fallback: Fallback::Layout,
        args: &[ArgSpec {
            name: "caption",
            kind: ArgKind::Quoted,
            required: false,
        }],
        a11y: "Every field says its offset and size in text, and the offsets are also a table under the drawing.",
        animates: false,
        example: ":::memory\nstruct Node repr=C\n  flag: bool\n  count: u64\n  id: u16\ncompare repr=Rust\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "ML",
            label: "Memory layout",
            hint: "bytes, fields and padding",
            keywords: "struct layout alignment repr offsets cache line size",
            icon: "▤",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, problems| crate::memory::render(block, problems),
    },
    DirectiveSpec {
        name: "explore",
        aliases: &[],
        scope: Scope::Content,
        summary: "Sliders a reader moves, with dots, computed numbers and a verdict that follow from them.",
        when_to_use: "A relationship the reader understands by changing the inputs: quorum sizes, capacity or latency arithmetic, a threshold. Not for a fixed set of measurements (`chart`) or a process in steps.",
        syntax: "`:::explore \"Title\"`; body, one per line: `N = slider 1..7 step 1 start 5 \"label\"` (a range may use sliders above); `dots N, filled W \"word\", ringed R \"word\"` (filled from the first, ringed from the last, 40 at most); `show \"label\" = formula`; `say condition ? \"when it holds\" : \"when not\"`. Formulas use numbers, slider names, `+ - * / %`, comparisons, `&& ||`, and `min max floor ceil round sqrt log2`. No other code runs.",
        children: &[],
        since: 29,
        fallback: Fallback::Values,
        args: &[ArgSpec {
            name: "title",
            kind: ArgKind::Quoted,
            required: true,
        }],
        a11y: "Each slider works from the keyboard and says its value, the results are announced as they change, and without scripts the block is a still picture of the starting values.",
        animates: false,
        example: ":::explore \"Quorum overlap\"\nN = slider 1..7 start 5 \"replicas N\"\nW = slider 1..N start 3 \"write to W\"\nR = slider 1..N start 3 \"read from R\"\ndots N, filled W \"written\", ringed R \"read\"\nsay R + W > N ? \"Every read sees the latest write\" : \"A read can miss the latest write\"\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Caption,
        menu: Some(Menu {
            code: "SL",
            label: "Sliders",
            hint: "the reader changes a number",
            keywords: "interactive explore slider simulate formula quorum calculator widget",
            icon: "◧",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, problems| crate::explore::render(block, problems),
    },
    DirectiveSpec {
        name: "toy",
        aliases: &[],
        scope: Scope::Content,
        summary: "A small working page the reader plays with: HTML, CSS and JavaScript in a sealed frame.",
        when_to_use: "An idea that only shows itself when the reader acts on it and no other block can do: two workers taking jobs, a cache that evicts, a protocol with a lost message. Sliders with formulas are `explore`, steps the reader only watches are `step-by-step`, and code to run is a code block with `run=\"true\"`.",
        syntax: "`:::toy \"Title\"`; one or two sentences on what it lets the reader feel, which stand in its place where it cannot run, so the toy itself says what to press; then one ```html fence with the whole toy: a `<style>` if needed, the elements, one `<script>`. The page already styles words, `<button>` (`aria-pressed` for a choice, class `go` for the main one), a row of choices (`<div class=\"seg\" role=\"group\" aria-label=\"…\">`), `<input type=\"range\">` and text fields. Colours are `var(--fg)`, `--mut`, `--dim`, `--bg`, `--panel`, `--raise`, `--line`, `--acc`, `--fnc`, `--vio`, `--grn`, `--warn`, `--bad`, and `--acc-bg` (also `-bg` for the others), never hex; letters are `var(--sans)` and `var(--mono)`. It must fit 320 px, be used with the keyboard (real buttons and inputs), move only after a press or not at all when `prefers-reduced-motion` is `reduce`, and weigh under 60 KB. It reaches no network, no storage and no file. What changes is said in an element with `aria-live=\"polite\"`. Heights in `vh` do not work.",
        children: &[],
        since: 43,
        fallback: Fallback::Words,
        args: &[ArgSpec {
            name: "title",
            kind: ArgKind::Quoted,
            required: true,
        }],
        a11y: "The title names the frame, everything in it is a real button or field, and the words before it stand in when it cannot run.",
        animates: false,
        example: ":::toy \"A cache with room for three\"\nRead pages and watch which one has to go.\n\n```html\n<style>\n  ol { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0; }\n  li { padding: 12px 4px; border: 1.5px solid var(--line); border-radius: 10px; text-align: center; font: 600 15px var(--mono); }\n  .new { border-color: var(--acc); background: var(--acc-bg); }\n</style>\n<p id=\"said\" aria-live=\"polite\">The cache is empty.</p>\n<ol id=\"cache\"></ol>\n<div class=\"seg\" id=\"pages\" role=\"group\" aria-label=\"Page to read\"></div>\n<script>\n  const cache = [];\n  const by = (id) => document.getElementById(id);\n  function read(page) {\n    const at = cache.indexOf(page);\n    const gone = at < 0 && cache.length === 3 ? cache.pop() : null;\n    if (at >= 0) cache.splice(at, 1);\n    cache.unshift(page);\n    by(\"said\").textContent = at >= 0 ? `Page ${page} was there.` : gone ? `Page ${page} came from disk and page ${gone} had to go.` : `Page ${page} came from disk.`;\n    draw();\n  }\n  function draw() {\n    by(\"cache\").innerHTML = [0, 1, 2].map((n) => `<li class=\"${n === 0 && cache[0] ? \"new\" : \"\"}\">${cache[n] ?? \"free\"}</li>`).join(\"\");\n  }\n  for (const page of \"ABCDE\") {\n    const button = document.createElement(\"button\");\n    button.textContent = page;\n    button.onclick = () => read(page);\n    by(\"pages\").append(button);\n  }\n  draw();\n</script>\n```\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Checked,
        menu: Some(Menu {
            code: "TY",
            label: "Small toy",
            hint: "something to press and try",
            keywords: "toy interactive widget html javascript simulation play demo applet",
            icon: "◉",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: MarkdownRenderer::render_toy,
    },
    DirectiveSpec {
        name: "math",
        aliases: &[],
        scope: Scope::Content,
        summary: "A formula on a line of its own, in LaTeX.",
        when_to_use: "A formula that deserves its own line.",
        syntax: "`:::math`, body is LaTeX without `$` delimiters.",
        children: &[],
        since: 1,
        fallback: Fallback::Fence("latex"),
        args: &[],
        a11y: "",
        animates: false,
        example: ":::math\ne^{i\\pi} + 1 = 0\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "∑",
            label: "Equation",
            hint: "a formula on its own line",
            keywords: "math maths latex katex",
            icon: "∑",
            tone: None,
            group: MenuGroup::Media,
            picker: None,
        }),
        render: |_, block, _, _| html::render_math(&block.body),
    },
    DirectiveSpec {
        name: "trace",
        aliases: &[],
        scope: Scope::Content,
        summary: "A recorded run of the assistant that readers step through.",
        when_to_use: "To show how the assistant worked on something: what it was asked, each step, the tools it called, what it cost. Replay only; the run is exported from the assistant's history.",
        syntax: "`:::trace <hash> \"Caption\"` then a closing `:::` on the next line. The hash is the 64-character name the run export gives. No body.",
        children: &[],
        since: 21,
        fallback: Fallback::Figure,
        args: &[
            ArgSpec {
                name: "hash",
                kind: ArgKind::Word,
                required: true,
            },
            ArgSpec {
                name: "caption",
                kind: ArgKind::Quoted,
                required: false,
            },
        ],
        a11y: "A caption that says what the run was asked; the player is operable by keyboard and shows the same steps as text.",
        animates: false,
        example: ":::trace 0000000000000000000000000000000000000000000000000000000000000000 \"What the assistant did\"\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Caption,
        menu: Some(Menu {
            code: "RUN",
            label: "Recorded run",
            hint: "an assistant run readers can step through",
            keywords: "trace assistant run replay export steps ai",
            icon: "▶",
            tone: Some("var(--vio)"),
            group: MenuGroup::Media,
            picker: Some(Picker::Trace),
        }),
        render: |_, block, _, problems| html::render_trace(block, problems),
    },
    DirectiveSpec {
        name: "codebase",
        aliases: &[],
        scope: Scope::Content,
        summary: "A small program as files in tabs, with an optional walkthrough.",
        when_to_use: "Code that only makes sense across several files, or a listing the reader is walked through a few lines at a time (one file is enough when it has steps). A listing with nothing to say about its parts is a plain code fence.",
        syntax: "`:::codebase \"Title\" [repo=owner/name] [path=folder]` containing one code fence per file, each with `filename=\"path\"` (and `run=\"true\"` on the entry), then optional `:::step <file> <lines>` children whose text narrates those lines.",
        children: &["step"],
        since: 1,
        fallback: Fallback::Body,
        args: &[ArgSpec {
            name: "title",
            kind: ArgKind::Quoted,
            required: false,
        }],
        a11y: "Every file needs a filename; a step's text says what its lines do.",
        animates: false,
        example: ":::codebase \"A queue\"\n```rust filename=\"src/main.rs\" run=\"true\"\nmod queue;\nfn main() {}\n```\n```rust filename=\"src/queue.rs\"\npub struct Queue;\n```\n:::step src/main.rs 1\nThe queue lives in its own file.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "CP",
            label: "Code project",
            hint: "files in tabs, or a few lines at a time",
            keywords: "codebase files folder repo project multi file walkthrough",
            icon: "{ }",
            tone: Some("var(--vio)"),
            group: MenuGroup::Media,
            picker: Some(Picker::Codebase),
        }),
        render: MarkdownRenderer::render_codebase,
    },
    DirectiveSpec {
        name: "timeline",
        aliases: &[],
        scope: Scope::Content,
        summary: "Dated entries down a vertical line, newest first.",
        when_to_use: "A history, release notes or a project's milestones.",
        syntax: "`:::timeline`, one entry per line: `YEAR Title — description` (an em dash). Richer form with pipes: `YEAR | Title | Description | icon | current`. The first entry is marked current unless another line says `current`. Icons: see icon-cards.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::timeline\n2026 Milestone — what happened.\n2025 Earlier — the year before.\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "TL",
            label: "Timeline",
            hint: "dates down a line",
            keywords: "calendar dates history years",
            icon: "◷",
            tone: Some("var(--acc)"),
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_timeline(&block.body, block.line, problems),
    },
    DirectiveSpec {
        name: "steps",
        aliases: &[],
        scope: Scope::Content,
        summary: "Instructions in numbered steps, each with room for text, code and pictures. A reader ticks a number when it is done.",
        when_to_use: "Something the reader does in order: an installation, a migration, a runbook. Short steps of one line each are a numbered list, steps of a drawing are `:::flow` with `@step`, and dates are `:::timeline`.",
        syntax: "`:::steps` containing `:::step \"Title\"` children in the order they are done. The number is written by itself, so the title has none; it starts with a verb. A step holds Markdown, code and other blocks.",
        children: &["step"],
        since: 42,
        fallback: Fallback::Procedure,
        args: &[],
        a11y: "Every step needs a title; its number is a button that says whether the step is done.",
        animates: false,
        example: ":::steps\n:::step \"Add an index for the free rows\"\nWithout it every worker reads the whole table to find one job.\n\n```sql\nCREATE INDEX jobs_free ON jobs (created_at) WHERE status = 'pending';\n```\n:::\n:::step \"Try it with two windows\"\nOpen `psql` twice and run the query in both. Each should get a different job.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "ST",
            label: "How-to steps",
            hint: "instructions a reader ticks off",
            keywords: "steps numbered procedure tutorial instructions checklist runbook guide",
            icon: "①",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: MarkdownRenderer::render_steps,
    },
    DirectiveSpec {
        name: "tabs",
        aliases: &[],
        scope: Scope::Content,
        summary: "Versions of one thing, in tabs or side by side.",
        when_to_use: "Alternatives of the same thing (per language, per approach) or a concept split into facets. Side by side for two versions the reader looks between, such as code before and after a change; keep code lines short there, each side is half a column.",
        syntax: "`:::tabs` containing `:::tab \"Label\"` children, one at a time; `:::tabs side-by-side` shows them next to each other. A tab holds Markdown, code, or `:::concept <word> \"Name\"` cards. Side by side, two tabs that are one code fence each in the same language get their changed lines marked by themselves. A concept's word dist, micro, rust or perf only colours the name; any other single word is shown as a tag, so use one only when it tells the reader something (default, writers). Concept body is plain text.",
        children: &["tab", "concept"],
        since: 1,
        fallback: Fallback::Headings,
        args: &[ArgSpec {
            name: SIDE_BY_SIDE,
            kind: ArgKind::Flag(SIDE_BY_SIDE),
            required: false,
        }],
        a11y: "Every tab needs a label.",
        animates: false,
        example: ":::tabs\n:::tab \"Tab label\"\n:::concept micro \"Concept name\"\nThe explanation.\n:::\n:::\n:::tab \"Another tab\"\n:::concept rust \"Its concept\"\nThe other side of it.\n:::\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "TAB",
            label: "Tabs",
            hint: "one version at a time",
            keywords: "tabs concept versions switch",
            icon: "⊟",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: MarkdownRenderer::render_tabs,
    },
    DirectiveSpec {
        name: "link-card",
        aliases: &[],
        scope: Scope::Content,
        summary: "One link as a card: its title, a line about it and its site. A YouTube video plays in it.",
        when_to_use: "A source, tool or talk worth stopping for, on a line of its own. A link inside a sentence stays a link.",
        syntax: "`:::link-card \"https://address\" \"Title\"`. Body is one line on what is there (who made it, for a video), or empty. A YouTube video address plays in the page once the reader presses it, from its `t=` when it has one.",
        children: &[],
        since: 37,
        fallback: Fallback::Link,
        args: &[
            ArgSpec {
                name: "address",
                kind: ArgKind::Quoted,
                required: true,
            },
            ArgSpec {
                name: "title",
                kind: ArgKind::Quoted,
                required: true,
            },
        ],
        a11y: "The title says where the link goes, and names the play button of a video.",
        animates: false,
        example: ":::link-card \"https://www.postgresql.org/docs/current/btree.html\" \"PostgreSQL: B-Tree Indexes\"\nHow Postgres lays out B-tree pages, splits them and removes duplicates.\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "LNK",
            label: "Link card",
            hint: "a link with its title, or a YouTube video",
            keywords: "bookmark link card url preview video youtube embed talk",
            icon: "↗",
            tone: None,
            group: MenuGroup::Media,
            picker: None,
        }),
        render: |_, block, _, problems| linked::render(block, problems),
    },
    DirectiveSpec {
        name: "accordion",
        aliases: &[],
        scope: Scope::Content,
        summary: "The numbered phases of a build, each opening to its decisions.",
        when_to_use: "A build or migration in phases, each with the decisions and reasons behind it.",
        syntax: "`:::accordion N \"Phase title\" \"subtitle\" [color] [open]` (N is a number; `open` starts it expanded) containing `:::decision Title` children (title is bare text, no quotes). Decision body is plain text.",
        children: &["decision"],
        since: 1,
        fallback: Fallback::Headings,
        args: &[
            ArgSpec {
                name: "phase",
                kind: ArgKind::Number,
                required: true,
            },
            ArgSpec {
                name: "title",
                kind: ArgKind::Quoted,
                required: true,
            },
            ArgSpec {
                name: "subtitle",
                kind: ArgKind::Quoted,
                required: false,
            },
            ArgSpec {
                name: "colour",
                kind: ArgKind::Choice(&["blue", "teal", "green", "purple", "amber", "pink"]),
                required: false,
            },
            ArgSpec {
                name: "open",
                kind: ArgKind::Flag("open"),
                required: false,
            },
        ],
        a11y: "",
        animates: false,
        example: ":::accordion 1 \"Phase title\" \"subtitle\"\n:::decision Decision\nThe reasoning.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "ACC",
            label: "Build phases",
            hint: "phases with their decisions",
            keywords: "accordion decisions migration",
            icon: "≡",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_accordion(block, problems),
    },
    DirectiveSpec {
        name: "signals",
        aliases: &[],
        scope: Scope::Content,
        summary: "A grid of design decisions with the reason for each.",
        when_to_use: "Several decisions that each deserve a title and one or two sentences of why.",
        syntax: "`:::signals` containing `:::signal Title` children (title is bare text, no quotes). Signal body is plain text.",
        children: &["signal"],
        since: 1,
        fallback: Fallback::Headings,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::signals\n:::signal Decision\nWhy it was made.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "SIG",
            label: "Design decisions",
            hint: "what was decided and why",
            keywords: "signals choices reasons",
            icon: "◈",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_signals(block, problems),
    },
    DirectiveSpec {
        name: "meta-pills",
        aliases: &[],
        scope: Scope::Content,
        summary: "Small label and value pills.",
        when_to_use: "A few facts at a glance (language, status, version).",
        syntax: "`:::meta-pills`, one `Label | Value` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::meta-pills\nLanguage | Rust\nStatus | shipping\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "MP",
            label: "Fact pills",
            hint: "label and value pills",
            keywords: "meta label value facts",
            icon: "◦",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: |_, block, _, _| html::render_meta_pills(&block.body),
    },
    DirectiveSpec {
        name: "icon-cards",
        aliases: &[],
        scope: Scope::Content,
        summary: "A stack of cards, each with an icon, a title and a description.",
        when_to_use: "A short list of equal-weight items that each deserve an icon (principles, areas, links).",
        syntax: "`:::icon-cards [accent]`, one `icon | Title | Description` per line. Icon is one of home, work, layers, book, shield, terminal, flag, star, chip, network, clock. `accent` tints the icons.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[ArgSpec {
            name: "accent",
            kind: ArgKind::Flag("accent"),
            required: false,
        }],
        a11y: "",
        animates: false,
        example: ":::icon-cards\nshield | Safe by default | Nothing publishes without the owner.\nchip | Fast | Rendering is native.\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "ICO",
            label: "Icon cards",
            hint: "an icon, a title and a line each",
            keywords: "icons cards",
            icon: "▤",
            tone: None,
            group: MenuGroup::Structure,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_icon_cards(block, problems),
    },
    DirectiveSpec {
        name: "matrix",
        aliases: &[],
        scope: Scope::Content,
        summary: "A table in a frame: options against criteria, or who talks to whom.",
        when_to_use: "Options against the same criteria, or parts against parts, when the table is the point of the passage. A small table in passing is a Markdown table.",
        syntax: "`:::matrix`, body is a Markdown table with a header row and a `|---|` separator.",
        children: &[],
        since: 1,
        fallback: Fallback::Table,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::matrix\n| From → To | Protocol | Notes |\n|---|---|---|\n| a → b | gRPC | note |\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "MX",
            label: "Comparison matrix",
            hint: "options against criteria",
            keywords: "table compare communication protocol",
            icon: "▦",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, _| html::render_matrix(&block.body),
    },
    DirectiveSpec {
        name: "grid",
        aliases: &[],
        scope: Scope::Content,
        summary: "A coverage grid of short item and description pairs.",
        when_to_use: "Components or services and what each does, in a line or two each.",
        syntax: "`:::grid` containing `:::gitem Name` children (name is bare text, no quotes). Item body is plain text.",
        children: &["gitem"],
        since: 1,
        fallback: Fallback::Headings,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::grid\n:::gitem Component\nWhat it does.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "GR",
            label: "Coverage grid",
            hint: "components and what they do",
            keywords: "components services",
            icon: "▣",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_grid(block, problems),
    },
    DirectiveSpec {
        name: "stack",
        aliases: &[],
        scope: Scope::Content,
        summary: "A grid of tools and the job each does.",
        when_to_use: "The crates, libraries or services a project uses.",
        syntax: "`:::stack`, one `name | role` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::stack\naxum | HTTP API\ntokio | async runtime\nsqlx | Postgres\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "STK",
            label: "Tech stack",
            hint: "tools and their jobs",
            keywords: "tools crates libraries",
            icon: "⚙",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, _| html::render_stack(&block.body),
    },
    DirectiveSpec {
        name: "cards",
        aliases: &[],
        scope: Scope::Content,
        summary: "A grid of cards, one per service or bounded context.",
        when_to_use: "Parts of a system with an owner, a responsibility and a few tags.",
        syntax: "`:::cards` containing `:::card <color> \"Name\" \"owns: responsibility\"` children. Color is blue, teal, green, purple, amber or pink. In the body, lines starting with `-` become tags; other lines become the description.",
        children: &["card"],
        since: 1,
        fallback: Fallback::Headings,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::cards\n:::card blue \"service-name\" \"owns: responsibility\"\n- pattern\nA sentence describing the service.\n:::\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: Some(Menu {
            code: "CRD",
            label: "Service cards",
            hint: "one card per service",
            keywords: "services",
            icon: "▤",
            tone: None,
            group: MenuGroup::Data,
            picker: None,
        }),
        render: |_, block, _, problems| html::render_cards(block, problems),
    },
    DirectiveSpec {
        name: "eyebrow",
        aliases: &[],
        scope: Scope::Page,
        summary: "A small uppercase line above a heading.",
        when_to_use: "Page-level framing on built pages.",
        syntax: "`:::eyebrow text`, then a closing `:::`. No body.",
        children: &[],
        since: 1,
        fallback: Fallback::Drop,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::eyebrow currently\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, _| html::render_eyebrow(&block.arg),
    },
    DirectiveSpec {
        name: "uses-section",
        aliases: &[],
        scope: Scope::Page,
        summary: "A gear list group for the /uses page.",
        when_to_use: "Only on the /uses page.",
        syntax: "`:::uses-section [colour] Title`, one `Name | Description | tag` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::Headings,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::uses-section Languages\nRust | Systems and services | daily\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, problems| html::render_uses_section(block, problems),
    },
    DirectiveSpec {
        name: "now-status",
        aliases: &[],
        scope: Scope::Page,
        summary: "Two-up status cards for /now.",
        when_to_use: "Only on the /now page.",
        syntax: "`:::now-status`, one `label | value | sub | purple|warn|acc` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::Body,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::now-status\nBuilding | genuine.dev | the assistant | acc\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, _| html::render_now_status(&block.body),
    },
    DirectiveSpec {
        name: "now-progress",
        aliases: &[],
        scope: Scope::Page,
        summary: "Roadmap progress bars for /now.",
        when_to_use: "Only on the /now page.",
        syntax: "`:::now-progress`, an optional first line `# title`, then `label | percent | acc|blue|purple|warn` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::Body,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::now-progress\nAssistant | 40 | acc\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, _| html::render_now_progress(&block.body),
    },
    DirectiveSpec {
        name: "now-chips",
        aliases: &[],
        scope: Scope::Page,
        summary: "A row of pills for /now.",
        when_to_use: "Only on the /now page.",
        syntax: "`:::now-chips`, one pill per line; a leading `*` styles it with the accent.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::now-chips\n*Rust\nWASM\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, _| html::render_now_chips(&block.body),
    },
    DirectiveSpec {
        name: "now-reading",
        aliases: &[],
        scope: Scope::Page,
        summary: "Book rows for /now.",
        when_to_use: "Only on the /now page.",
        syntax: "`:::now-reading`, one `color | title | author | progress` per line.",
        children: &[],
        since: 1,
        fallback: Fallback::List,
        args: &[],
        a11y: "",
        animates: false,
        example: ":::now-reading\nacc | Designing Data-Intensive Applications | Martin Kleppmann | 60\n:::",
        editor: EditorForm::Source,
        told_by: ToldBy::Words,
        menu: None,
        render: |_, block, _, _| html::render_now_reading(&block.body),
    },
];

/// The catalogue entry for a directive name or alias.
pub fn find(name: &str) -> Option<&'static DirectiveSpec> {
    DIRECTIVES
        .iter()
        .find(|spec| spec.name == name || spec.aliases.contains(&name))
}

/// " (Boxes and arrows)": what people see a block called, so a model speaks of it by that name and knows it when it is asked for by it.
pub(crate) fn called(spec: &DirectiveSpec) -> String {
    spec.menu
        .map_or_else(String::new, |menu| format!(" ({})", menu.label))
}

/// One line per directive of `scope`, in registry order so a provider's prompt cache stays valid: what an agent's system
/// prompt carries. `describe` gives the whole entry when the agent is about to write one.
pub fn index(scope: Scope) -> String {
    DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == scope)
        .map(|spec| format!("- `:::{}`{}: {}", spec.name, called(spec), spec.summary))
        .collect::<Vec<_>>()
        .join("\n")
}

/// The directive section of an AI prompt: one block per directive in a fixed order, so a prompt
/// that includes it stays cacheable. `Scope::Page` directives are left out of content prompts.
pub fn prompt_reference(scope: Scope) -> String {
    let mut out = String::from(
        "This site supports `:::name ... :::` directive blocks for richer content than plain Markdown. \
         Use one where it genuinely fits, copy the syntax exactly, close every block with a line holding only `:::`, \
         and keep any that already exist in text you edit instead of flattening them.\n",
    );
    for spec in DIRECTIVES.iter().filter(|spec| spec.scope == scope) {
        out.push_str(&format!(
            "\n### :::{name}{called}\n{summary} Use for: {when}\nSyntax: {syntax}\nExample:\n{example}\n",
            name = spec.name,
            called = called(spec),
            summary = spec.summary,
            when = spec.when_to_use,
            syntax = spec.syntax,
            example = spec.example,
        ));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{MarkdownRenderer, NoLinkTargets, Renderer};

    #[test]
    fn every_example_renders_without_a_diagnostic() {
        for spec in DIRECTIVES {
            let rendered = MarkdownRenderer::new().render(spec.example, &NoLinkTargets);
            assert!(
                rendered.diagnostics.is_empty(),
                ":::{} example raised {:?}",
                spec.name,
                rendered.diagnostics
            );
            assert!(
                !rendered.html.trim().is_empty(),
                ":::{} example rendered nothing",
                spec.name
            );
        }
    }

    #[test]
    fn every_alias_renders_like_its_directive() {
        for spec in DIRECTIVES {
            for alias in spec.aliases {
                let source = spec.example.replacen(spec.name, alias, 1);
                let rendered = MarkdownRenderer::new().render(&source, &NoLinkTargets);
                assert!(
                    rendered.diagnostics.is_empty(),
                    ":::{alias}: {:?}",
                    rendered.diagnostics
                );
            }
        }
    }

    #[test]
    fn the_icon_list_names_every_icon_the_renderer_draws() {
        let icon_cards = find("icon-cards").expect("icon-cards entry");
        for icon in crate::html::directive_icon_names() {
            assert!(
                icon_cards.syntax.contains(icon),
                "icon `{icon}` is not in the icon-cards syntax"
            );
        }
    }

    #[test]
    fn child_directives_appear_in_their_parents_examples() {
        for spec in DIRECTIVES {
            for child in spec.children {
                assert!(
                    spec.example.contains(&format!(":::{child}")),
                    ":::{} lists child `{child}` but its example never uses it",
                    spec.name
                );
            }
        }
    }

    #[test]
    fn every_block_a_post_can_hold_is_in_the_menus_and_no_page_block_is() {
        for spec in DIRECTIVES {
            assert_eq!(
                spec.menu.is_some(),
                spec.scope == Scope::Content,
                ":::{}",
                spec.name
            );
        }
    }

    #[test]
    fn the_index_is_one_line_per_content_directive_in_registry_order() {
        let index = index(Scope::Content);
        let names: Vec<&str> = DIRECTIVES
            .iter()
            .filter(|spec| spec.scope == Scope::Content)
            .map(|spec| spec.name)
            .collect();
        let lines: Vec<&str> = index.lines().collect();
        assert_eq!(lines.len(), names.len());
        for (line, name) in lines.iter().zip(names) {
            assert!(line.starts_with(&format!("- `:::{name}` (")), "{line}");
        }
    }

    #[test]
    fn the_content_reference_leaves_page_only_blocks_out() {
        let reference = prompt_reference(Scope::Content);
        assert!(reference.contains("### :::callout"));
        assert!(!reference.contains("now-status"));
    }
}

/// Every name a `:::` line may open with: directives, their other names, and the children they own.
fn known_names() -> impl Iterator<Item = &'static str> {
    DIRECTIVES.iter().flat_map(|spec| {
        std::iter::once(spec.name)
            .chain(spec.aliases.iter().copied())
            .chain(spec.children.iter().copied())
    })
}

/// How many single-character edits turn `a` into `b`.
fn edit_distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut diagonal = row[0];
        row[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let above = row[j + 1];
            row[j + 1] = (diagonal + usize::from(ca != *cb))
                .min(above + 1)
                .min(row[j] + 1);
            diagonal = above;
        }
    }
    row[b.len()]
}

/// The one known directive name a misspelling is within two edits of (and under a third of its length away), or `None`
/// when no name is close or two are equally close, since guessing between them could change the meaning.
pub fn nearest_name(name: &str) -> Option<&'static str> {
    let allowed = (name.chars().count() / 3).clamp(1, 2);
    let mut best: Option<(usize, &'static str)> = None;
    let mut tied = false;
    for candidate in known_names() {
        let distance = edit_distance(name, candidate);
        if distance == 0 || distance > allowed {
            continue;
        }
        match best {
            Some((d, found)) if distance == d && found != candidate => tied = true,
            Some((d, _)) if distance > d => {}
            _ => {
                best = Some((distance, candidate));
                tied = false;
            }
        }
    }
    best.filter(|_| !tied).map(|(_, name)| name)
}

/// The name in a renderer message such as "unknown directive `:::callou` — only its body is rendered".
pub fn unknown_directive_name(message: &str) -> Option<&str> {
    let rest = message.strip_prefix("unknown directive `:::")?;
    rest.split('`').next().filter(|name| !name.is_empty())
}

/// `line` with its misspelt directive name corrected, when `message` says the name is unknown and one known name is close.
pub fn corrected_line(line: &str, message: &str) -> Option<String> {
    let name = unknown_directive_name(message)?;
    let fixed = nearest_name(name)?;
    let trimmed = line.trim_start();
    let rest = trimmed.strip_prefix(":::")?.strip_prefix(name)?;
    // The name must end there: `:::callou` is not the start of `:::callout`.
    if rest
        .chars()
        .next()
        .is_some_and(|c| c.is_alphanumeric() || c == '-')
    {
        return None;
    }
    let indent = &line[..line.len() - trimmed.len()];
    Some(format!("{indent}:::{fixed}{rest}"))
}

#[cfg(test)]
mod repair_tests {
    use super::*;
    use crate::Diagnostic;

    fn unknown(line: usize, name: &str) -> Diagnostic {
        Diagnostic {
            line,
            message: format!("unknown directive `:::{name}` — only its body is rendered"),
        }
    }

    #[test]
    fn a_misspelt_name_goes_to_the_one_close_known_name() {
        assert_eq!(nearest_name("callou"), Some("callout"));
        assert_eq!(nearest_name("acordion"), Some("accordion"));
        assert_eq!(nearest_name("mermad"), Some("mermaid"));
    }

    #[test]
    fn a_name_far_from_everything_is_left_alone() {
        assert_eq!(nearest_name("home-divider"), None);
        assert_eq!(nearest_name("nope"), None);
    }

    #[test]
    fn only_the_name_changes_and_the_rest_of_the_line_stays() {
        let line = r#"  :::callou warn "Heads up""#;
        let message = unknown(1, "callou").message;
        assert_eq!(
            corrected_line(line, &message).as_deref(),
            Some(r#"  :::callout warn "Heads up""#)
        );
        // A name that is only the start of a longer one is not the same name.
        assert_eq!(
            corrected_line(":::calloutx", &unknown(1, "callou").message),
            None
        );
    }
}
