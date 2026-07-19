/** Client-only site extras: recent docs, reading prefs, status line, clock TZ. */

export const RECENT_DOCS_KEY = "recentDocs";
export const READING_PREFS_KEY = "readingPrefs";
export const ADMIN_PREFS_KEY = "adminPrefs";
export const STATUS_LINE_KEY = "siteStatusLine";
export const CLOCK_TZ_KEY = "navbarClockTz";
export const EDITOR_AUTOSAVE_PREFIX = "editor-autosave:";
export const GRAMMAR_CHECK_ENABLED_KEY = "grammarCheckEnabled";

export type RecentDoc = {
  slug: string;
  title: string;
  href: string;
  kind: "post" | "project" | "page";
  at: number;
};

export type ReadingPrefs = {
  proseWidth: "default" | "narrow" | "wide";
  fontScale: "small" | "default" | "large" | "xlarge";
  fontFamily: "sans" | "serif" | "mono";
  lineSpacing: "compact" | "default" | "relaxed";
  focusMode: boolean;
};

export type AdminFilterLayout = "toprow" | "sidebar";

export type AdminPrefs = {
  filterLayout: AdminFilterLayout;
};

const DEFAULT_READING_PREFS: ReadingPrefs = {
  proseWidth: "default",
  fontScale: "default",
  fontFamily: "sans",
  lineSpacing: "default",
  focusMode: false,
};

const DEFAULT_ADMIN_PREFS: AdminPrefs = {
  filterLayout: "toprow",
};

export function readRecentDocs(): RecentDoc[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_DOCS_KEY);
    return raw ? (JSON.parse(raw) as RecentDoc[]) : [];
  } catch {
    return [];
  }
}

export function pushRecentDoc(entry: Omit<RecentDoc, "at">) {
  const prev = readRecentDocs().filter((d) => d.href !== entry.href);
  const next = [{ ...entry, at: Date.now() }, ...prev].slice(0, 12);
  localStorage.setItem(RECENT_DOCS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("recent-docs-updated"));
}

export function readReadingPrefs(): ReadingPrefs {
  if (typeof window === "undefined") return DEFAULT_READING_PREFS;
  try {
    const raw = localStorage.getItem(READING_PREFS_KEY);
    return raw ? { ...DEFAULT_READING_PREFS, ...(JSON.parse(raw) as Partial<ReadingPrefs>) } : DEFAULT_READING_PREFS;
  } catch {
    return DEFAULT_READING_PREFS;
  }
}

export function writeReadingPrefs(prefs: Partial<ReadingPrefs>) {
  const next = { ...readReadingPrefs(), ...prefs };
  localStorage.setItem(READING_PREFS_KEY, JSON.stringify(next));
  applyReadingPrefs(next);
  window.dispatchEvent(new Event("reading-prefs-updated"));
}

/** Always-on by default — matches the always-on-unless-told-otherwise design
 *  of the grammar checker (harper-core, local, free — see docs/ARCHITECTURE.md
 *  ADR-025). A per-browser preference, not a site setting: whether the local
 *  grammar checker runs is about this editing session, not the published site. */
export function readGrammarCheckEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(GRAMMAR_CHECK_ENABLED_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export function writeGrammarCheckEnabled(enabled: boolean) {
  localStorage.setItem(GRAMMAR_CHECK_ENABLED_KEY, enabled ? "1" : "0");
  window.dispatchEvent(new Event("grammar-check-enabled-changed"));
}

export function readAdminPrefs(): AdminPrefs {
  if (typeof window === "undefined") return DEFAULT_ADMIN_PREFS;
  try {
    const raw = localStorage.getItem(ADMIN_PREFS_KEY);
    return raw ? { ...DEFAULT_ADMIN_PREFS, ...(JSON.parse(raw) as Partial<AdminPrefs>) } : DEFAULT_ADMIN_PREFS;
  } catch {
    return DEFAULT_ADMIN_PREFS;
  }
}

export function writeAdminPrefs(prefs: Partial<AdminPrefs>) {
  const next = { ...readAdminPrefs(), ...prefs };
  localStorage.setItem(ADMIN_PREFS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("admin-prefs-updated"));
}

export function applyReadingPrefs(prefs = readReadingPrefs()) {
  const root = document.documentElement;
  root.dataset.proseWidth = prefs.proseWidth;
  root.dataset.fontScale = prefs.fontScale;
  root.dataset.fontFamily = prefs.fontFamily;
  root.dataset.lineSpacing = prefs.lineSpacing;
  root.classList.toggle("focus-mode", prefs.focusMode);
}

export function readStatusLine(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(STATUS_LINE_KEY) ?? "";
}

export function writeStatusLine(line: string) {
  localStorage.setItem(STATUS_LINE_KEY, line.trim());
  window.dispatchEvent(new Event("status-line-updated"));
}

export function readClockTz(): string {
  if (typeof window === "undefined") return Intl.DateTimeFormat().resolvedOptions().timeZone;
  return localStorage.getItem(CLOCK_TZ_KEY) || Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function writeClockTz(tz: string) {
  localStorage.setItem(CLOCK_TZ_KEY, tz);
  window.dispatchEvent(new Event("clock-tz-updated"));
}

export type EditorAutosavePayload = {
  title: string;
  slug: string;
  summary: string;
  body: string;
  savedAt: number;
};

export function readEditorAutosave(key: string): EditorAutosavePayload | null {
  try {
    const raw = localStorage.getItem(EDITOR_AUTOSAVE_PREFIX + key);
    return raw ? (JSON.parse(raw) as EditorAutosavePayload) : null;
  } catch {
    return null;
  }
}

export function writeEditorAutosave(key: string, payload: EditorAutosavePayload) {
  localStorage.setItem(EDITOR_AUTOSAVE_PREFIX + key, JSON.stringify(payload));
}

export function clearEditorAutosave(key: string) {
  localStorage.removeItem(EDITOR_AUTOSAVE_PREFIX + key);
}
