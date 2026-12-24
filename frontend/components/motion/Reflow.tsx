"use client";

import { ViewTransition, type ReactNode } from "react";

/**
 * One item of a filtered or sorted list: it slides to its new place, fades in when a filter brings it back and
 * fades out when one drops it (M73). Key it by the item. The change has to arrive as a React transition (a route
 * change is one). `still` is for a list under an open sheet: what moves is drawn over everything else. Styles: `_transitions.scss`.
 */
export default function Reflow({ children, still = false }: { children: ReactNode; still?: boolean }) {
  return (
    <ViewTransition enter={still ? "none" : "item-in"} exit={still ? "none" : "item-out"} update={still ? "none" : "item-move"} default="none">
      {children}
    </ViewTransition>
  );
}
