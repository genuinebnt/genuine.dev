"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Lets a page name itself in the header's crumb, the Header board's `here` ("Writing /
 * Rust", "Writing / <post title>"). The header and the page are siblings under
 * AppChrome, so the name travels through this context rather than props.
 */

type Here = { path: string; label: string };
type HereContext = { here: Here | null; setHere: (here: Here | null) => void };

const Context = createContext<HereContext>({ here: null, setHere: () => {} });

export function HeaderHereProvider({ children }: { children: ReactNode }) {
  const [here, setHere] = useState<Here | null>(null);
  return <Context.Provider value={{ here, setHere }}>{children}</Context.Provider>;
}

/** Rendered by a page: names it in the header crumb until the page unmounts. */
export function HeaderHere({ label }: { label: string }) {
  const path = usePathname();
  const { setHere } = useContext(Context);
  useEffect(() => {
    setHere({ path, label });
    return () => setHere(null);
  }, [path, label, setHere]);
  return null;
}

/** The current page's own name, if it gave one. Keyed by route, so a name never outlives its page. */
export function useHeaderHere(): string | null {
  const path = usePathname();
  const { here } = useContext(Context);
  return here && here.path === path ? here.label : null;
}
