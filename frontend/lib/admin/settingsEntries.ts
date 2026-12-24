/**
 * The single settings worth searching for by name, with the row each one is (`#set-<id>`), so a search on Settings finds "Smart quotes"
 * and not only the section it happens to be in. The words are what a person would look for, which is not always the row's own label:
 * three rows on the AI page are called "Provider".
 */

import type { SettingsSection } from "./settingsSections";

export type SettingEntry = { section: SettingsSection; id: string; label: string };

const ENTRIES: Partial<Record<SettingsSection, Record<string, string>>> = {
  site: {
    "site-name": "Site name",
    "site-tagline": "Tagline",
    "site-domain": "Canonical domain",
    "site-card": "Social card",
    "discussions-repo": "Comments on GitHub",
    "app-client-id": "GitHub App client ID",
    "app-client-secret": "GitHub App secret",
    "app-key": "GitHub App private key",
  },
  appearance: {
    "default-mode": "Open in light or dark mode",
    "default-light": "Default theme and accent in light mode",
    "default-dark": "Default theme and accent in dark mode",
    "reader-themes": "Themes readers can pick",
    "site-font": "Site font",
    "code-font": "Code font",
    ligatures: "Ligatures",
    "accent-words": "Animated accent words",
    "width-index_pages": "Width of index pages",
    "post-rails": "Panels on articles",
  },
  festivals: {
    festivals: "Festival touches",
    "festival-animation": "Animation",
    "festival-between": "Between holidays",
    "festival-readers": "Readers choose their own",
    "festival-year": "The year ahead",
    "festival-dates": "Dates",
  },
  home: { "home-sections": "Sections on Home" },
  reading: {
    "text-size": "Text size",
    "line-spacing": "Line spacing",
    footnotes: "Footnotes",
    "code-lines": "Code line numbers",
    motion: "Site motion",
    "reader-shortcuts": "Single-key shortcuts for readers",
  },
  navigation: { areas: "Header areas", "header-widgets": "Header widgets" },
  featured: { order: "Order of featured articles", "add-article": "Add a featured article" },
  topics: { "topic-new": "Add a topic" },
  redirects: { "missing-pages": "Missing pages", "redirect-from": "Add a redirect" },
  feeds: { "feed-content": "Summary or full text in feeds", "feed-items": "Newest items per feed", "feed-topics": "Topic and series feeds" },
  writing: {
    "writing-topic": "Topic for new posts",
    "writing-template": "Template for new posts",
    "writing-autosave": "How soon drafts save",
    "writing-smart-quotes": "Smart quotes",
    "writing-spellcheck": "Spellcheck language",
  },
  search: { "synonym-term": "Words that mean the same", "pin-query": "Pinned search results" },
  media: { "media-width": "Widest image kept", "media-quality": "Image quality", "media-strip": "Remove location data from photos", "media-alt": "Alt text is required" },
  device: { "admin-density": "List density in admin", "reader-density": "List density on reading pages", "home-device": "Cards on the admin home" },
  notice: { "notice-enabled": "Show a site notice", "notice-ends": "Hide the notice after", "notice-read-only": "Read-only while a deploy runs", "maintenance-closed": "Close the site for maintenance", "maintenance-opens": "Open the site again at" },
  time: { "time-zone": "Time zone", "time-style": "How a day is written", "time-clock": "12 or 24 hour clock", "time-week": "First day of the week" },
  "sample-content": { "show-sample": "Show the sample posts" },
  backup: {
    "backup-repo": "Backup repository",
    "backup-token": "Backup access token",
    "backup-schedule": "Backup schedule",
    "backup-run": "Back up now",
    "backup-import": "Import a backup",
    "backup-download": "Download everything",
    "drill-run": "Restore drill",
  },
  ai: {
    "ai-model": "AI model for your work",
    "ai-fast-model": "AI model for readers",
    "ai-readers-fallback": "When the readers' AI model is down",
    "ai-small-jobs": "AI model for small jobs",
    "ai-key": "AI API keys",
    "ai-prices": "What the AI models cost",
    "embed-provider": "Embedding provider",
    "embed-reindex": "Reindex embeddings",
    "ref-search-provider": "Web search provider",
    "ref-search-skipped": "Sites to skip",
    "ai-cap": "Monthly AI cap",
    "ai-reference-searches": "Reference searches per day",
    "ai-web-searches": "Web searches per day",
    "audience-admin": "Assistant for you",
    "audience-guests": "Helper for guests",
    "guest-hourly": "Questions per hour, per visitor",
    "guest-share": "Readers’ share of the monthly AI cap",
    "voice-sample": "Voice sample",
    "images-on": "Image generation",
    "images-cap": "Pictures a day",
    "journal-days": "How long Undo is kept",
    "inbox-cap": "Most suggestions waiting at once",
    "keep-conversations": "How long conversations are kept",
    "keep-steps": "How long the steps of an answer are kept",
    "data-copy": "Download everything the assistant keeps",
    "data-delete": "Delete every conversation",
  },
  newsletter: { "digest-enabled": "Newsletter digest", "digest-cadence": "How often the digest goes out", "newsletter-test": "Send a test email" },
  publish: {
    "pub-repo": "Public repository",
    "pub-token": "Publish token",
    "pub-license": "License",
    "pub-auto-sync": "Sync on every publish",
  },
  deploy: { "deploy-token": "Deploy access token" },
  comments: {
    "comments-enabled": "Readers can comment",
    "analytics-skip-owner": "Leave out my own visits",
    "analytics-read-depth": "What counts as a read",
    "analytics-live-view": "Live view of visitors",
  },
  account: { "sign-out-everywhere": "Sign out everywhere", passkeys: "Sign in with this device", "pw-current": "Change your passphrase" },
  notifications: { "alert-email": "Address for email alerts" },
};

export const SETTING_ENTRIES: SettingEntry[] = Object.entries(ENTRIES).flatMap(([section, rows]) =>
  Object.entries(rows).map(([id, label]) => ({ section: section as SettingsSection, id, label })),
);

/** Settings whose name holds every typed word, in any order. */
export function findSettings(query: string): SettingEntry[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return SETTING_ENTRIES.filter((entry) => words.every((word) => entry.label.toLowerCase().includes(word)));
}
