# Code project: a multi-file code block for posts

**Status:** design approved (2026-12-14); the reader is built (2026-12-18: fence markers, parser node, `:::codebase` rendering, `lib/codeProject/`, `cp-*` styles). The editor, import and Run are next. Board: [`Codebase.dc.html`](Codebase.dc.html)
(layout of every state) and [`CodebaseBlock.dc.html`](CodebaseBlock.dc.html) (the working reader block: click
Next, Play, Run, the file list and the tabs). Open `index.html`, pick **Code project**. Decision record: ADR-111
in [ARCHITECTURE.md](../ARCHITECTURE.md), proposed. Open questions for the owner are at the end.

## What it is

A post can show a whole small program, not a snippet: a file list, tabs, the code with its lines lit, and an
optional step-by-step walkthrough, in the look of anneal's workspace. The author writes one block; the reader
can read it as an article, step through it, or press Run.

Nothing about it is a second code system. Each file is the code fence the site already renders, with the same
`filename=`, `highlight=` and `run="true"`. A project is a directive around those fences.

## Where it appears

| Place | What the person sees |
|---|---|
| Reader (`/writing/[slug]`, also Wiki and Series pages) | The block, wider than the reading column like the diagram player (max 1040 px). File list, tabs, path bar, code, output panel, walkthrough, status line. |
| Editor (`/admin/edit/[slug]`) | A block like the others: slash menu **Code project**, the kind tag on selection, the file list editable in place, steps made from selected lines, the inspector's **Block** tab for title, entry, steps, size and checks. |
| Markdown view / backup / GitHub mirror | The directive below, as text. No new table, no migration. |
| Feeds, EPUB, print, no script | Every file stacked as an ordinary code block with its file name (see "Progressive enhancement"). |
| Search | Each file is indexed as a code block with its path as `filename`, so ⌘K code search finds it. |

## The anneal parts it is made of

Nothing is drawn from memory; every part is a board or anneal part, and only the frame is new.

| Part | Source | In the block |
|---|---|---|
| File list | `.tree .it`, `.dir` (workspace tree, `folio.css`; anneal course `Tree`) | Folders first, then files, each alphabetical. A badge on the right: `▶` entry, and how many steps touch the file. |
| Tabs, path bar | anneal `.ftabs` / `.ftab` / `.gbar` (`workspace.css`) | Open files as tabs with a top accent bar on the active one; a path crumb above the code with language and **Copy file**. |
| Code | the board's `.cb` lines (`.ln`, `.g`, `.hl`) and `k-*` token classes | Same markup and highlighter as a single block. |
| Walkthrough | the Post board's player (`.pl-say`, `.pl-ctl`, `.pl-ticks`) | Back, Next, Play, Restart, ticks, "Step n of N", and the line saying what the step shows. |
| Output | anneal `.console` idea; `cp-st` state line | A panel under the code that opens with `.35s var(--ease)`. |
| Status line | `.statusb` | Language, line count, encoding, entry file. |
| Phone Files sheet | `.sheet` / `.scrim` (Mobile board) | The file list on a phone. |
| Run button | `btn go xs` (Extras board), `data-tip` tooltip, press ripple, shine | Unchanged from today's Run. |

The new rules are the `cp-*` classes in `CodebaseBlock.dc.html`; they use only tokens and move to
`_reading-kit.scss` when built (naming contract: board prefix kept verbatim). No old class, token or component is
used or needed.

## Behaviour

**File list.** Derived from the paths; nothing is stored. Hidden when the project has one file (use a plain
fence then; a diagnostic says so). Click or Enter opens a file in a tab. Folders collapse (state is the reader's,
never in the document).

**Tabs.** Opened files, closable (`×`, Delete). The initial set is the first step's file (or the entry, or the
first file) plus the entry. No VS Code "preview tab": readers do not edit, so it would add a rule for no reason.
Closing the last tab shows an empty state, not an error.

**Lit lines, three kinds, never colour alone.**
- `highlight="…"` on a fence: always on, the existing `.hl` (tint plus a 3 px accent bar).
- A step's lines: the rest of the file dims to 50 %, the step's lines get the player's gradient and a bar in the block's colour.
- Deep link `#<title-slug>:<path>:<lines>` (for example `#msqueue:src/queue.rs:23-28`): opens the file and lights those lines like a step, so a post can link into its own code and a reader can copy a link from a line range.

