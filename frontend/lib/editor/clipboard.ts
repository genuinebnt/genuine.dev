import type { DocMetadata } from "../admin/types";
import { publicDocPath } from "../cmsPages";

/** The one of `items` that an address on `origin` opens. An address with a query or a place in the page says more than a page link can, so it stays a link. */
export function pageAt<Item extends { slug: string; kind: string; metadata?: DocMetadata }>(url: string, origins: string[], items: Item[]): Item | null {
  const { origin, pathname, search, hash } = new URL(url);
  if (!origins.includes(origin) || search || hash) return null;
  const path = pathname.replace(/\/+$/, "") || "/";
  return items.find((item) => publicDocPath(item) === path) ?? null;
}

/** The address when the clipboard holds exactly one http(s) URL and nothing else. */
export function singleUrl(text: string): string | null {
  const trimmed = text.trim();
  if (/\s/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? trimmed : null;
  } catch {
    return null;
  }
}
