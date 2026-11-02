/**
 * Posts this reader saved for later, kept in their own browser (the bookmark
 * control on cards and the Writing page's "Saved" filter). The server never learns it.
 */

import { useEffect, useState } from "react";

export const SAVED_POSTS_EVENT = "saved-posts-changed";
const STORAGE_KEY = "folio-saved";

/** Newest save first. Empty in private mode or on a corrupted value. */
export function savedSlugs(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

export function isSaved(slug: string): boolean {
  return savedSlugs().includes(slug);
}

/** `saved` with `slug` added at the front, or removed when it was there. */
export function withToggled(saved: string[], slug: string): string[] {
  return saved.includes(slug) ? saved.filter((s) => s !== slug) : [slug, ...saved];
}

/** `saved` with every slug of `slugs` added, keeping the order given ahead of what was already saved. */
export function withAllAdded(saved: string[], slugs: string[]): string[] {
  return [...slugs.filter((s) => !saved.includes(s)), ...saved];
}

/** Saves every slug of `slugs`; returns how many were new. */
export function saveAll(slugs: string[]): number {
  const before = savedSlugs();
  const next = withAllAdded(before, slugs);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return 0;
  }
  window.dispatchEvent(new Event(SAVED_POSTS_EVENT));
  return next.length - before.length;
}

/** Saves or unsaves `slug`; returns whether it is saved now. */
export function toggleSaved(slug: string): boolean {
  const next = withToggled(savedSlugs(), slug);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return isSaved(slug);
  }
  window.dispatchEvent(new Event(SAVED_POSTS_EVENT));
  return next.includes(slug);
}

/** The saved slugs, kept current across this tab and others. Empty on the server and
 *  on first render, so markup matches before hydration. */
export function useSavedPosts(): ReadonlySet<string> {
  const [saved, setSaved] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    const sync = () => setSaved(new Set(savedSlugs()));
    const syncOtherTab = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    };
    sync();
    window.addEventListener(SAVED_POSTS_EVENT, sync);
    window.addEventListener("storage", syncOtherTab);
    return () => {
      window.removeEventListener(SAVED_POSTS_EVENT, sync);
      window.removeEventListener("storage", syncOtherTab);
    };
  }, []);
  return saved;
}