**Walkthrough.** Each `:::step` names a file and line ranges and says what they do. Next opens the file in a
tab if it is closed, switches to it, and scrolls the lines into view only if they are not already visible, using
the browser's smooth scroll. If the reader has wandered to another file, the step line shows `↩ queue.rs · 4–7` to
come back; the walkthrough never yanks them. Play advances on a 2.4 s wall-clock timer, off by default, not offered
under reduced motion. A project without steps simply has no walkthrough strip.

**Run.** `run="true"` on one fence marks the entry, exactly as on a single block today. Details below.

**Output.** Opens under the code and grows the block (a user-initiated shift). Compiler paths like
`src/queue.rs:29:21` become links that open that file and light that line.

**Phone (under 640 px of the block's own width, by container query).** The file list becomes a **Files** sheet
opened from a button before the tabs (44 px rows); tabs scroll sideways without a scrollbar; code scrolls sideways
inside its panel with `overscroll-behavior: contain`; the narration card sits under the code with 40 px controls;
the keyboard hints and the speed label are hidden. Because it keys off the block's width, it also folds inside a
narrow column or a side panel.

## Storage and parsing

```
:::codebase "msqueue"
```toml filename="Cargo.toml"
…
```
```rust filename="src/main.rs" run="true"
…
```
```rust filename="src/queue.rs" highlight="4-7"
…
```
:::step src/queue.rs 4-7
A node is a value and an atomic next pointer. Nothing else is shared between threads.
:::
:::
```

- The title is the first quoted argument, like `:::callout info "Heads up"`. Steps are positional, in the one
  argument grammar every directive already uses (`directive/args.rs`: words and quoted strings): `:::step <file> <lines>`.
  The narration is the body, inline Markdown.
- Files are the fences inside the directive. `filename=` is the path and is required here. One fence with
  `run="true"` is the entry (at most one; none means view only). Language comes from the fence's info token as today.
- Stored as Markdown in `body_markdown`. Revisions, history, the GitHub mirror and the content backup carry it with no change.

### The parser change this needs

Today `preprocess_code_blocks` turns every fence into HTML **before** the directive parser runs
(`html.rs`, `render`), so a container directive would receive finished HTML instead of files. Patching that
(re-parsing the HTML, or pre-scanning for `:::codebase`) is the workaround to avoid. The root fix:

1. **Fenced code becomes a node** (`Node::Code { info, body, line, end_line }`) in `directive::parse`, next to `Text`
   and `Directive`. The directive parser already treats fences as opaque, so it already finds them; it only has to keep them.
2. **Rendering moves into `render_nodes`.** A standalone `Code` node renders exactly as now; `codebase` consumes its `Code` children as files.
3. **Delete** `preprocess_code_blocks` and the `source_line_of_output_line` map: diagnostics get real source lines
   because the parser has them. The "highlight first, then directives" comment goes with it.
4. **Fence length counts.** `is_code_fence` treats any line starting with three backticks as an opener *and* a closer, so
   a file that contains ```` ``` ```` (a Markdown or README file in a project) ends early. The closer must be at least as long as the opener
   (CommonMark), which also fixes the same bug for single fences.
5. `code_blocks` / `runnable_code_blocks` walk the same tree, so search and Run need no second scanner.

### Limits and diagnostics (shown in the editor's Checks and the draft preview)

At most 24 files and 64 KB of source per project; paths relative, unique, 120 characters, `[A-Za-z0-9._/-]`, no
`..`; at most one `run="true"`; every step's file exists and its lines are inside the file; a step with no fence
and a fence with no `filename=` are reported rather than dropped (the existing `diagnose_unexpected_children`
idea). A file with no step is a warning, not an error.

## Running a project

Today the runner takes one source string and one language (ADR-080). A project needs the whole tree:

- **Runner protocol.** `RunRequest { language, files: [{ path, content }], entry }`. The runner writes the files under the
  container's tmpfs from a single stdin payload (never as arguments, as now) and runs the entry in place; `/tmp` stays
  the only writable path. Same container flags, same limits, same budget. Rust: `rustc --edition 2024 <entry>`, which
  resolves `mod queue;` beside the entry, so multi-file programs work with std alone. Python and Node run the entry with the
  tree as the working directory, so imports work. Go gets a generated `go.mod` when none is present. Shell runs the entry.
- **Unchanged guarantees.** The client still sends only `{slug, block}`; the API reads the *published* Markdown and builds the
  request, so nothing a reader types is ever run. Runnable units number in document order, a standalone fence or a whole project
  each counting once, so the Run button's `data-run` keeps working.
- **What it does not do.** No crates (the sandbox has no network), so `Cargo.toml` is shown but never read; the board says so
  in the inspector. Reader edits before re-running stay out, for the reason already in RUNNABLE-CODE.md.

## Accessibility

- Four tab stops, not one per line or file: the file list (roving tabindex, `role="tree"`), the tab strip (`role="tablist"`,
  arrows switch, Delete closes), the code panel (`role="tabpanel"`, `tabindex="0"`, labelled "queue.rs, Rust, 62 lines", never traps Tab), the walkthrough controls.
- The walkthrough announces "Step 3 of 5, …, queue.rs 23–28" through a polite live region and never moves focus. Output is `role="log"`.
- Lit lines carry a visually-hidden "Highlighted: lines 23 to 28" before the code; brightness and the bar mean the same thing, so colour is never the only cue.
- Dimmed lines stay at 50 % opacity of `--fg`, readable and selectable. A "don't dim" switch in the reader's comfort settings is part of the proposal (it does not exist today).
- Touch targets are 40 to 44 px on the phone. Contrast comes from the same tokens as every other board.

## Motion

All time-based, so 60, 120 and 144 Hz agree: focus fade `.3s`, hover `.15s`, output panel `.35s var(--ease)`, sheet `.3s`, grid-column
change when the list hides `.35s var(--ease)`, scroll-to-lines the browser's own smooth scroll, Play a 2.4 s timer. Reduced motion (OS
setting or the site's own switch, `html[data-motion="reduce"]`) sets every duration to instant, scrolls instantly and removes Play.

## Progressive enhancement

The server renders the default view (first file open, step 1 lit), so nothing shifts when scripts arrive; `DocInteractive`
wires the controls by class, the way it does for tabs and the diagram player, through a small pure state machine
(open, close, activate, step, play) with Vitest tests. Every file is in the HTML (`hidden="until-found"` for files off screen, so
the browser's find-in-page opens the right tab where supported; the post's own find and ⌘K code search reach all files
regardless). Print and no-script show the files one after another as ordinary code blocks with their names. EPUB and feeds already
receive tabs and players with every panel in the DOM, so they behave the same; verify when building.

## Editor

- **Schema.** `codebase` (attrs: title) containing `codeFile+` (attrs: path, language, highlight, wrap, lineNumbers, entry; text content) and
  `codeStep*` (attrs: file, lines; inline content). Added to `DOCUMENT-GRAMMAR.md` as
  `Codebase ::= Title? CodeFile+ CodeStep*`, `CodeFile ::= BlockId Path Language? HighlightLines? Entry? RawText`,
  `CodeStep ::= BlockId FileRef LineRanges? Spans`, and to the Rust codec (`editor/read.rs`, `write.rs`, `wire.rs`) with round-trip and
  proptest cases like the other blocks; the codec benchmark must still show WASM no slower than JS.
- **Authoring.** The tree is editable: `+ File` takes a typed path (slashes make folders), rows rename and reorder inline, a row's menu sets the
  entry. Select lines and the bubble offers **Step from lines**. A folder or `.zip` can be dropped to import (text files only, over the limits
  reported, binaries skipped). Steps are written in the inspector with the file, the lines and the sentence the reader sees.
- **File explorer.** Selecting a project adds a **Project** entry to the editor's activity bar (beside Files, Outline, Find, History) and its left
  panel becomes a full explorer: toolbar (new file, new folder, import, collapse all, more), a typeahead filter, the tree, drag to move (the target
  outlines in the accent), inline new and rename with live validation, a context menu (new, rename F2, duplicate, move to…, set as entry, add a
  step from this file, copy path, delete), multi-select with ⇧ and ⌘ click, and a size meter. Every drag has a keyboard twin (**Move to…**). Rename and move rewrite the
  paths in the steps; deleting a file that steps use asks first and says how many, and every delete can be undone for 30 seconds. The tree inside the
  block is the same component with the same menu. On a phone the explorer is the Files sheet. Board: "Authoring · the file explorer".
- **Reading a VS Code project.** The import button (or dropping a folder or `.zip` on the explorer) opens a two-step dialog: choose, then review. A
  folder, a `.zip` or a `.code-workspace` file (which folder?) is read **in the browser**; nothing is uploaded until the post is saved.
  Left out, always listed with counts so nothing vanishes silently: `.git`, build and dependency folders (`node_modules`, `target`, `dist`, `.venv`), anything the
  project's `.gitignore` names, lockfiles, images and binaries, files over 32 KB. `.vscode/` and `.env*` are never imported (machine paths and secrets); the
  dialog says so. Manifests and `.vscode/launch.json` are only *read* to suggest the language and the entry (`Cargo.toml`, `package.json` `main`, `pyproject.toml`, `go.mod`).
  Over the 24-file or 64 KB limit the meter turns red and the user picks what to keep; nothing is trimmed for them, and clashing names are asked about. Optional:
  a public GitHub repository address, read by the server through GitHub's API with the same filters (public repositories only, no token).
- **Checks.** The same diagnostics as the preview, listed under the inspector's Checks (green ticks, amber warnings), reusing the existing Checks list.
- The reader and editor views are one component with an `editable` mode, so they cannot drift.

## Actions are a command set, separate from the UI

Everything the explorer and the block can do is a typed command on one pure project model, not logic in event handlers. The UI, the keyboard, the context menu
and any other caller (the planned agent's tools, tests) send the same commands:

| Group | Commands |
|---|---|
| Files | `createFile(path, text?)`, `renameEntry(path, to)`, `moveEntries(paths, toFolder)`, `duplicateFile(path)`, `deleteEntries(paths)`, `setFileText(path, text)`, `setFileLanguage(path, language)`, `setFileMarkers(path, {highlight, ins, del})` |
| Project | `setTitle`, `setEntry(path \| none)`, `importFiles(files, {conflicts})` (the import dialog's review step builds this) |
| Steps | `addStep({file, lines, text})`, `editStep(id, patch)`, `moveStep(id, index)`, `removeStep(id)`; rename, move and delete rewrite or remove the steps that name the file, inside the same command |
| View (reader and editor, not saved) | `openFile`, `closeTab`, `toggleFolder`, `goToStep(n)`, `play`, `pause`, `run` |

Built (CP3a): `lib/codeProject/model.ts`, `commands.ts` (`apply`, `applyAll` for a batch that applies whole or not at all, `stepsThatNameAny` for the delete confirmation), `edit.ts` (steps and markers follow inserted and deleted lines) and `problems.ts` (`checkProject`: each Checks row carries its Fix as a command). Two decisions while building it: there is no `createFolder`, because a folder exists only while a file is inside it (the Markdown has nothing to store an empty one), so the explorer keeps a new empty folder as view state until its first file is created; and a step whose lines were all deleted shows the whole file and the command's `notes` say so, instead of being dropped or left pointing at other code. The errors are `InvalidPath`, `PathTaken`, `UnknownFile`, `UnknownStep`, `OverLimit`, `StepLinesOutOfRange`, `MarkerLinesOutOfRange` and `InvalidValue`.

Rules that make this safe to hand to something other than a click:

- A command validates against the same limits and path rules as the diagnostics, returns the new model plus a list of what changed, or a typed error (`PathTaken`, `OverLimit`, `UnknownFile`, `StepLinesOutOfRange`); it never half-applies.
- Every file and step command is one undo entry, so an agent's batch is undone like a person's edit (the 30-second delete undo is this history, not a second mechanism).
- The model is plain data (files, steps, entry, title) that maps one to one to the `:::codebase` Markdown and the editor node; the codec is the only thing that knows about syntax.
- Pure TypeScript with Vitest tests, no DOM, in `lib/codeProject/`; the React explorer and the reader only call it. Whether a caller may use it (the signed-in editor, the reader's view commands only) is decided at the edge, as with API handlers.

## Power features (owner, 2026-12-18: "inspire from VS Code, add what helps our use cases")

Boards: `Codebase.dc.html` sections "Power features · the reader" and "Power features · the editor". Same rule as the rest: each is a
command on the pure project model, so the UI, the keyboard and the agent share it; reader features are view state only (never saved in the
post, options remembered in the browser).

**Reader (step CP2b, done).**
- **Quick open** (⌘P / Ctrl P): typeahead over paths, fuzzy and ranked, steps' files and recent files first; `name:23` and `name:23-28` open at a line or light a range.
- **Find in project** (⌘⇧F): case, whole word, regular expression; results grouped by file with the match marked; Enter or click opens the file and lights the line; capped at 200.
- **Select lines**: click a line number, Shift-click or drag the gutter; a chip offers **Copy link** (the deep link `#<title>:<path>:<lines>`) and **Copy lines**.
- **Fold** by indentation (gutter chevrons, ⌘⌥[ and ⌘⌥]), a fold shows its line count and unfolds for a step or a hit inside it.
- **View options**: wrap, line numbers, **dim unlit lines** (the "don't dim" switch), text size, **Changes: Diff or Result**.
- **Present**: the block fills the window with larger code and the narration below; arrows step, Esc leaves.
- **File references in a step** (`` `queue.rs:23-28` `` in backticks) are links that open the file and light the lines.
- **Side by side** (a second pane, only when the block is over 900 px wide).

**Editor (steps CP3 and CP4).**
- Built (CP3c): the block's in-place form (`components/editor/codebase/`: `CodebaseBlock`, `CodebaseForm`, `FileTree`, `CodeArea`, `CodebaseInspector`) on a block that stays a directive atom. Unselected it is the reader's block; selected it is the form. Explorer: `+ File` takes a path (slashes make the folders, a trailing `/` holds an empty folder), F2 or double click renames (a typed path moves it), Delete asks only when steps point at the file or the folder holds several files, then offers Undo, the ▶ button sets the entry. Code area: line gutter, Tab and Shift+Tab indent by 4, Enter keeps the indent, Esc then Tab leaves the field, ⌘Z and ⌘⇧Z are the editor's undo (one document, one history). Block tab: title, the picked step (file, lines as `4-7,12`, text, up, down, remove), file sizes against the 64 KB limit, Checks with their Fix buttons. A block the codec reports problems for opens in the source editor with the reasons. Also built (CP3d part 1): **templates** (slash menu and Insert menu "Code project" open a picker of six standard-library starting points; a blank one asks for its file name) and **colours while editing** (lowlight lines drawn behind the text area, with the markers and the picked step's lines lit). Later steps built these: the drop zone and import (CP4), move by drag, find and replace, the palette, "Step from lines" and the steps list (CP3d), and **Run for projects** (CP5): the "Readers can run it" switch in the block header and Block tab sets or clears the entry; the reader draws one Run button in the project header and the output panel under the body (`.cp > .out`); the runner takes the files as a tar on stdin (RUNNABLE-CODE.md "Code projects").
- Built (CP3d part 2): steps list (drag, Alt+arrows, Step from lines ⌘⇧S), find and replace ⌘⇧H, command palette ⌘⇧P, explorer move by drag, Checks open the file. The palette's prompts (New file, Rename, Move to) take the name in the same box. The selection bubble over the code (Step from lines, Highlight) is built.
- Built (CP4): the import dialog (`ImportDialog`), reached from the explorer's `Import…`, the palette, the Block tab or a drop on the explorer. Pure parts in `lib/codeProject/` (`importScan`, `gitignore`, `detect`, `workspace`, `jsonc`, `unzip`, `importAnalyse`, `importPlan`). Only the root `.gitignore` is read (nested ones are not). **GitHub-address import** (built): the dialog's "Or from a public GitHub repository" field posts the address to `POST /api/admin/import/github-zip` (owner only). The server parses it once (`domain::repo_address`: `github.com/owner/repo`, optionally `/tree/<ref>/<folder>`; every part checked against GitHub's name rules, a branch name holding a slash is not understood), downloads the repository zip from api.github.com (redirects only to codeload.github.com, no token, 25 MB cap, 60 s) and returns it with `x-import-name` / `x-import-folder`; the browser then reads it like any zip: top folder dropped, only the named folder kept, same filters and review. Public repositories only; nothing is stored on the server.
- **Steps follow edits**: inserting or deleting lines in a file shifts the ranges of the steps below it in the same undo entry; steps whose lines vanished are flagged in Checks with a "point at nearest lines" fix. Steps reorder by drag.
- **Find and replace in the project** (⌘⇧H) with a checkbox per hit and the change drawn in place; one undo entry.
- **Templates** for a new project (Rust binary, Rust library and test, Python, Go, Node, blank), all runnable in the sandbox.
- **Command palette** (⌘⇧P) over the typed command set, listing only what the current state allows; **Problems** (Checks) with Fix buttons.

Left out on purpose: multi-cursor and editing in the reader (readers do not edit), a minimap, symbol outline and go-to-definition (need a language
server or tree-sitter for every language; the search and quick open cover the need), debugging, git integration (Revisions already cover the post).

## Build order

0. Fence change markers (`ins=`, `del=`, numbered callouts, wrap) in the single-block renderer, from IMPROVEMENT-PLAN §10d, because projects reuse them.
1. Parser: `Node::Code`, fence length, move rendering into `render_nodes`, delete the pre-pass (unit and proptest; no visible change; ships alone).
2. `:::codebase` / `:::step` rendering, limits, diagnostics, code search over files, `RENDERER_VERSION` bump so stored posts re-render.
3. Reader: `lib/codeProject/` state machine plus wiring, `cp-*` styles in `_reading-kit.scss`, parity screen for the board. **Done (CP2).**
3b. Reader power features (above). **Done (CP2b).**
4. Editor: schema, codec, node view, inspector, file explorer, then import.
5. Runner: multi-file protocol, API unit numbering, Docker tests (`#[ignore]` locally, run in CI as today).
6. Docs: DOCUMENT-GRAMMAR, ARCHITECTURE ADR, RUNNABLE-CODE, COVERAGE rows, CHANGELOG.

Steps 0 to 3 are a complete reading feature (view, walkthrough, copy, download) and can ship before the editor and runner work. The import's GitHub reader comes last.

## Scope (owner, 2026-12-14: "we can add all")

Everything proposed above and below is in scope; none of the optional parts is cut. What each optional part became:

- **Run for projects**: in scope (multi-file runner protocol above).
- **Download and Copy all**: two icon buttons in the block header (tooltips, polite live-region confirmation). Copy all puts every file on the clipboard as plain
  text under its path. Download builds a zip in the browser from the page's own text (project name as the root folder), so it works offline and costs the server nothing. Board: "Change markers · copy all · zip".
- **Change markers**: not a step type. They are the fence's own `ins="11"` and `del="9-10"`, the markup the planned *code diff and annotation markers* feature
  (IMPROVEMENT-PLAN §10d) adds for single blocks, so a project file gets them with no extra syntax and the two features share one parser and one style
  (`.add` / `.del` from the board's code block, plus a `+` or `−` in the gutter and "added" / "removed" for screen readers). Build them once, in the fence renderer, before the project block.
- **Optional walkthrough** (no steps, no strip), autoplay off: in scope as designed.
- **Import**: folder, `.zip` and `.code-workspace`, plus the optional public GitHub address: all in scope. The GitHub reader fetches through the server's GitHub API client,
  public repositories only, with the same filters, a size cap and the existing rate limiting.
- **Explorer**: in scope as designed (Project panel, context menu, Move to…, undo).

## Still to confirm

1. The 24 file and 64 KB limits (raise them if your real examples are bigger; the only cost is page weight and run time).
2. The syntax (`:::codebase "title"`, positional `:::step <file> <lines>`) was approved by "looks good" on the board; say so if you want it changed before the parser is written.
