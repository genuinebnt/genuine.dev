import { ADMIN_AREAS, areaForPath, type HeaderArea } from "../navigation";
import { useSyncExternalStore } from "react";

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

function areaLabel(area: HeaderArea): string {
  return area in ADMIN_AREAS ? ADMIN_AREAS[area as keyof typeof ADMIN_AREAS].label : "Admin";
}

/**
 * Where the owner is, in the assistant's words. `here` is the page's own title (the header's crumb: a post, a series); without
 * it the area's name stands. An editor page reads "Editing <slug>", the one place the address says more than the crumb.
 */
export function lookingAt(pathname: string, here: string | undefined, extra: string): Looking {
  const editing = /^\/admin\/edit\/([^/]+)/.exec(pathname);
  const base = editing ? `Editing ${decodeURIComponent(editing[1])}` : [areaLabel(areaForPath(pathname)), here].filter(Boolean).join(" · ");
  const label = extra ? `${base} · ${extra}` : base;
  return { label, sentence: `The owner has the admin open at: ${label}.` };
}

/** The kind of page the owner is on, which decides the actions on offer. */
export type PageKind = "editor" | "library" | "analytics" | "settings" | "other";

export function pageKind(pathname: string): PageKind {
  if (pathname.startsWith("/admin/edit") || pathname.startsWith("/admin/new")) return "editor";
  const area = areaForPath(pathname);
  return area === "library" || area === "analytics" || area === "settings" ? area : "other";
}
