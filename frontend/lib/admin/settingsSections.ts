/**
 * The Settings rail's sections, in the board's order and copy (docs/redesign `Settings`). One list feeds the rail and the ⌘K
 * palette, so a section added here is found in both.
 */

export type SettingsSection = "site" | "appearance" | "festivals" | "home" | "reading" | "navigation" | "featured" | "topics" | "tags" | "redirects" | "feeds" | "history" | "writing" | "search" | "media" | "features" | "device" | "notice" | "time" | "insights" | "ai" | "newsletter" | "publish" | "deploy" | "comments" | "account" | "notifications" | "security" | "sample-content" | "backup" | "workflows" | "packs" | "agents";

export const SETTINGS_GROUPS = ["Site", "Content", "Services"] as const;

export type SectionDef = { id: SettingsSection; group: (typeof SETTINGS_GROUPS)[number]; title: string; why: string; color: string };

export const SETTINGS_SECTIONS: SectionDef[] = [
  { id: "site", group: "Site", title: "Profile and SEO", why: "Name, tagline, canonical domain, social card.", color: "var(--fnc)" },
  { id: "appearance", group: "Site", title: "Appearance", why: "Default looks for light and dark mode, themes readers can pick, fonts.", color: "var(--acc)" },
  { id: "festivals", group: "Site", title: "Festivals", why: "Which ones the site dresses up for, and when.", color: "var(--acc)" },
  { id: "home", group: "Site", title: "Home", why: "Which sections Home shows, their order and how Latest is drawn.", color: "var(--acc)" },
  { id: "reading", group: "Site", title: "Reading and motion", why: "What new readers start with, and how much the site moves.", color: "var(--acc)" },
  { id: "navigation", group: "Site", title: "Navigation", why: "Areas, tabs and header widgets.", color: "var(--acc)" },
  { id: "featured", group: "Site", title: "Featured", why: "Which articles Home features, and their order.", color: "var(--acc)" },
  { id: "topics", group: "Site", title: "Topics", why: "Colour, description and start-here posts.", color: "var(--grn)" },
  { id: "tags", group: "Site", title: "Tags", why: "Merge near-duplicates, rename, delete; old tag links keep working.", color: "var(--grn)" },
  { id: "redirects", group: "Site", title: "Redirects", why: "Old addresses that now lead somewhere else.", color: "var(--acc)" },
  { id: "feeds", group: "Site", title: "Feeds", why: "Summary or full text, how many items, topic and series feeds.", color: "var(--grn)" },
  { id: "history", group: "Site", title: "Settings history", why: "What changed, and when, with Undo for the latest change.", color: "var(--acc)" },
  { id: "writing", group: "Content", title: "Writing defaults", why: "Topic and template for new posts, how soon drafts save.", color: "var(--grn)" },
  { id: "search", group: "Site", title: "Search", why: "What is searched, words that mean the same, pinned results.", color: "var(--acc)" },
  { id: "notice", group: "Site", title: "Site notice", why: "A bar with an end date, read-only mode while a deploy runs, and closing the site for maintenance.", color: "var(--warn)" },
  { id: "time", group: "Site", title: "Time and dates", why: "Time zone, how a day is written, the clock, the first day of the week.", color: "var(--acc)" },
  { id: "insights", group: "Site", title: "Insights", why: "Which checks point things out on Articles, the Library and the admin home.", color: "var(--vio)" },
  { id: "features", group: "Site", title: "Features and words", why: "Turn the guestbook, short notes, glossary, newsletter and code runner on or off, and rename sections.", color: "var(--acc)" },
  { id: "device", group: "Site", title: "On this device", why: "How tight lists are and which cards the admin home shows, kept in this browser only.", color: "var(--acc)" },
  { id: "media", group: "Content", title: "Media", why: "Image size and quality, location data, alt text before publishing.", color: "var(--grn)" },
  { id: "sample-content", group: "Content", title: "Sample content", why: "Show or hide the demo posts, wiki and activity.", color: "var(--acc)" },
  { id: "backup", group: "Content", title: "Backup", why: "Copy all writing to a private GitHub repository.", color: "var(--grn)" },
  { id: "ai", group: "Services", title: "AI", why: "Provider, embeddings and where AI shows up.", color: "var(--vio)" },
  { id: "packs", group: "Services", title: "Packs and agents", why: "What the assistant is built from: its tools, agents and outside servers.", color: "var(--vio)" },
  { id: "agents", group: "Services", title: "Agent specs", why: "Write an agent as a spec, with the checks it must pass before anything turns it on.", color: "var(--vio)" },
  { id: "workflows", group: "Services", title: "Workflows", why: "Routines the assistant runs on a schedule or when something happens.", color: "var(--vio)" },
  { id: "newsletter", group: "Services", title: "Newsletter", why: "Sender, double opt-in copy, notify on publish.", color: "var(--grn)" },
  { id: "publish", group: "Services", title: "Publish", why: "Mirror published posts and their code to a public repo.", color: "var(--grn)" },
  { id: "deploy", group: "Services", title: "Deploy", why: "Ship the latest master, roll back, watch the log.", color: "var(--grn)" },
  { id: "comments", group: "Services", title: "Analytics and comments", why: "Comments on or off, bot filter, analytics retention.", color: "var(--fnc)" },
  { id: "account", group: "Services", title: "Your account", why: "Change your passphrase, sign out everywhere.", color: "var(--bad)" },
  { id: "notifications", group: "Services", title: "Notifications", why: "Which events reach you, and by tray or email.", color: "var(--vio)" },
  { id: "security", group: "Services", title: "Security", why: "Audit log, rate limits and CSP reports.", color: "var(--bad)" },
];

/** Sections whose title or description holds the typed text; all of them while nothing is typed. */
export function sectionsMatching(query: string): SectionDef[] {
  const needle = query.trim().toLowerCase();
  return SETTINGS_SECTIONS.filter((section) => section.title.toLowerCase().includes(needle) || section.why.toLowerCase().includes(needle));
}
