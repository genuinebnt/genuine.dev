/**
 * Every board in docs/redesign and how it is checked against the app.
 *
 * `route` is the app page drawn from the board. A function resolves routes that need a real slug.
 * `press` opens a board that is an overlay (⌘K, ?, Z). `auth` signs in first. `status` explains
 * boards with no route of their own, so no board in docs/redesign is left unlisted.
 */
export const SCREENS = [
  { board: "Main", route: "/" },
  { board: "Writing", route: "/writing" },
  { board: "Post", route: ({ slug }) => `/writing/${slug}` },
  { board: "Series", route: "/series" },
  { board: "Topic", route: "/topics/rust" },
  { board: "Wiki", route: ({ wikiPage }) => wikiPage },
  { board: "WikiIndex", route: "/wiki" },
  { board: "Graph", route: "/graph" },
  { board: "Discover", route: "/discover" },
  { board: "Search", route: "/", press: "Control+k" },
  { board: "Shortcuts", route: "/", press: "?" },
  { board: "Zen", route: ({ slug }) => `/writing/${slug}`, press: "z" },
  { board: "Login", route: "/admin/login" },
  { board: "Library", route: "/admin", auth: true },
  { board: "Calendar", route: "/admin/calendar", auth: true },
  { board: "Analytics", route: "/admin/analytics", auth: true },
  { board: "Settings", route: "/admin/settings/ai", auth: true },
  { board: "SettingsMore", route: "/admin/settings/site", auth: true },
  { board: "Email", route: "/admin/settings/newsletter", auth: true },
  { board: "AuthorTools", route: "/admin/tools", auth: true },
  { board: "Editor", route: ({ slug }) => `/admin/edit/${slug}`, auth: true },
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
  Empty: "empty states appear only on an empty site; covered by component tests",
  EditorParts: "dialogs inside the editor; opened by interaction, not yet scripted",
  Notifications: "panel opened from the header bell; not yet scripted",
  Themes: "popover opened from the header; not yet scripted",
  Extras: "hover cards and runnable code inside posts; not yet scripted",
  ReaderPlus: "highlights and reader panels inside posts; not yet scripted",
};

export const THEMES = ["dark", "light"];
export const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
