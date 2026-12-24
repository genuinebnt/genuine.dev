"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { adminOpenDoc, adminRevisions } from "../../lib/admin/client";
import { tellPresence } from "../../lib/agent/presence/bus";
import type { EditDoc } from "../../lib/admin/types";
import { resolveElsewhere, type Parts } from "../../lib/editor/elsewhereResolve";
import type { SavedElsewhere } from "../../lib/editor/elsewhere";

/** What the editor does with the server's text: the parts that changed, the document it came from, and how to put the editor back. */
export type ElsewhereTake = {
  kind: "refresh" | "merged";
  parts: Parts;
  doc: EditDoc;
  /** How many paragraphs of theirs came in. */
  taken: number;
  /** Whose save it was, for the notice. */
  by: "the assistant" | "another device";
};

/**
 * When the server holds a save this editor never saw, settle it without asking where that is safe: take the server's text in
 * when nothing was typed since, merge it when the two changed different places. Only when both changed the same place does
 * `elsewhere` stay set, and the banner with Compare, Take theirs and Keep mine decides (nothing is overwritten unseen).
 */
export function useResolveElsewhere({
  slug,
  elsewhere,
  synced,
  current,
  asWritten,
  otherFieldsUnchanged,
  clean,
  take,
  markConflict,
}: {
  slug: string;
  elsewhere: SavedElsewhere | null;
  /** What the server had when the editor last loaded or saved. */
  synced: MutableRefObject<Parts>;
  current: () => Parts;
  /** Markdown the way this editor writes it, so that a text it only reads and writes back does not count as changed. */
  asWritten: (body: string) => string;
  /** Whether the server's tags, cover and other fields are what the editor holds: a merge only carries the text. */
  otherFieldsUnchanged: (doc: EditDoc) => boolean;
  /** Nothing in the editor is unsaved, fields other than the text included. */
  clean: () => boolean;
  take: (taking: ElsewhereTake) => void;
  /** Both changed the same place: the banner stays, and says whose save it was. */
  markConflict: (by: ElsewhereTake["by"]) => void;
}) {
  const working = useRef(false);
  const takeRef = useRef(take);
  const currentRef = useRef(current);
  const unchangedRef = useRef(otherFieldsUnchanged);
  const writtenRef = useRef(asWritten);
  const cleanRef = useRef(clean);
  const conflictRef = useRef(markConflict);
  useEffect(() => {
    cleanRef.current = clean;
    conflictRef.current = markConflict;
    takeRef.current = take;
    currentRef.current = current;
    unchangedRef.current = otherFieldsUnchanged;
    writtenRef.current = asWritten;
  });

  useEffect(() => {
    // Once the banner says whose save it was, the editor has already looked and left the choice to the owner.
    if (!elsewhere || elsewhere.by || working.current) return;
    working.current = true;
    void (async () => {
      try {
        const doc = await adminOpenDoc(slug);
        const theirs: Parts = { title: doc.title, summary: doc.summary ?? "", body: writtenRef.current(doc.body_markdown) };
        const base: Parts = { ...synced.current, body: writtenRef.current(synced.current.body) };
        const resolution = resolveElsewhere(base, cleanRef.current() ? base : currentRef.current(), theirs);
        const byAssistant = doc.pending?.by_assistant ?? (await adminRevisions(slug).catch(() => []))[0]?.author === "assistant";
        const by = byAssistant ? "the assistant" : "another device";
        if (resolution.kind === "conflict") {
          conflictRef.current(by);
          return;
        }
        // Unsaved edits to the tags or cover are not in the text, so the whole document is not taken in over them.
        const kind = resolution.kind === "refresh" && !cleanRef.current() ? "merged" : resolution.kind;
        // A merge puts the merged text in the editor and keeps its own tags and cover, so it must not drop another change to them.
        if (kind === "merged" && !unchangedRef.current(doc)) return;
        tellPresence({ t: "arriving", slug, by, title: resolution.parts.title, summary: resolution.parts.summary });
        takeRef.current({ kind, parts: resolution.parts, doc, taken: resolution.taken, by });
        tellPresence({ t: "arrived", slug, by });
      } catch {
        // The banner stays: the owner can still compare by hand.
      } finally {
        working.current = false;
      }
    })();
  }, [elsewhere, slug, synced]);
}
