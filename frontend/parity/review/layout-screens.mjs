/**
 * What the layout check looks at: every page a person can reach, and the panels that only exist once opened (most
 * layout bugs live in those). Posts and pages are the seeded ones, so a run is the same everywhere.
 *
 * Add a row when you add a page, a panel, a popover or a dialog. `open` brings the panel up; if its control is gone
 * the run fails instead of passing on a closed page. `widths` narrows a state that one width does not have.
 */
const DESKTOP = 1440;
/** The narrow laptop window, where most cut-off and wrapping bugs show first. */
const LAPTOP = 1024;
const PHONE = 390;
export const WIDTHS = [DESKTOP, LAPTOP, PHONE];
const WIDE = [DESKTOP, LAPTOP];

const MVCC = "/writing/postgres-mvcc-dead-tuples-and-vacuum";
const EDITOR = "/admin/edit/lru-cache-arena-not-rc-refcell";

const page = (name, route, extra = {}) => ({ name, route, ...extra });
const admin = (name, route, extra = {}) => ({ name, route, auth: true, ...extra });

const settings = (tab) => admin(`settings-${tab}`, `/admin/settings/${tab}`, { widths: [DESKTOP, PHONE] });

/**
 * The assistant docked beside a page, which leaves the page much less room than the window (ADR room beside a docked
 * panel): a laptop with the column at its default width, and the tightest fit, a smaller laptop with it dragged wide.
 */
const DOCKED = [
  { window: 1512, column: 340 },
  { window: 1280, column: 560 },
];
const beside = (name, route) =>
  DOCKED.map(({ window, column }) =>
    admin(`docked-${column}-${name}`, route, {
      widths: [window],
      storage: { "genuine:assistant.dock": "open", "genuine:assistant.dock.mode": "docked", "genuine:assistant.dock.width": String(column) },
      // The dock only shows with the assistant switched on, which a seeded site has not done.
      mock: { "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] } },
      open: (p) => p.locator(".ag-dk").waitFor(),
    }),
  );

export const SCREENS = [
  page("home", "/"),
  page("writing", "/writing"),
  page("post-diagrams", MVCC),
  page("post-code-project", "/writing/a-ring-buffer-file-by-file"),
  page("post-series-part", "/writing/lru-cache-arena-not-rc-refcell"),
  page("post-terminal", "/writing/real-terminal-output-not-paraphrased"),
  page("series", "/series"),
  page("series-one", "/series/caching-algorithms-in-rust"),
  page("topics", "/topics"),
  page("topic", "/topics/rust"),
  page("wiki", "/wiki"),
  page("graph", "/graph"),
  page("discover", "/discover"),
  page("status", "/status"),
  page("notes", "/til"),
  page("changelog", "/changelog"),
  page("glossary", "/glossary"),
  page("guestbook", "/guestbook"),
  page("feeds", "/feeds"),
  page("newsletter", "/newsletter"),
  page("offline", "/offline"),
  page("gone", "/gone"),
  page("slow-down", "/slow-down"),
  page("login", "/admin/login"),

  ...[
    ["library", "/admin"],
    ["posts", "/admin/posts"],
    ["new-post", "/admin/new"],
    ["series-admin", "/admin/series"],
    ["wiki-admin", "/admin/wiki"],
    ["notes-admin", "/admin/til"],
    ["pages-admin", "/admin/pages"],
    ["calendar", "/admin/calendar"],
    ["analytics", "/admin/analytics"],
    ["analytics-server", "/admin/analytics/server"],
    ["guestbook-admin", "/admin/guestbook"],
    ["glossary-admin", "/admin/glossary"],
    ["images", "/admin/images"],
    ["trash", "/admin/trash"],
    ["assistant", "/admin/assistant"],
    ["assistant-inbox", "/admin/assistant/inbox"],
    ["assistant-memory", "/admin/assistant/memory"],
    ["extend", "/admin/extend"],
    ["health", "/admin/health"],
    ["screens", "/admin/screens"],
    ["tools", "/admin/tools"],
  ].map(([name, route]) => admin(name, route)),
  admin("editor", EDITOR),
  admin("settings", "/admin/settings", { widths: [DESKTOP, PHONE] }),
  ...["account", "agents", "ai", "appearance", "backup", "comments", "deploy", "device", "featured", "features", "feeds", "history", "home", "insights", "media", "navigation", "newsletter", "notice", "notifications", "packs", "publish", "reading", "redirects", "sample-content", "search", "security", "site", "tags", "time", "topics", "workflows", "writing"].map(settings),

  ...beside("home", "/"),
  ...beside("writing", "/writing"),
  ...beside("post", MVCC),
  ...beside("graph", "/graph"),
  ...beside("library", "/admin"),
  ...beside("analytics", "/admin/analytics"),
  ...beside("calendar", "/admin/calendar"),
  ...beside("editor", EDITOR),

  page("reading-settings", MVCC, {
    widths: WIDE,
    open: async (p) => {
      await p.locator(".rdl-fab").click();
      await p.locator(".rdl-bar [aria-label='Reading settings']").click();
      await p.locator(".rdl-panel").waitFor();
    },
  }),
  page("appearance", "/", {
    widths: WIDE,
    open: async (p) => {
      await p.keyboard.press("Control+Shift+L");
      await p.getByRole("dialog", { name: "Appearance" }).waitFor();
    },
  }),
  page("appearance-sheet", "/", {
    widths: [PHONE],
    open: async (p) => {
      await p.getByRole("button", { name: "Appearance" }).click();
      await p.getByRole("dialog", { name: "Appearance" }).waitFor();
    },
  }),
  page("series-follow", "/series/caching-algorithms-in-rust", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".sr-acts .sr-follow button").click();
      await p.getByRole("dialog", { name: "Follow series" }).waitFor();
    },
  }),
  admin("series-row-menu", "/admin/series", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".lb-ph-row .lb-ph-more").first().click();
      await p.getByRole("dialog").waitFor();
    },
  }),
  page("search", "/", {
    open: async (p) => {
      await p.keyboard.press("Control+k");
      await p.getByRole("dialog", { name: "Search" }).waitFor();
      await p.keyboard.type("rust");
    },
  }),
  page("shortcuts", "/", {
    widths: WIDE,
    open: async (p) => {
      await p.keyboard.press("?");
      await p.getByRole("dialog").first().waitFor();
    },
  }),
  page("graph-modes", "/graph", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".gr-modes-open").click();
      await p.locator(".gr-lay.open").waitFor();
    },
  }),
  admin("editor-references", EDITOR, {
    widths: [DESKTOP],
    open: async (p) => {
      await p.getByRole("tab", { name: /^Document/ }).click();
      await p.locator(".ed-fold-h", { hasText: "References" }).click();
    },
  }),
  admin("editor-ai", EDITOR, {
    widths: [DESKTOP],
    open: async (p) => {
      await p.getByRole("tab", { name: /^AI/ }).click();
    },
  }),
  // The bar over a selected block, with the box its ✦ Ask opens; a seeded site has no model, so its answer is mocked.
  admin("editor-block-bar", `/admin/edit/${MVCC.split("/").pop()}`, {
    mock: { "/api/admin/ai/availability": { model: "test", monthly_cap_cents: 1000, spent_cents: 0, selection_only: false, features: [{ feature: "rewrite", state: "ready" }] } },
    open: async (p) => {
      await p.locator(".nv-dir").first().click();
      await p.locator(".ed-bar button.ask").click();
      await p.locator(".ed-askpop, .ed-ssh").waitFor();
    },
  }),
];
