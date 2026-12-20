"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useEditorState } from "@tiptap/react";
import { currentEntry, dropSlots, moveSection, neighbourSlot, outlineOf, sectionAt, type OutlineEntry } from "../../lib/editor/outline";
import EmptyState from "../ui/EmptyState";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { jumpTo, walkTree } from "./panelTree";
import type { EditorSession } from "./useEditorSession";

/** How long a finger rests on a heading before it lifts (the grip lifts at once). */
const LONG_PRESS_MS = 350;
/** A finger that moves this far before then is scrolling, not dragging. */
const SCROLL_SLOP_PX = 8;

/** `top` is the drop line's place in the list, in pixels; null while the section would land where it is. */
type Drag = { pos: number; dy: number; slot: number | null; top: number | null; blocks: number };

/** The ring on a heading whose section the assistant has a change waiting in (Refresh30, M306). */
function ChangingRing() {
  return (
    <svg className="ring" width="16" height="16" fill="none" role="img" aria-label="The assistant has a change here">
      <circle cx="8" cy="8" r="6" stroke="var(--line2)" strokeWidth="2.5" />
      <circle cx="8" cy="8" r="6" stroke="var(--vio)" strokeWidth="2.5" strokeDasharray="38" strokeDashoffset="20" transform="rotate(-90 8 8)" />
    </svg>
  );
}

/**
 * Outline: every block, headings at the edge with a grip. Dragging a heading, or pressing ⌥↑ and ⌥↓ on it,
 * moves its whole section (its paragraphs, code and figures, and the headings beneath it) in one undoable step.
 */
