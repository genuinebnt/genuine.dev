/**
 * Every board in docs/redesign and how it is checked against the app.
 *
 * `route` is the app page drawn from the board. A function resolves routes that need a real slug.
 * `press` opens a board that is an overlay (⌘K, ?, Z); `type` is then typed into it. `steps` open a board's several overlays one after another
 * (EditorParts), merging what each step shows. `auth` signs in first. `status` explains
 * boards with no route of their own, so no board in docs/redesign is left unlisted.
 */
const PARSER_PARTS = [
  "crafting-a-parser-lexer",
  "crafting-a-parser-recursive-descent",
  "crafting-a-parser-ast",
  "crafting-a-parser-pratt",
  "crafting-a-parser-error-recovery",
  "crafting-a-parser-ambiguity",
  "crafting-a-parser-resilient-incremental",
  "crafting-a-parser-testing-fuzzing",
];

export const SCREENS = [
  // `storage` gives the reader two series under way, so "Pick up where you left off" is drawn and compared.
  {
    board: "Main",
    prefixes: ["hm"],
    route: "/",
    storage: () => ({
      "folio-progress": JSON.stringify(
        Object.fromEntries(
          [...PARSER_PARTS.slice(0, 2), "writing-a-lock-free-queue-from-scratch", "reclaiming-memory-hazard-pointers-vs-epochs"].map((part) => [part, { percent: 100, updatedAt: Date.now() }]),
        ),
      ),
    }),
  },
  { board: "Writing", prefixes: ["wri"], route: "/writing" },
  { board: "Post", prefixes: ["rdl"], route: ({ slug }) => `/writing/${slug}` },
  { board: "Series", prefixes: ["sp"], route: "/series" },
  { board: "Topic", route: "/topics/rust" },
  { board: "Wiki", route: ({ wikiPage }) => wikiPage },
  { board: "WikiIndex", route: "/wiki" },
  { board: "Graph", prefixes: ["lg"], route: "/graph" },
  { board: "Discover", prefixes: ["dsc"], route: "/discover" },
  { board: "Search", route: "/", press: "Control+k" },
  { board: "SearchTools", route: "/", press: "Control+k", type: "12.5% of 480 + 3 * 7" },
  { board: "Shortcuts", route: "/", press: "?" },
  { board: "Zen", route: ({ slug }) => `/writing/${slug}`, press: "z" },
  { board: "Status", prefixes: ["su"], route: "/status" },
  { board: "Login", route: "/admin/login" },
  { board: "Library", prefixes: ["lb"], route: "/admin", auth: true },
  { board: "Calendar", prefixes: ["cal"], route: "/admin/calendar", auth: true },
  { board: "Analytics", route: "/admin/analytics", auth: true },
  { board: "Settings", route: "/admin/settings/ai", auth: true },
  { board: "SettingsMore", route: "/admin/settings/site", auth: true },
  { board: "Deploy", prefixes: ["dp"], route: "/admin/settings/deploy", auth: true },
  { board: "Security", route: "/admin/settings/security", auth: true },
  // The board lays four admin tools on one sheet; the app has them on three pages, so each page is a step.
  {
    board: "ContentTools",
    route: "/admin/settings/tags",
    auth: true,
    steps: [
      { name: "redirects", goto: "/admin/settings/redirects" },
      { name: "calendar", goto: "/admin/calendar" },
      { name: "series-template", goto: "/admin/series", click: { role: "button", name: /From template/ } },
    ],
  },
  { board: "Email", route: "/admin/settings/newsletter", auth: true },
  { board: "AuthorTools", prefixes: ["at"], route: "/admin/tools", auth: true },
  { board: "Editor", route: ({ slug }) => `/admin/edit/${slug}`, auth: true },
  {
    board: "EditorParts",
    route: ({ slug }) => `/admin/edit/${slug}`,
    auth: true,
    // The board lays every dialog out on one sheet; the app opens them one at a time, so each step opens one,
    // its classes are recorded, and Escape closes it. A step that cannot open its dialog is itself a deviation.
    steps: [
      { name: "insert", click: { role: "button", name: /^Insert/ } },
      { name: "link", press: "Control+k", focusCanvas: true },
      { name: "media", click: { role: "button", name: /^Media/ } },
      { name: "publish", click: { role: "button", name: /^Publish/ } },
      { name: "shortcuts", click: { role: "button", name: /shortcuts/ } },
      { name: "new-document", click: { role: "button", name: /New document|^\+$/ } },
    ],
  },
  // The boards draw the open panel; the app opens it from the header, so the step is itself part of the check.
  { board: "Notifications", route: "/admin", auth: true, steps: [{ name: "open", click: { role: "button", name: /notifications?$/i } }] },
  // The board draws the popover beside the sample post; the app has them on two pages (the popover is the reader's,
  // the sample post is the owner's Settings → Appearance), so one step opens each.
  {
    board: "Themes",
    route: "/",
    auth: true,
    steps: [
      { name: "popover", click: { role: "button", name: /Appearance/ } },
      { name: "preview", goto: "/admin/settings/appearance" },
    ],
  },
  // The boards below are sheets of newer features laid out on one stage. `scaffold` lists the classes that only frame
  // the sheet (the stage, the labelled frames, the section tags); the features themselves are compared on the
  // route that carries them, one step per piece of the sheet.
  { board: "Featured", route: "/admin/settings/featured", auth: true, scaffold: ["fp2", "over"] },
  {
    board: "Navigation",
    route: ({ slug }) => `/writing/${slug}`,
    scaffold: ["nv-stage", "nv-fr", "nv-bar", "nv-pal", "lb2"],
    steps: [
      { name: "palette", press: "Control+k" },
      { name: "tooltip", hover: "[data-tip]" },
      { name: "shortcuts", press: "?" },
    ],
  },
  {
    board: "Community",
    route: "/guestbook",
    auth: true,
    scaffold: ["cm-g", "cm-b", "cm-tag"],
    steps: [
      { name: "reactions", goto: ({ slug }) => `/writing/${slug}` },
      { name: "moderation", goto: "/admin/guestbook" },
    ],
  },
  { board: "LibraryToday", route: "/admin", auth: true },
  // The board draws three surfaces: the Errors list (Settings → Site, filled by a crash the run reports first),
  // and the content-health rows with their lists (Author tools). The editor's link checks are compared on Editor.
  { board: "OpsExtras", route: "/admin/settings/site", auth: true, seedsError: true, steps: [{ name: "health", goto: "/admin/tools" }] },
  // Sheets of reader features. Each feature lives on the page or state that carries it, so the steps visit them
  // in turn (a hover card needs a hover, the changelog is its own page); `storage` seeds what a reader would have
  // made already (highlights).
  {
    board: "Extras",
    route: ({ featured }) => `/writing/${featured}`,
    steps: [
      { name: "hover-card", hover: ".px a[href^='/writing/']", waitFor: ".hc", wait: 400 },
      { name: "til", goto: "/til" },
      { name: "newsletter-archive", goto: "/newsletter" },
      { name: "run-output", goto: "/til/run-rust-snippets-in-place", click: { role: "button", name: /Run/ }, wait: 2000 },
    ],
  },
  {
    board: "ReaderPlus",
    // The board's own layout scaffolding (the sheet, its labels, the ambient-reading demo rows), not product parts.
    scaffold: ["rp", "lbl", "amb", "chrome", "down", "row"],
    route: ({ featured }) => `/writing/${featured}`,
    storage: ({ featured: slug, featuredTitle: title }) => ({
      highlights: JSON.stringify([
        { id: "p1", slug, title, href: `/writing/${slug}`, block: 0, quote: "A highlight the reader made.", offset: 0, colour: "y", note: "Why it matters.", at: new Date().toISOString() },
        { id: "p3", slug: "forty-five-edited-paragraphs", title: "Forty-five edited paragraphs", href: "/til/forty-five-edited-paragraphs", block: 6, quote: "Para 7", offset: 0, colour: "g", note: "", at: new Date().toISOString() },
        { id: "p2", slug: "elsewhere", title: "Another post", href: "/writing/elsewhere", block: 5, quote: "Marked in a different post.", offset: 0, colour: "v", note: "", at: "2026-10-27T10:00:00Z" },
      ]),
      // A finished series (every part read) shows its completion card; three reads teach the personal reading time.
      // The featured post was read to the end five days ago, before its change notes, so they are unseen.
      "folio-progress": JSON.stringify({
        ...Object.fromEntries(PARSER_PARTS.map((part) => [part, { percent: 100, updatedAt: Date.now() }])),
        [slug]: { percent: 100, updatedAt: Date.now() - 5 * 86_400_000 },
      }),
      "folio-pace": JSON.stringify(["a", "b", "c"].map((slug) => ({ slug, ratio: 0.6, at: Date.now() }))),
    }),
    steps: [
      { name: "highlights-panel", click: { role: "button", name: /My highlights/ } },
      { name: "selection-toolbar", select: ".px-body > p" },
      { name: "note-popover", select: ".px-body > p", then: { role: "button", name: /^Note$/ } },
      { name: "show-changes", click: { role: "button", name: /Show changes/ }, wait: 1200 },
      { name: "listen", click: { role: "button", name: /^Listen$/ } },
      { name: "reading-settings", top: true, click: { role: "button", name: /Reading settings/ } },
      // After the settings: playback leaves the reader mid-sentence, which sits over the header controls.
      { name: "listening", top: true, click: { role: "button", name: /^Listen$/ }, then: { role: "button", name: /^Play$/ }, wait: 1500 },
      { name: "define", top: true, select: { selector: ".px-body > p", text: "compare-and-swap" }, then: { role: "button", name: /^Define$/ } },
      { name: "long-change-view", goto: "/writing/forty-five-edited-paragraphs", click: { role: "button", name: /Show changes/ }, wait: 1200 },
      { name: "image-viewer", goto: "/til/reading-a-queue-diagram", clickSelector: ".px img", wait: 900 },
      { name: "series-done", goto: "/series/crafting-a-parser-in-rust" },
      { name: "series-bar-phone", viewport: { width: 390, height: 844 }, goto: "/writing/crafting-a-parser-ast" },
      { name: "restore-desktop", viewport: { width: 1440, height: 900 }, goto: "/series" },
      { name: "changelog", goto: "/changelog" },
      { name: "feeds", goto: "/feeds" },
      { name: "glossary", goto: "/glossary" },
      { name: "til", goto: "/til" },
      { name: "writing-index", goto: "/writing" },
    ],
  },
  { board: "Errors", route: "/this-page-does-not-exist", expectStatus: 404 },
  { board: "States", route: "/offline" },
  { board: "Mobile", route: "/", viewport: { width: 390, height: 844 }, phoneFrame: true },
  { board: "Mobile2", route: "/graph", viewport: { width: 390, height: 844 }, phoneFrame: true },
];

/** Boards that are not a page of their own. Listed so the audit covers every file. */
export const NOT_A_PAGE = {
  Index: "board directory, not part of the product",
  Projects: "removed from the product by the owner (ADR-052)",
  Header: "drawn on every screen above, so compared there",
  Footer: "drawn on every screen above, so compared there",
  Kit: "component sheet; its components are compared through the screens that use them",
  Skeletons: "loading placeholders; they flash for milliseconds, so they are checked by eye, not scripted",
  CoverArt: "the cover animation catalogue inside the editor's Document tab; not yet scripted",
  Empty: "empty states appear only on an empty site; covered by component tests",
};

export const THEMES = ["dark", "light"];
export const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
