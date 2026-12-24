/**
 * Every page under /admin, and what the owner does there. It is the only list the assistant is given (`ui/domain.json` is made
 * from it), so it cannot send the owner to an address nothing answers. A test holds it to the folders in `app/admin`.
 */
export const ADMIN_PAGES: readonly { path: string; shows: string }[] = [
  { path: "/admin", shows: "the Library: everything written" },
  { path: "/admin/posts", shows: "articles and series parts" },
  { path: "/admin/series", shows: "series and their parts; a new series starts here" },
  { path: "/admin/wiki", shows: "wiki books and chapters" },
  { path: "/admin/pages", shows: "standalone pages" },
  { path: "/admin/til", shows: "short notes" },
  { path: "/admin/new", shows: "a new document in the editor" },
  { path: "/admin/edit/{slug}", shows: "one document in the editor" },
  { path: "/admin/calendar", shows: "the publishing calendar, with the ideas lane where post ideas wait for a date" },
  { path: "/admin/images", shows: "uploaded images" },
  { path: "/admin/trash", shows: "deleted things, to put back or erase" },
  { path: "/admin/glossary", shows: "glossary terms" },
  { path: "/admin/guestbook", shows: "guestbook notes" },
  { path: "/admin/tools", shows: "author tools for one draft, such as review links and the social card" },
  { path: "/admin/extend", shows: "what the assistant can be extended to do" },
  { path: "/admin/screens", shows: "what the screenshot reviewer found" },
  { path: "/admin/health", shows: "site health: broken links and other things that need care" },
  { path: "/admin/analytics", shows: "reader analytics" },
  { path: "/admin/analytics/server", shows: "server analytics" },
  { path: "/admin/analytics/ai", shows: "what the AI used, how close the key is to its limits, and the log of requests" },
  { path: "/admin/analytics/speed", shows: "how fast opened pages felt, what held them up, and the log of visits" },
  { path: "/admin/assistant", shows: "the assistant, full screen" },
  { path: "/admin/assistant/inbox", shows: "changes waiting for the owner to accept" },
  { path: "/admin/assistant/changes", shows: "everything the assistant changed, with undo" },
  { path: "/admin/assistant/memory", shows: "what the assistant remembers, and the style sheet" },
  { path: "/admin/settings", shows: "settings" },
  { path: "/admin/settings/account", shows: "passphrase, passkeys and signed-in devices" },
  { path: "/admin/settings/agents", shows: "agent specs" },
  { path: "/admin/settings/ai", shows: "AI models, keys and spending" },
  { path: "/admin/settings/appearance", shows: "theme, fonts and layout" },
  { path: "/admin/settings/backup", shows: "content backup" },
  { path: "/admin/settings/comments", shows: "comments on or off, and how long analytics are kept" },
  { path: "/admin/settings/deploy", shows: "deploys and rollbacks" },
  { path: "/admin/settings/device", shows: "choices for this browser only" },
  { path: "/admin/settings/featured", shows: "featured articles on Home" },
  { path: "/admin/settings/features", shows: "optional features and what they are called" },
  { path: "/admin/settings/feeds", shows: "feeds" },
  { path: "/admin/settings/festivals", shows: "which festivals the site dresses up for" },
  { path: "/admin/settings/history", shows: "settings changes, with Undo" },
  { path: "/admin/settings/home", shows: "Home's sections and their order" },
  { path: "/admin/settings/insights", shows: "which insight checks run" },
  { path: "/admin/settings/media", shows: "how uploads are resized" },
  { path: "/admin/settings/navigation", shows: "the header's tabs and widgets" },
  { path: "/admin/settings/newsletter", shows: "the newsletter and its digest" },
  { path: "/admin/settings/notice", shows: "the site notice, and closing the site for maintenance" },
  { path: "/admin/settings/notifications", shows: "which events notify the owner" },
  { path: "/admin/settings/packs", shows: "the assistant's packs and agents" },
  { path: "/admin/settings/publish", shows: "the GitHub mirror of published posts" },
  { path: "/admin/settings/reading", shows: "reading and motion defaults" },
  { path: "/admin/settings/redirects", shows: "redirects" },
  { path: "/admin/settings/sample-content", shows: "sample content on or off" },
  { path: "/admin/settings/search", shows: "search scope, synonyms and pinned results" },
  { path: "/admin/settings/security", shows: "the audit log and rate limits" },
  { path: "/admin/settings/site", shows: "site name, tagline and SEO" },
  { path: "/admin/settings/tags", shows: "rename, merge and delete tags" },
  { path: "/admin/settings/time", shows: "time zone and date style" },
  { path: "/admin/settings/topics", shows: "topics and their colours" },
  { path: "/admin/settings/workflows", shows: "saved workflows" },
  { path: "/admin/settings/writing", shows: "writing defaults" },
];

const PATTERNS = ADMIN_PAGES.map((page) => new RegExp(`^${page.path.replace(/\{slug\}/g, "[A-Za-z0-9_~%-]+")}$`));

/** Whether an address, with any query or anchor, is a page of this site's admin: no scheme, no host, no climbing out. */
export function isAdminPage(address: unknown): address is string {
  if (typeof address !== "string" || address.length > 200 || /\s/.test(address)) return false;
  const path = address.replace(/[?#].*$/, "").replace(/(?<=.)\/$/, "");
  return PATTERNS.some((pattern) => pattern.test(path));
}
