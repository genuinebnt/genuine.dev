"use client";

import { useEffect, useState } from "react";
import { EDITOR_PHONE_QUERY, NARROW_LAYOUT_QUERY } from "../../lib/editor/layout";

/** Whether a media query matches now, kept current; false until mounted so the server and client agree on the first frame. */
function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** Whether the editor is in its phone layout, where the side panel is a sheet and a selection is asked about from a chip. */
export function usePhoneEditor(): boolean {
  return useMedia(EDITOR_PHONE_QUERY);
}

/** Whether the side panels float over the page (up to 1200px) rather than push it aside. */
export function useFloatingPanels(): boolean {
  return useMedia(NARROW_LAYOUT_QUERY);
}
