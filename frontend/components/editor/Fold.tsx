"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";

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

/** A collapsible group of fields in the inspector. `hint` stays visible when the fold is closed. */
export function Fold({ id, title, hint, startsOpen = true, children }: { id: string; title: string; hint?: ReactNode; startsOpen?: boolean; children: ReactNode }) {
  const [open, toggle] = useFold(id, startsOpen);
  return (
    <section className={`ed-fold${open ? " open" : ""}`}>
      <button type="button" className="ed-fold-h" aria-expanded={open} onClick={toggle}>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m4.5 3 3 3-3 3" />
        </svg>
        <span>{title}</span>
        {hint && <em>{hint}</em>}
      </button>
      {open && <div className="ed-fold-b">{children}</div>}
    </section>
  );
}
