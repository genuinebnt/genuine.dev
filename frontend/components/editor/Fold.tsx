"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { sectionHeadingId } from "../../lib/editor/documentSettings";
import { SheetIcon, type SheetIconName } from "./SheetIcon";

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

/** A collapsible group of settings in the inspector, one row of its card while closed. `hint` says what is inside; `held` keeps it open while something in it is running or waits for an answer. */
export function Fold({ id, icon, title, hint, held = false, children }: { id: string; icon: SheetIconName; title: string; hint?: ReactNode; held?: boolean; children: ReactNode }) {
  const [chosen, toggle] = useFold(id, false);
  const open = chosen || held;
  return (
    <section className={`ed-fold${open ? " open" : ""}`} data-fold={id}>
      <button type="button" id={sectionHeadingId(id)} className="ed-fold-h" aria-expanded={open} onClick={toggle}>
        <SheetIcon name={icon} />
        <span className="tx">
          <b>{title}</b>
          {hint && <small>{hint}</small>}
        </span>
        <svg className="go" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m4.5 3 3 3-3 3" />
        </svg>
      </button>
      {open && (
        <div className="ed-fold-o">
          <div className="ed-fold-b">{children}</div>
        </div>
      )}
    </section>
  );
}
