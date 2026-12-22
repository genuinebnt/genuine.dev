"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { AdminItem } from "../../../lib/admin/types";
import { onPresence } from "../../../lib/agent/presence/bus";
import { glideFrom, showFor } from "./motion";

/** How long a changed row keeps its violet edge. */
const MARK_MS = 2400;
/** A list read that takes longer than this is no longer the assistant's doing. */
const ARMED_MS = 8000;

type Seen = Map<string, { title: string; status: string; top: number }>;

/**
 * Moves the explorer's rows the way the owner's own changes do when the assistant changes the list (board "New, rename,
 * move"): a new row rises and flashes, a renamed one flashes, a moved one glides to its place. Returns the tree's ref.
 */
export function useRowMotion(docs: AdminItem[]): RefObject<HTMLDivElement | null> {
  const tree = useRef<HTMLDivElement>(null);
  const armed = useRef<{ before: Seen; until: number } | null>(null);
  const latest = useRef(docs);
  useEffect(() => {
    latest.current = docs;
  });

  useEffect(
    () =>
      onPresence((event) => {
        if (event.t !== "tree") return;
        const before: Seen = new Map(
          latest.current.map((doc) => [doc.slug, { title: doc.title, status: doc.status, top: tree.current?.querySelector(`[data-row="${CSS.escape(doc.slug)}"]`)?.getBoundingClientRect().top ?? 0 }]),
        );
        armed.current = { before, until: Date.now() + ARMED_MS };
      }),
    [],
  );

  useLayoutEffect(() => {
    const held = armed.current;
    if (!held || Date.now() > held.until) return;
    let found = false;
    for (const doc of docs) {
      const was = held.before.get(doc.slug);
      const name = !was ? "pr-made" : was.title !== doc.title ? "pr-renamed" : was.status !== doc.status ? "pr-moved" : null;
      const row = tree.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(doc.slug)}"]`);
      if (row && was?.top) glideFrom(row, was.top);
      if (!name) continue;
      found = true;
      if (!row) continue;
      showFor(row, name, MARK_MS);
      if (name === "pr-made") row.scrollIntoView({ block: "nearest" });
    }
    if (found) armed.current = null;
  }, [docs]);

  return tree;
}
