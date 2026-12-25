"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useEditorState } from "@tiptap/react";
import { runAction } from "../../lib/actions/registry";
import { sectionsOf, type PurposeSection } from "../../lib/editor/purposes";
import { currentEntry, dropSlots, neighbourSlot, outlineOf, sectionAt, type OutlineEntry } from "../../lib/editor/outline";
import { plural } from "../../lib/plural";
import EmptyState from "../ui/EmptyState";
import { PromiseLine, PurposeLine, PurposeMark } from "./PurposeLines";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { walkTree } from "./panelTree";
import type { EditorSession } from "./useEditorSession";
import type { PurposeCheck } from "./usePurposeCheck";
import { KeyWords } from "../KeyHint";

/** How long a finger rests on a heading before it lifts (the grip lifts at once). */
const LONG_PRESS_MS = 350;
/** A finger that moves this far before then is scrolling, not dragging. */
const SCROLL_SLOP_PX = 8;

/** Remembers that the author put the purpose lines away. */
const LINES_STORAGE_KEY = "editor-outline-lines";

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
 * Outline: the promise of the post and what each section is for (EditorRoom board, section 4), or with the lines put away every
 * block, headings at the edge. Dragging a heading by its grip, or pressing ⌥↑ and ⌥↓ on it, moves its whole section (its
 * paragraphs, code and figures, and the headings beneath it) in one undoable step.
 */
export function Outline({ session, check }: { session: EditorSession; check: PurposeCheck }) {
  const { editor } = session;
  const outline = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return { entries: [] as OutlineEntry[], current: -1, changing: [] as number[], sections: [] as PurposeSection[] };
      const entries = outlineOf(e.state.doc);
      // A change waiting in a block belongs to the heading that opens its section.
      const changing = new Set<number>();
      for (const rewrite of aiSuggestion(e.state).rewrites) {
        const heading = entries.filter((entry) => entry.heading && entry.pos <= rewrite.from).at(-1);
        if (heading) changing.add(heading.pos);
      }
      return { entries, current: currentEntry(entries, e.state.selection.from)?.pos ?? -1, changing: [...changing], sections: sectionsOf(e.state.doc) };
    },
  });
  const [lines, setLines] = useState(true);
  useEffect(() => {
    try {
      setLines(localStorage.getItem(LINES_STORAGE_KEY) !== "off");
    } catch {
      // Storage blocked: the lines show.
    }
  }, []);
  const showLines = (on: boolean) => {
    setLines(on);
    try {
      localStorage.setItem(LINES_STORAGE_KEY, on ? "on" : "off");
    } catch {
      // Storage blocked: the choice holds for this visit only.
    }
  };
  /** The heading whose line is being written, or the promise. */
  const [editing, setEditing] = useState<number | "promise" | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const dragged = useRef(false);
  const abort = useRef<(() => void) | null>(null);
  useEffect(() => () => abort.current?.(), []);

  if (!outline) return null;
  // The Markdown view holds the text now, so the headings here cannot be written to.
  const locked = session.layout.view === "markdown";
  const promise = lines && (
    <PromiseLine session={session} check={check} locked={locked} on={editing === "promise"} onEdit={() => setEditing("promise")} onNext={() => setEditing(outline.sections[0]?.pos ?? null)} onClose={() => setEditing(null)} />
  );
  if (outline.entries.length === 0 || (lines && outline.sections.length === 0))
    return (
      <div className="ed-ol">
        {promise}
        <EmptyState title="No headings yet" query="headings" text="Type ## to add one." />
      </div>
    );
  const minLevel = Math.min(...outline.entries.filter((entry) => entry.heading).map((entry) => entry.level), 6);
  const currentSection = outline.sections.filter((section) => section.pos <= outline.current).at(-1)?.pos;
  const labelOf = (pos: number) => outline.entries.find((entry) => entry.pos === pos)?.label ?? "section";

  const move = (pos: number, slot: number) => {
    if (!editor) return;
    const before = labelOf(slot);
    const toEnd = slot >= editor.state.doc.content.size;
    const moved = runAction("editor.moveSection", { from: pos, slot });
    if (!moved.ok) return;
    setAnnouncement(`Moved “${labelOf(pos)}” ${toEnd ? "to the end" : `above “${before}”`}`);
    return (moved.content as { landed: number }).landed;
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

  const row = (entry: OutlineEntry, mark?: ReactNode) => {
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
        onClick={() => !dragged.current && runAction("editor.goTo", { pos: entry.pos })}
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
        {!lines && <span className="k">{entry.code}</span>}
        <span className="t">{entry.label || "…"}</span>
        {dragging ? (
          <span className="b">{drag.blocks > 0 ? `↕ +${plural(drag.blocks, "block")}` : "↕ moving"}</span>
        ) : outline.changing.includes(entry.pos) ? (
          <ChangingRing />
        ) : (
          (mark ?? (entry.detail && (
            <span className="b" style={entry.problem ? { color: "var(--bad)" } : undefined}>
              {entry.detail}
            </span>
          )))
        )}
      </button>
    );
  };

  const { report, asking } = check;
  const cannotCompare = !session.aiModel ? (session.aiReason ?? "The assistant is off") : session.aiSelectionOnly ? "“Send only the selected block” is on in Settings → AI" : null;
  return (
    <div className={`tree ed-ol${lines ? " lines" : ""}${drag ? " dragging" : ""}`} ref={listRef} onKeyDown={walkTree}>
      {promise}
      {!lines && outline.entries.map((entry) => row(entry))}
      {lines &&
        outline.sections.map((section, index) => {
          const entry = outline.entries.find((candidate) => candidate.pos === section.pos);
          if (!entry) return null;
          const verdict = section.line ? (report?.lines.get(section.line) ?? null) : null;
          const suggested = section.line ? null : (report?.suggested.get(section.heading) ?? null);
          return (
            <div key={section.pos} className={`ed-sec${section.level > minLevel ? " sub" : ""}${section.pos === currentSection ? " on" : ""}`}>
              {row(entry, <PurposeMark verdict={verdict} suggested={suggested} />)}
              <PurposeLine
                session={session}
                check={check}
                section={section}
                verdict={verdict}
                suggested={suggested}
                locked={locked}
                on={editing === section.pos}
                onEdit={() => setEditing(section.pos)}
                onNext={() => setEditing(outline.sections[index + 1]?.pos ?? null)}
                onClose={() => setEditing((current) => (current === section.pos ? null : current))}
              />
            </div>
          );
        })}
      {drag?.top != null && <div className="ed-ol-drop" style={{ top: drag.top }} aria-hidden="true" />}
      <div className="k-ai-acts">
        {!lines && (
          <button type="button" onClick={() => showLines(true)}>
            Show what each section is for
          </button>
        )}
        {lines && !report && (
          <button type="button" onClick={() => showLines(false)}>
            Hide the lines
          </button>
        )}
        {lines && (
          <button type="button" className={report ? undefined : "vio"} disabled={cannotCompare !== null || locked} data-tip={cannotCompare ?? undefined} onClick={() => (asking ? check.stop() : void check.compare())}>
            {asking ? "Comparing… Stop" : report ? "Compare again" : "✦ Compare with the draft"}
          </button>
        )}
        {lines && report && (
          <button type="button" onClick={check.clear}>
            Clear marks
          </button>
        )}
      </div>
      <p className="ed-ol-hint">
        <KeyWords>drag a heading = move its section · ⌥↑ ⌥↓ · ✦ ring: being changed</KeyWords>
      </p>
      <span className="k-sk-live" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
