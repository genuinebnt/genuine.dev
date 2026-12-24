# Document Grammar (v3) — CRDT WYSIWYG editor

The **logical** document model: what the renderer and the editor's structured
NodeViews consume *after* the CRDT layer has merged concurrent edits and resolved
them to a single tree. The CRDT machinery (replicated sequences, registers, the
inline text model) sits underneath this grammar and is out of scope here.

v3 folds every genuine.dev block directive (`backend/src/infra/render.rs`,
`frontend/lib/directives.ts`) into the Notion-style block model from v2. It
supersedes the v2 grammar.

**Last updated: 2026-08-27.**

---

## 1. Design principles

1. **Every block kind is usable everywhere.** Any `BlockKind` may appear at the
   top level of a `Document` or inside any container's `Block*` — a callout
   inside a timeline entry inside a column inside a toggle is legal. There is no
   page-type gating and no "this only nests one level" rule. Renderers may choose
   to *style* a block differently by context (a `Hero` at document top vs. buried
   mid-page) but must not reject it.

2. **Structured content is `Block*`, not flat text.** Wherever a folio directive
   currently treats an item body as one escaped paragraph (`:::signal`,
   `:::decision`, `:::gitem`, `:::concept`, timeline detail…), the grammar gives
   it `Block*`. Existing single-paragraph content is the degenerate case. Only
   genuinely inline fields — a title, a year label, a caption, a tag — stay
   `Spans`.

3. **Every `Block` and every repeatable sub-item carries a `BlockId`.** Timeline
   entries, cards, tabs, diagram steps, decisions, table rows, columns, list
   items, pills — all of them. This is the substantive change from the directive
   model, where items are positional lines in a text blob. With stable ids,
   concurrent insert / delete / reorder / edit of *different* items merges
   cleanly; only edits to the *same* scalar field of the *same* item conflict.

4. **View state is never in the model.** Collapsed/expanded, active tab, current
   diagram step, selection, hover, "which accordion phase is open" — all
   client-only. The grammar carries at most a *seed* hint (`Open?`) that the
   client consumes once and then owns.

5. **Dynamic blocks store parameters, not content.** `TableOfContents`,
   `FeaturedArticles` hold only their
   query/label arguments; their body is a live projection computed at render
   time and is never persisted into the document.

### CRDT mapping (informative)

