/** One saved change to a setting (backend `infra::settings_history::Change`). */
export type SettingsChange = {
  id: string;
  key: string;
  changed_at: string;
  actor: "you" | "assistant";
  /** `null`: the setting had never been saved. */
  before: unknown;
  after: unknown;
  undoable: boolean;
};

/** The page each tracked key belongs to, in the owner's words. */
export const SETTING_LABEL: Record<string, string> = {
  site_profile: "Profile and SEO",
  site_theme: "Appearance",
  site_fonts: "Appearance (fonts)",
  site_layout: "Appearance (layout)",
  navigation: "Navigation",
  home_featured: "Featured",
  site_reading: "Reading and motion",
  festivals: "Festivals",
  home_layout: "Home",
  analytics_rules: "Analytics and comments",
  feed_settings: "Feeds",
  owner_alerts: "Notifications",
  newsletter_digest: "Newsletter",
  writing_goal: "Writing goal",
  writing_defaults: "Writing defaults",
  search_settings: "Search",
  media_settings: "Media",
  site_features: "Features and words",
  site_words: "Features and words",
  site_notice: "Site notice",
  maintenance: "Maintenance",
  time_settings: "Time and dates",
};

/** The settings page each key is edited on, for the row's link. */
export const SETTING_PAGE: Record<string, string> = {
  site_profile: "site",
  site_theme: "appearance",
  site_fonts: "appearance",
  site_layout: "appearance",
  navigation: "navigation",
  home_featured: "featured",
  site_reading: "reading",
  festivals: "festivals",
  home_layout: "home",
  analytics_rules: "comments",
  feed_settings: "feeds",
  owner_alerts: "notifications",
  newsletter_digest: "newsletter",
  writing_defaults: "writing",
  search_settings: "search",
  media_settings: "media",
  site_features: "features",
  site_words: "features",
  site_notice: "notice",
  maintenance: "notice",
  time_settings: "time",
};

const SHOWN = 3;
const WIDTH = 28;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function show(value: unknown): string {
  if (value === undefined || value === null) return "not set";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > WIDTH ? `${text.slice(0, WIDTH - 1)}…` : text;
}

/**
 * What a change did, as short "field: old → new" phrases for the fields that differ at the top
 * level, at most three, then "+N more". A first save says so; a value that is not an object is
 * shown whole.
 */
export function describeChange(before: unknown, after: unknown): string[] {
  if (before === null || before === undefined) return ["first saved"];
  if (!isObject(before) || !isObject(after)) return [`${show(before)} → ${show(after)}`];
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
  );
  const phrases = fields.slice(0, SHOWN).map((field) => `${field.replaceAll("_", " ")}: ${show(before[field])} → ${show(after[field])}`);
  return fields.length > SHOWN ? [...phrases, `+${fields.length - SHOWN} more`] : phrases;
}
