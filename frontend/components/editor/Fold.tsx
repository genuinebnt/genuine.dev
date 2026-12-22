"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

const STORAGE_KEY = "editor-folds";
const listeners = new Set<() => void>();

function readClosed(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Which folds the author closed, remembered across documents and visits. */
export function useFold(id: string, startsOpen: boolean): [boolean, () => void] {
  const stored = useSyncExternalStore(subscribe, readClosed, () => "[]");
  const closed: string[] = JSON.parse(stored);
  const open = closed.includes(`+${id}`) ? true : closed.includes(id) ? false : startsOpen;
  const toggle = useCallback(() => {
    const without = (JSON.parse(readClosed()) as string[]).filter((entry) => entry !== id && entry !== `+${id}`);
    // An explicit choice is stored either way, so a fold that starts closed can be opened for good.
    const next = [...without, open ? id : `+${id}`];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the fold stays as it was.
    }
    listeners.forEach((listener) => listener());
  }, [id, open]);
  return [open, toggle];
}

/** Opens a fold for good, e.g. before a jump link focuses a field inside it. */
export function openFold(id: string) {
  const without = (JSON.parse(readClosed()) as string[]).filter((entry) => entry !== id && entry !== `+${id}`);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...without, `+${id}`]));
  } catch {
    // Storage blocked: the fold stays as it was.
  }
  listeners.forEach((listener) => listener());
}

export type FoldEntry = { id: string; title: string; keywords: string };

/** The Document tab's search: what is typed, and where the folds say they exist so it can count and filter them. */
export const FoldFilter = createContext<{ query: string; register: (entry: FoldEntry) => () => void }>({ query: "", register: () => () => {} });

export function foldMatches(entry: FoldEntry, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return !needle || `${entry.title} ${entry.keywords}`.toLowerCase().includes(needle);
}

/**
 * A collapsible group of fields in the inspector. `hint` stays visible when the fold is closed; `action` sits at the end
 * of the header while it is open; `keywords` are what the section search also finds it by.
 */
export function Fold({ id, title, hint, action, keywords = "", startsOpen = true, children }: { id: string; title: string; hint?: ReactNode; action?: ReactNode; keywords?: string; startsOpen?: boolean; children: ReactNode }) {
  const [stored, toggle] = useFold(id, startsOpen);
  const { query, register } = useContext(FoldFilter);
  useEffect(() => register({ id, title, keywords }), [register, id, title, keywords]);
  const searching = query.trim() !== "";
  // A search shows the sections it finds, open, and nothing else.
  if (searching && !foldMatches({ id, title, keywords }, query)) return null;
  const open = stored || searching;
  return (
    <section className={`ed-fold${open ? " open" : ""}`} data-fold={id}>
      <div className="ed-fold-top">
        <button type="button" className="ed-fold-h" aria-expanded={open} onClick={toggle}>
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m4.5 3 3 3-3 3" />
          </svg>
          <span>{title}</span>
          {hint && <em>{hint}</em>}
        </button>
        {open && action}
      </div>
      {open && <div className="ed-fold-b">{children}</div>}
    </section>
  );
}
