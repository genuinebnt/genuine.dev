"use client";

import type { Heading } from "../../lib/api";
import type { Crumb } from "../../lib/breadcrumbs";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Where a page says the reader is, for the header's second row (the board's `tab` and `here`):
 * which tier-two tab is current when the URL alone can't tell (a view picked on the page), and
 * the crumb's last step (a book and page, a post title). A reading page also gives its
 * reading time and its headings, for the phone header's section label. `trail` is the places between the area and
 * the page (a post's topic and series), each a link in the crumb.
 */
export type Place = { tab?: string; here?: string; minutes?: number; headings?: Heading[]; trail?: Crumb[] };

const PlaceContext = createContext<{ place: Place | null; setPlace: (place: Place | null) => void }>({
  place: null,
  setPlace: () => undefined,
});

/** Holds the current page's place; wraps the header and the page so one can tell the other. */
export function HeaderPlaceProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Place | null>(null);
  return <PlaceContext.Provider value={{ place, setPlace }}>{children}</PlaceContext.Provider>;
}

/** Declares the page's place while it is mounted. Renders nothing. */
export function HeaderPlace({ tab, here, minutes, headings, trail }: Place) {
  const { setPlace } = useContext(PlaceContext);
  // A trail is rebuilt by the page on every render; its content is what matters.
  const trailKey = JSON.stringify(trail ?? []);
  const headingsKey = JSON.stringify(headings ?? []);
  useEffect(() => {
    setPlace({ tab, here, minutes, headings: JSON.parse(headingsKey) as Heading[], trail: JSON.parse(trailKey) as Crumb[] });
    return () => setPlace(null);
  }, [setPlace, tab, here, minutes, headingsKey, trailKey]);
  return null;
}

export function useHeaderPlace(): Place | null {
  return useContext(PlaceContext).place;
}
