"use client";

import { ViewTransition, type ReactNode } from "react";

/**
 * The page's body as one thing that leaves and arrives: the old page fades as the new one comes in, while
 * the header stays put (M126). Keyed by `id` (the path) so a change of route is an exit and an enter.
 * Its styles are in `_transitions.scss`.
 */
export default function PageTransition({ id, children }: { id: string; children: ReactNode }) {
  return (
    <ViewTransition key={id} enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
