import type { IndexDocument } from "./api";

/**
 * Hover previews (Extras board): which published page a link points at. Pure, so it is
 * testable without a browser.
 */

/** The page an internal link opens, or null for anything else (external, an anchor, a file). */
export function previewTarget(
  href: string,
  origin: string,
  byPath: ReadonlyMap<string, IndexDocument>,
): IndexDocument | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  return byPath.get(path) ?? null;
}