export function Outline({ session }: { session: EditorSession }) {
  const { editor } = session;
  const outline = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return { entries: [] as OutlineEntry[], current: -1, changing: [] as number[] };
      const entries = outlineOf(e.state.doc);
      // A change waiting in a block belongs to the heading that opens its section.
      const changing = new Set<number>();
      for (const rewrite of aiSuggestion(e.state).rewrites) {
        const heading = entries.filter((entry) => entry.heading && entry.pos <= rewrite.from).at(-1);
        if (heading) changing.add(heading.pos);
      }
      return { entries, current: currentEntry(entries, e.state.selection.from)?.pos ?? -1, changing: [...changing] };
    },
  });
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const dragged = useRef(false);
  const abort = useRef<(() => void) | null>(null);
  useEffect(() => () => abort.current?.(), []);

  if (!outline || outline.entries.length === 0) return <EmptyState title="No headings yet" text="Type ## to add one." />;
  const minLevel = Math.min(...outline.entries.filter((entry) => entry.heading).map((entry) => entry.level), 6);
  const labelOf = (pos: number) => outline.entries.find((entry) => entry.pos === pos)?.label ?? "section";

  const move = (pos: number, slot: number) => {
    if (!editor) return;
    const section = sectionAt(editor.state.doc, pos);
    if (!section) return;
    const before = labelOf(slot);
    editor.view.dispatch(moveSection(editor.state.tr, section, slot).scrollIntoView());
    setAnnouncement(`Moved “${labelOf(pos)}” ${slot >= editor.state.doc.content.size ? "to the end" : `above “${before}”`}`);
    return slot > section.to ? slot - (section.to - section.from) : slot;
  };

  /** Where the pointer is, as the slot it would drop into: the nearest line between rows that a heading starts or the list ends on. */
  const slotAt = (clientY: number, section: { from: number; to: number }, slots: number[]) => {
    const list = listRef.current;
    if (!list) return { slot: null, top: null };
    const rows = [...list.querySelectorAll<HTMLElement>("[data-pos]")];
    let best: { slot: number; edge: number } | null = null;
    for (const slot of slots) {
      const row = rows.find((candidate) => Number(candidate.dataset.pos) === slot);
      const edge = row ? row.getBoundingClientRect().top : (rows.at(-1)?.getBoundingClientRect().bottom ?? 0);
      if (!best || Math.abs(clientY - edge) < Math.abs(clientY - best.edge)) best = { slot, edge };
    }
    // Dropping a section on its own edges leaves it where it is.
    if (!best || (best.slot >= section.from && best.slot <= section.to)) return { slot: null, top: null };
    return { slot: best.slot, top: best.edge - list.getBoundingClientRect().top - 1 };
  };

  const startDrag = (event: ReactPointerEvent<HTMLElement>, entry: OutlineEntry) => {
    if (!editor) return;
    const section = sectionAt(editor.state.doc, entry.pos);
    if (!section) return;
    const slots = dropSlots(editor.state.doc, section);
    const startY = event.clientY;
    const touch = event.pointerType === "touch";
    let lifted = !touch;
    let latest: Drag = { pos: entry.pos, dy: 0, slot: null, top: null, blocks: section.blocks - 1 };
    let hold = 0;
    const lift = () => {
      lifted = true;
      dragged.current = true;
      setDrag(latest);
    };
    const preventScroll = (touchEvent: TouchEvent) => lifted && touchEvent.preventDefault();
    const onMove = (moved: PointerEvent) => {
      if (!lifted) {
        if (Math.abs(moved.clientY - startY) > SCROLL_SLOP_PX) finish(false);
        return;
      }
      latest = { ...latest, dy: moved.clientY - startY, ...slotAt(moved.clientY, section, slots) };
      dragged.current = true;
      setDrag(latest);
    };
    const onKey = (key: KeyboardEvent) => key.key === "Escape" && finish(false);
    const finish = (drop: boolean) => {
      window.clearTimeout(hold);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", preventScroll);
      window.removeEventListener("keydown", onKey);
      abort.current = null;
      setDrag(null);
      if (drop && lifted && latest.slot !== null) move(entry.pos, latest.slot);
      // The click that ends a drag is not a jump to the heading.
      window.setTimeout(() => (dragged.current = false), 0);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", preventScroll, { passive: false });
    window.addEventListener("keydown", onKey);
    abort.current = () => finish(false);
    if (touch) hold = window.setTimeout(lift, LONG_PRESS_MS);
    else lift();
  };

  const onRowKey = (event: ReactKeyboardEvent<HTMLElement>, entry: OutlineEntry) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown") || !editor) return;
    event.preventDefault();
    event.stopPropagation();
    const section = sectionAt(editor.state.doc, entry.pos);
    const slot = section && neighbourSlot(editor.state.doc, section, event.key === "ArrowUp" ? "up" : "down");
    if (slot === null || slot === undefined) return;
    const landed = move(entry.pos, slot);
    window.requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-pos="${landed}"]`)?.focus());
  };

  return (
    <div className={`tree ed-ol${drag ? " dragging" : ""}`} ref={listRef} onKeyDown={walkTree}>
      {outline.entries.map((entry) => {
        const dragging = drag?.pos === entry.pos;
        const cls = `it${entry.heading ? ` hd${entry.level > minLevel ? " sub" : ""}` : " ind1"}${entry.pos === outline.current ? " on" : ""}${dragging ? " drag" : ""}`;
        return (
          <button
            key={entry.pos}
            type="button"
            className={cls}
            data-pos={entry.pos}
            data-tile={entry.heading ? "editor-outline-heading" : undefined}
            style={dragging ? { transform: `translate(8px, ${drag.dy}px) rotate(-1deg)` } : undefined}
            onClick={() => !dragged.current && jumpTo(session, entry.pos)}
            onKeyDown={entry.heading ? (event) => onRowKey(event, entry) : undefined}
            onPointerDown={entry.heading && !dragging ? (event) => event.pointerType === "touch" && event.button === 0 && startDrag(event, entry) : undefined}
          >
            {entry.heading && (
              <span
                className="g"
                aria-hidden="true"
                data-tip="Drag to move this section"
                onPointerDown={(event) => {
                  if (event.pointerType === "touch" || event.button !== 0) return;
                  event.preventDefault();
                  startDrag(event, entry);
                }}
              >
                ⋮⋮
              </span>
            )}
            <span className="k">{entry.code}</span>
            <span className="t">{entry.label || "…"}</span>
            {dragging ? (
              <span className="b">{drag.blocks > 0 ? `↕ +${drag.blocks} block${drag.blocks === 1 ? "" : "s"}` : "↕ moving"}</span>
            ) : outline.changing.includes(entry.pos) ? (
              <ChangingRing />
            ) : (
              entry.detail && (
                <span className="b" style={entry.problem ? { color: "var(--bad)" } : undefined}>
                  {entry.detail}
                </span>
              )
            )}
          </button>
        );
      })}
      {drag?.top != null && <div className="ed-ol-drop" style={{ top: drag.top }} aria-hidden="true" />}
      <p className="ed-ol-hint">drag a heading = move its section · ⌥↑ ⌥↓ · ✦ ring: being changed</p>
      <span className="k-sk-live" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
