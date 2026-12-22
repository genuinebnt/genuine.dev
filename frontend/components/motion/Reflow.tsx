"use client";

import { ViewTransition, type ReactNode } from "react";

/**
 * One item of a filtered or sorted list: it slides to its new place, fades in when a filter brings it back and
 * fades out when one drops it (M73). Key it by the item. The change has to arrive as a React transition (a route
 * change is one). Styles: `_transitions.scss`.
 */
export default function Reflow({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="item-in" exit="item-out" update="item-move" default="none">
      {children}
    </ViewTransition>
  );
}