| Grammar construct | CRDT primitive |
|---|---|
| `Block*`, `X+` ordered children | replicated sequence of `BlockId` |
| `Spans` / `Run` / `MarkRange` | inline text CRDT (RGA + Peritext-style marks) |
| `Level`, `CalloutTone`, `Ratio`, `Checked`, `Language`, every boolean flag | last-writer-wins register |
| `RawText`, `SvgSource`, `MermaidSource`, `LatexSource` | text-sequence CRDT *or* LWW blob (implementation's choice) |
| `BlockId`, `PageId`, `FileId` | assigned once at creation, never reused |

`MarkRange` offsets are **logical positions within the merged `RunText`**, resolved
after the text CRDT has converged. `Expand` is the Peritext boundary rule: whether
a mark absorbs text inserted exactly at its `start` / `end`.

### Relationship to Peritext

This inline model is deliberately a **Peritext-style rich-text CRDT** (Ink &
Switch, 2021) — the same lineage as Automerge's `mark` / `unmark` and Yjs
formatting attributes.

Where it lines up:

- **Text and formatting are separate.** The character sequence is an ordinary
  sequence CRDT; formatting is a set of *marks over ranges*, not per-character
  attributes in the replicated state. `Spans ::= Run*` is the **flattened
  projection** — maximal substrings with a constant mark set — which is exactly
  Peritext's render-time output form, not its storage form.
- **`Expand` is Peritext's endpoint bias.** `none | before | after | both` maps
  directly to whether each endpoint anchors before/after its neighbouring
  character, i.e. whether the mark grows when text is typed at the boundary.
  Conventionally `bold`/`italic` → `after` (typing at the end keeps the style),
  `link` → `none` (typing at the end escapes the link).
- **Same-type boolean marks union on merge** (`bold` over `[0,4)` + `bold` over
  `[2,6)` ⇒ `[0,6)`); `unmark` splits a range. Valued marks (`link`, `mention`,
  `date`, `blockmention`) resolve **last-writer-wins** per overlapping range.
  Annotation-style marks (comments, if added) are multi-value and coexist.

Where the underlying CRDT must go beyond what this grammar shows:

- **Endpoints anchor to stable character identifiers, not integers.** The
  `Offset` integers here exist only in the post-merge logical view. In the
  replicated state each `MarkRange` endpoint is `(characterId, side)` so a
  concurrent insert/delete elsewhere in the run can't smear the mark. Do **not**
  store marks as integer offsets.
- **Mark identity across runs.** A single logical `link`/comment that spans mixed
  formatting flattens into several adjacent `MarkRange`s. If marks need to be
  selected and edited as a unit later, carry an optional `MarkId` that ties the
  pieces together (see §5). Peritext keeps this identity; the flattened form here
  drops it by default.

Peritext itself is inline-only; the block tree (a sequence CRDT of `BlockId`)
is the standard complement, and pairing the two is the mainstream design.

---

## 2. Folio directive → block kind

| Directive | Block kind |
|---|---|
| `:::callout [tone] "title"` | `Callout` (`CalloutTone`) |
| `:::aside emoji "title"` | `Aside` |
| `:::quote "attribution"` | `Quote` (with `Attribution`) |
| `:::details "summary"` | `Toggle` |
| `:::diagram` / `:::svg` | `Diagram` |
| `:::diagram-sequence` / `:::step` | `DiagramSequence` / `DiagramStep` |
| `:::trace <hash> "Caption"` | `Trace` (a recorded assistant run: the 64-character hash a run export gives, then an optional quoted caption; no body; the steps load from `/api/agent/snapshots/{hash}` when the block scrolls near) |
| `:::mermaid` | `Mermaid` |
| `:::math` | `Equation` |
| `:::matrix` | `Table` (`TableStyle = matrix`) |
| `:::stack` | `Stack` / `StackEntry` |
| `:::meta-pills` | `MetaPills` / `MetaPill` |
| `:::section` | `SectionLabel` |
| `:::eyebrow` | `Eyebrow` |
| `:::cards` / `:::card` | `ServiceCards` / `ServiceCard` |
| `:::accordion` / `:::decision` | `Accordion` / `AccordionSection` / `Decision` |
| `:::grid` / `:::gitem` | `Grid` / `GridItem` |
| `:::signals` / `:::signal` | `Signals` / `TitledNote` |
| `:::tabs` / `:::tab` / `:::concept` | `Tabs` / `Tab` / `ConceptCard` |
| `:::steps` / `:::step` | `Steps` / `Step` |
| `:::toy` (words, then one `html` fence) | `Toy` |
| `:::timeline` | `Timeline` / `TimelineItem` |
| `:::icon-cards` | `IconCards` / `IconCardItem` |
| `:::uses-section` | `UsesSection` / `UsesItem` |
| `:::now-status` | `NowStatus` / `NowStatusCard` |
| `:::now-progress` | `NowProgress` / `NowProgressRow` |
| `:::now-chips` | `NowChips` / `NowChip` |
| `:::now-reading` | `NowReading` / `NowReadingRow` |

`:::codebase "title" [repo=owner/name] [path=folder]` (a code project: `filename=` fences plus positional `:::step <file> <lines>`;
`repo=` and `path=` are optional and turn on "Open in GitHub": each file links to `github.com/<repo>/blob/HEAD/<path>/<file>`,
a value that could leave github.com or climb out of the folder is refused with a diagnostic) is not a
structured block kind in the editor: it stays a `Directive` atom whose source the project form rewrites, like
cards and timelines. The form reads and writes it through `render::project` (`parse_project`, `write_project`;
WASM `codebase_parse`, `codebase_write`), with these rules: a file is a fence with a `filename=` (relative path,
unique, at most 120 characters, `A-Za-z0-9._/-`), `run="true"` marks the one entry, `highlight=`, `ins=` and `del=`
are line ranges, any other `key="value"` on the fence is kept as written; steps are ordered and point at a file and
optional ranges, then an optional `color=1`..`color=10` that colours the step's lit lines, margin badge, scrubber tick and flag (without it the
reader cycles the ten colours by position, so older posts look the same). Anything else in the block (text between the files, a fence with no name, an attribute without
quotes) is reported and the form is not offered. See `docs/redesign/CODEBASE.md`.

