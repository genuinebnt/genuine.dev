/**
 * Every board in docs/redesign and how it is checked against the app.
 *
 * `route` is the app page drawn from the board. A function resolves routes that need a real slug.
 * `press` opens a board that is an overlay (⌘K, ?, Z); `type` is then typed into it. `steps` open a board's several overlays one after another
 * (EditorParts), merging what each step shows. `auth` signs in first. `status` explains
 * boards with no route of their own, so no board in docs/redesign is left unlisted.
 */
export const SCREENS = [
  { board: "Main", prefixes: ["hm"], route: "/" },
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
  { board: "Extras", route: ({ slug }) => `/writing/${slug}` },
  {
    board: "ReaderPlus",
    route: ({ slug }) => `/writing/${slug}`,
    // The board is one sheet for features that live on different pages of the app.
    steps: [{ name: "changelog", goto: "/changelog" }, { name: "feeds", goto: "/feeds" }, { name: "glossary", goto: "/glossary" }, { name: "til", goto: "/til" }],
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
