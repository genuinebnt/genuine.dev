/**
 * The documents open as tabs across the top of the editor, kept per browser tab
 * (sessionStorage), so opening the editor elsewhere starts with its own set.
 */

export const NEW_DOCUMENT_TAB = "__new__";
const STORAGE_KEY = "editor-open-tabs";

export function readOpenTabs(): string[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((tab): tab is string => typeof tab === "string") : [];
  } catch {
    return [];
  }
}

export function writeOpenTabs(tabs: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
  } catch {
    // Storage can be full or blocked; tabs are a convenience and simply don't persist.
  }
}

/** Opens `tab` (keeping its place if it's already open). */
export function withTab(tabs: string[], tab: string): string[] {
  return tabs.includes(tab) ? tabs : [...tabs, tab];
}

/** Closes `tab`; returns the remaining tabs and the one to show if `tab` was showing. */
export function withoutTab(tabs: string[], tab: string): { tabs: string[]; next: string | null } {
  const index = tabs.indexOf(tab);
  const rest = tabs.filter((t) => t !== tab);
  return { tabs: rest, next: rest[Math.min(index, rest.length - 1)] ?? null };
}

/** Replaces a tab in place, e.g. the new-document tab once the document is saved. */
export function renameTab(tabs: string[], from: string, to: string): string[] {
  const replaced = tabs.map((tab) => (tab === from ? to : tab));
  return replaced.filter((tab, index) => replaced.indexOf(tab) === index);
}

export function tabHref(tab: string): string {
  return tab === NEW_DOCUMENT_TAB ? "/admin/new" : `/admin/edit/${encodeURIComponent(tab)}`;
}