The case-study-only directives (`:::hero`, `:::rainbow`, `:::comm-table`,
`:::signal-list`/`:::sig`, `:::footer-links`, `:::featured-projects`,
`:::portfolio-projects`) were removed with the project kind on 2026-11-01, and the Home layout ones
(`:::home-divider`, `:::featured-articles`) with the Home redesign the same day.

Core Notion-style kinds with no directive equivalent: `Paragraph`, `Heading`,
`List`, `Divider`, `Image`, `Video`, `File`, `Bookmark`, `Embed`, `ColumnList`,
`Table`, `Code`, `Equation`, `SyncedBlock`, `TableOfContents`.

---

## 3. Grammar (EBNF)

```ebnf
(* ========================================================= *)
(*            LOGICAL DOCUMENT GRAMMAR (v3)                   *)
(*   CRDT machinery is underneath and resolved before this   *)
(*   logical representation is consumed by the renderer.     *)
(*   Every BlockKind may nest inside any container.          *)
(* ========================================================= *)

Page      ::= PageId Document
Document  ::= Block*

Block     ::= BlockId BlockKind

BlockKind ::= (* -- prose ------------------------------------------------ *)
              Paragraph
            | Heading
            | List
            | Divider
              (* -- containers ----------------------------------------- *)
            | Quote
            | Toggle
            | Callout
            | Aside
            | ColumnList
              (* -- code, math, diagrams ----------------------------- *)
            | Code
            | Equation
            | Mermaid
            | Diagram
            | DiagramSequence
              (* -- media & external refs --------------------------- *)
            | Image
            | Video
            | File
            | Bookmark
            | Embed
              (* -- tables ----------------------------------------- *)
            | Table
            | CommTable
              (* -- structured collections ------------------------ *)
            | Timeline
            | IconCards
            | ServiceCards
            | Grid
            | Signals
            | Accordion
            | Tabs
            | Stack
            | MetaPills
            | UsesSection
              (* -- synced / generated -------------------------- *)
            | SyncedBlock
            | TableOfContents
              (* -- page composition (usable anywhere) --------- *)
            | Eyebrow
            | SectionLabel
            | HomeDivider
            | NowStatus
            | NowProgress
            | NowChips
            | NowReading
            | FeaturedArticles


(* ========================================================= *)
(*                          PROSE                            *)
(* ========================================================= *)

Paragraph ::= Spans
Heading   ::= Level Spans
Level     ::= 1 | 2 | 3
Divider   ::= ε


(* ========================================================= *)
(*                       CONTAINERS                          *)
(* ========================================================= *)

Quote       ::= Attribution? Spans Block*
                (* Spans = quote text; Block* = trailing paragraphs *)
Attribution ::= Spans

Toggle      ::= Spans Block*
                (* Spans = disclosure label; covers the folio `:::details`.  *)
                (* collapsed/expanded is view state, not model state         *)

Callout     ::= Icon? CalloutTone? Spans Block*

Aside       ::= Emoji Spans Block*
                (* the "character aside" — emoji speaker + note *)

Icon        ::= Emoji | FileId

CalloutTone ::= default | gray | brown | orange | yellow      (* Notion palette   *)
              | green  | blue | purple | pink   | red
              | note   | info | tip    | warn   | danger | success
                                                             (* semantic aliases *)


(* ========================================================= *)
(*                      SYNCED BLOCK                         *)
(* ========================================================= *)

SyncedBlock ::= Original | Reference
Original    ::= Block*
Reference   ::= BlockId        (* resolves to the corresponding Original *)


(* ========================================================= *)
(*                          LISTS                            *)
(* ========================================================= *)

List      ::= ListKind ListItem+
ListKind  ::= bulleted | numbered | todo
ListItem  ::= BlockId Checked? Spans Block*
              (* Spans = the item line; Block* = nested content (any kind) *)
Checked   ::= true | false


(* ========================================================= *)
(*                  CODE / MATH / DIAGRAMS                   *)
(* ========================================================= *)

Code            ::= Language? FileName? HighlightLines? Wrap? RawText
Language        ::= String
HighlightLines  ::= Integer (',' Integer)*
Wrap            ::= true | false
RawText         ::= String

Equation        ::= LatexSource        (* also the target of a `:::math` block *)
LatexSource     ::= String

Mermaid         ::= MermaidSource
MermaidSource   ::= String

Diagram         ::= Wide? SvgSource PhoneSvg?    (* inline SVG, theme-adaptive; `:::diagram` / `:::svg` *)
PhoneSvg        ::= SvgSource            (* `<svg data-for="phone">`: the same drawing, 400 or less across *)
SvgSource       ::= String

DiagramSequence ::= Wide? DiagramStep+
DiagramStep     ::= BlockId Caption SvgSource PhoneSvg?
Caption         ::= String
Wide            ::= true | false       (* lifts the reading-width cap *)


(* ========================================================= *)
(*                          MEDIA                            *)
(* ========================================================= *)

Image     ::= FileId Caption?
Video     ::= FileId FileName? Caption?
File      ::= FileId FileName Caption?
FileName  ::= String
Caption   ::= Spans


(* ========================================================= *)
(*                  EXTERNAL REFERENCES                      *)
(* ========================================================= *)

Bookmark      ::= Url BookmarkMeta?
BookmarkMeta  ::= Title? Description? PreviewImage?
Title         ::= String
Description   ::= String
PreviewImage  ::= FileId | Url

Embed         ::= Url EmbedProvider?
EmbedProvider ::= String               (* dispatch key: youtube, figma, … *)


(* ========================================================= *)
(*                          LAYOUT                           *)
(* ========================================================= *)

ColumnList ::= Column+
Column     ::= BlockId Ratio? Block*
Ratio      ::= Float                   (* sibling ratios normally sum to 1.0 *)


(* ========================================================= *)
(*                    TABLE OF CONTENTS                      *)
(* ========================================================= *)

TableOfContents ::= ε                  (* live view generated from headings *)


(* ========================================================= *)
(*                          TABLES                           *)
(* ========================================================= *)

Table           ::= TableStyle? TableWidth HasColumnHeader? HasRowHeader? TableRow+
TableStyle      ::= plain | matrix     (* `matrix` = the folio comm-matrix wrapper *)
TableWidth      ::= Integer
TableRow        ::= BlockId Cell{TableWidth}   (* row arity == TableWidth *)
Cell            ::= Spans
HasColumnHeader ::= true | false
HasRowHeader    ::= true | false

(* Service-to-service communication table — fixed, typed columns. *)
CommTable       ::= CommRow+
CommRow         ::= BlockId Call Protocol ProtocolClass Pattern Failure
Call            ::= Spans              (* e.g. "gateway → service" *)
Protocol        ::= String             (* e.g. "gRPC" *)
ProtocolClass   ::= String             (* tag class: sync | async | … *)
Pattern         ::= Spans
Failure         ::= Spans


(* ========================================================= *)
(*                 STRUCTURED COLLECTIONS                    *)
(* ========================================================= *)

Timeline      ::= TimelineItem+
TimelineItem  ::= BlockId Term Title Block* DirectiveIcon? Current?
Term          ::= Spans               (* left-column label, usually a year *)
Title         ::= Spans
Current       ::= true | false        (* highlighted entry; first if none marked *)

IconCards     ::= Accent? IconCardItem+
IconCardItem  ::= BlockId DirectiveIcon Title Block*
Accent        ::= true | false        (* tint the icon wells *)

ServiceCards  ::= ServiceCard+
ServiceCard   ::= BlockId CardColor Name Owns? Tag* Block*
Name          ::= Spans
Owns          ::= Spans               (* "owns: <responsibility>" *)
Tag           ::= String              (* pattern chips *)

Grid          ::= GridItem+
GridItem      ::= BlockId Title Block*     (* service/component name, then notes *)

Signals       ::= TitledNote+
TitledNote    ::= BlockId Spans Block*     (* title, then body *)

Accordion         ::= AccordionSection+
AccordionSection  ::= BlockId Ordinal Title Subtitle? PhaseColor? Open? Decision+
Ordinal           ::= Integer
Subtitle          ::= Spans
Decision          ::= BlockId Spans Block*
PhaseColor        ::= default | blue | purple | pink | green | warn
Open              ::= true | false    (* seed hint only — view state thereafter *)

Tabs        ::= Tab+
Tab         ::= BlockId Label ConceptCard+
ConceptCard ::= BlockId ConceptDomain Name Block*
Label       ::= Spans

Stack       ::= StackEntry+
StackEntry  ::= BlockId Name Role?
Role        ::= Spans

MetaPills   ::= MetaPill+
MetaPill    ::= BlockId PillLabel PillValue?
PillLabel   ::= Spans
PillValue   ::= Spans

UsesSection    ::= AccentColor? SectionHeading UsesItem+
SectionHeading ::= Spans              (* rendered as an <h2> with a coloured bar *)
UsesItem       ::= BlockId Name Description Tag?


(* ========================================================= *)
(*        PAGE COMPOSITION  (no gating — usable anywhere)    *)
(* ========================================================= *)

Eyebrow      ::= Spans
SectionLabel ::= Spans                (* `:::section` — small-caps label *)

HomeDivider ::= ε

NowStatus      ::= NowStatusCard+
NowStatusCard  ::= BlockId StatusLabel StatusValue StatusSub? StatusTone?
StatusLabel    ::= Spans
StatusValue    ::= Spans
StatusSub      ::= Spans
StatusTone     ::= default | acc | purple | warn

NowProgress    ::= ProgressTitle? NowProgressRow+
ProgressTitle  ::= Spans
NowProgressRow ::= BlockId ProgressLabel Percent ProgressColor?
ProgressLabel  ::= Spans
Percent        ::= Integer            (* clamped 0..=100 *)
ProgressColor  ::= acc | blue | purple | warn

NowChips  ::= NowChip+
NowChip   ::= BlockId Accent? Spans

NowReading    ::= NowReadingRow+
NowReadingRow ::= BlockId SpineColor BookTitle Author Progress
SpineColor    ::= CssColor
BookTitle     ::= Spans
Author        ::= Spans
Progress      ::= Spans

FeaturedArticles  ::= SlotLabel?      (* live query slot — parameters only *)
SlotLabel  ::= String


(* ========================================================= *)
(*                       INLINE TEXT                         *)
(* ========================================================= *)

Spans     ::= Run*
Run       ::= RunText MarkRange*
RunText   ::= String
MarkRange ::= Mark Offset Offset Expand   (* [start, end) over RunText *)
Expand    ::= none | before | after | both


(* ========================================================= *)
(*                           MARKS                           *)
(* ========================================================= *)

Mark      ::= bold
            | italic
            | strike
            | code
            | accent                       (* fixed-accent highlight *)
            | link(Url)
            | pagelink(PageId)             (* the `[[wikilink]]` target *)
            | mention(UserId)
            | date(DateMention)
            | blockmention(BlockId)

DateMention ::= Date EndDate? Reminder?
Date      ::= String
EndDate   ::= String
Reminder  ::= String


(* ========================================================= *)
(*                    VALUE-OBJECT VOCAB                     *)
(* ========================================================= *)

DirectiveIcon ::= home | work | layers | book | shield | terminal
                | flag | star | chip | network | clock
              (* fixed set, shared by Timeline and IconCards so one name
                 means one glyph everywhere; never author-supplied SVG *)

CardColor     ::= blue | teal | green | purple | amber | pink
                | gateway | queue | worker | delivery | scheduler | admin
                                              (* legacy role names — still accepted *)

ConceptDomain ::= dist | sysdes | micro | rust | perf | dsa


(* ========================================================= *)
(*                         IDENTITY                          *)
(* ========================================================= *)

PageId    ::= UUID
BlockId   ::= UUID
FileId    ::= UUID
UserId    ::= UUID

Offset      ::= Integer
Url         ::= String
Emoji       ::= String
Float       ::= Float
CssColor    ::= String     (* `#rrggbb` or a CSS custom property, e.g. var(--acc) *)
AccentColor ::= CssColor
```

---

## 4. Semantic invariants (not expressible in the grammar)

- **Table row arity.** Every `TableRow` has exactly `TableWidth` cells. Widening
  or narrowing the table is a structural edit that must add/remove one `Cell`
  (with its own `BlockId`) in every row atomically.
- **Column ratios.** Sibling `Column.Ratio` values are advisory and normally sum
  to `1.0`; a renderer normalises rather than rejecting.
- **`Current` / `Open` uniqueness.** At most one `TimelineItem` per `Timeline`
  should carry `Current = true`; if none does, the renderer highlights the first.
  `Open` is a one-shot seed consumed by the client on first mount.
- **`Reference` resolution.** A `SyncedBlock` `Reference` must resolve to an
  `Original` on some page; a dangling reference renders as an inert placeholder,
  never an error.
- **Dynamic blocks are read-only projections.** The children a renderer computes
  for `TableOfContents` / `FeaturedArticles` are never written
  back into the document tree.
- **`Percent`** is clamped to `0..=100` on construction (parse, don't validate).
- **Icon vocabulary is closed.** `DirectiveIcon` values outside the listed set
  are a diagnostic, not a passthrough — the field is plain text and must not
  become raw markup.

---

## 5. Extension points

- **Inline marks.** `highlight(CalloutTone)`, `underline`, `sub`, `sup`,
  `footnote(BlockId)` slot in without touching block productions.
- **`MarkId` on `MarkRange`.** An optional stable id so a link/comment that
  flattened across several runs is still one logical, selectable mark (Peritext
  keeps mark identity; the flattened projection here drops it).
- **Annotation marks.** `comment(ThreadId)` as a multi-value mark — overlapping
  comments coexist rather than resolving LWW.
- **Table cells → `Block*`.** `Cell ::= Spans` today for a clean width invariant;
  promoting to `Block*` is compatible if the invariant is kept on cell *count*.
- **Collection unification.** `Signals`, `Accordion/Decision`, `Grid` and
  `ConceptCard` share a `BlockId <inline label> Block*` shape; they are kept as
  distinct kinds for now because they render differently and a merge would lose
  the semantic name. Revisit if a fifth appears (rule of three).
- **`CalloutTone` split.** The Notion palette and the semantic aliases coexist in
  one enum for back-compat; a future migration could canonicalise aliases to
  palette colours and keep the alias only as an input synonym.
```
