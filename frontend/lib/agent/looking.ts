import { ADMIN_AREAS, PUBLIC_AREAS, areaForPath, isAdminPath, readableSlug, type HeaderArea } from "../navigation";
import { SETTINGS_SECTIONS } from "../admin/settingsSections";
import { useSyncExternalStore } from "react";
import type { OpenPage } from "./context";

/** What the assistant is told the owner is looking at: a short label for the chip, and the sentence sent with a request. */
export type Looking = { label: string; sentence: string };

/** What a page says about itself beyond its place: "1 selected" on the Library, "3 comments" on a draft. Cleared on navigation. */
let detail = "";
const listeners = new Set<() => void>();

export function setLookingDetail(next: string) {
  if (detail === next) return;
  detail = next;
  listeners.forEach((listener) => listener());
}

export function useLookingDetail(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => detail,
    () => "",
  );
}

/** What the Library tells the assistant about its selection: the one title, or the count with the first few titles. */
export function selectionDetail(titles: readonly string[]): string {
  if (titles.length === 0) return "";
  if (titles.length === 1) return `“${titles[0]}” selected`;
  const shown = titles.slice(0, 3).map((title) => `“${title}”`);
  const more = titles.length - shown.length;
  return `${titles.length} selected: ${shown.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

function areaLabel(area: HeaderArea, fallback: string): string {
  if (area in ADMIN_AREAS) return ADMIN_AREAS[area as keyof typeof ADMIN_AREAS].label;
  return area in PUBLIC_AREAS ? PUBLIC_AREAS[area as keyof typeof PUBLIC_AREAS].label : fallback;
}

/**
 * Where the owner is, in the assistant's words. `here` is the page's own title (the header's crumb: a post, a series); without
 * it the area's name stands, with the section on a Settings page. An editor page reads "Editing <slug>", the one place the address says more than the crumb.
 * On the public site (the button goes with the owner there, board 43) the sentence gives the address too, so a post can be found by it.
 */
export function lookingAt(pathname: string, here: string | undefined, extra: string): Looking {
  if (!isAdminPath(pathname)) {
    const label = [areaLabel(areaForPath(pathname), "Home"), here].filter(Boolean).join(" · ");
    return { label, sentence: `The owner is reading the public site at ${pathname}: ${label}.` };
  }
  const editing = /^\/admin\/edit\/([^/]+)/.exec(pathname);
  const section = SETTINGS_SECTIONS.find(({ id }) => pathname === `/admin/settings/${id}`)?.title;
  const base = editing ? `Editing ${decodeURIComponent(editing[1])}` : [areaLabel(areaForPath(pathname), "Admin"), here ?? section].filter(Boolean).join(" · ");
  const label = extra ? `${base} · ${extra}` : base;
  return { label, sentence: `The owner has the admin open at: ${label}.` };
}

/** The post or series a public page shows, whose own notes the assistant should recall. An editor page says it with its draft chip. */
export function openOn(pathname: string): OpenPage | undefined {
  const document = readableSlug(pathname);
  if (document) return { document: decodeURIComponent(document) };
  const series = /^\/series\/([^/]+)/.exec(pathname);
  return series ? { series: decodeURIComponent(series[1]) } : undefined;
}

/** The kind of page the owner is on, which decides the actions on offer. */
export type PageKind = "editor" | "library" | "analytics" | "settings" | "reader" | "other";

export function pageKind(pathname: string): PageKind {
  if (readableSlug(pathname)) return "reader";
  if (pathname.startsWith("/admin/edit") || pathname.startsWith("/admin/new")) return "editor";
  const area = areaForPath(pathname);
  return area === "library" || area === "analytics" || area === "settings" ? area : "other";
}
