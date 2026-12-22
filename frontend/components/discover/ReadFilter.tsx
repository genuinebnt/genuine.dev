"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { READ_HISTORY_EVENT, readSlugs } from "../../lib/readHistory";

/**
 * "Exclude read" across a Discover page: the switch in the bar, the one on the map
 * and every result share one value, and read history only lives in the
 * reader's browser, so the filtering happens here rather than in the query.
 */
type ReadFilter = { read: Set<string>; hideRead: boolean; toggle: () => void };

const ReadFilterContext = createContext<ReadFilter>({
  read: new Set(),
  hideRead: false,
  toggle: () => undefined,
});

const STORAGE_KEY = "discover-hide-read";

export function ReadFilterProvider({ children }: { children: React.ReactNode }) {
  const [read, setRead] = useState<Set<string>>(new Set());
  const [hideRead, setHideRead] = useState(false);

  useEffect(() => {
    const refresh = () => setRead(readSlugs());
    refresh();
    try {
      setHideRead(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // Storage blocked: the switch still works for this visit.
    }
    window.addEventListener(READ_HISTORY_EVENT, refresh);
    return () => window.removeEventListener(READ_HISTORY_EVENT, refresh);
  }, []);

  const toggle = () =>
    setHideRead((hidden) => {
      try {
        localStorage.setItem(STORAGE_KEY, hidden ? "0" : "1");
      } catch {
        // As above.
      }
      return !hidden;
    });

  return (
    <ReadFilterContext.Provider value={{ read, hideRead, toggle }}>{children}</ReadFilterContext.Provider>
  );
}

export const useReadFilter = () => useContext(ReadFilterContext);

/** "Exclude read" as a switch, so on and off can't be mistaken. The bar and the map show this same one. */
export function ExcludeReadSwitch({ className }: { className: string }) {
  const { hideRead, toggle } = useReadFilter();
  return (
    <button type="button" role="switch" aria-checked={hideRead} className={`k-switch ${className}`} onClick={toggle}>
      Exclude read
      <span className="k-track" />
    </button>
  );
}

/** Renders `children` unless the reader has read `slug` and asked to hide read pages. */
export function UnlessRead({ slug, children }: { slug: string; children: React.ReactNode }) {
  const { read, hideRead } = useReadFilter();
  return hideRead && read.has(slug) ? null : <>{children}</>;
}

/** A reading-path step's marker: done once the reader has read it. */
export function ReadStep({
  slug,
  href,
  current,
  children,
}: {
  slug: string;
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  const { read } = useReadFilter();
  const state = current ? " cur" : read.has(slug) ? " done" : "";
  return (
    <Link className={`ly-ps${state}`} href={href}>
      {children}
    </Link>
  );
}
