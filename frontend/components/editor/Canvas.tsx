"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditorState } from "@tiptap/react";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import { objectPosition } from "../../lib/cover/focus";
import { holdsBlock } from "../../lib/editor/blockRange";
import { adminMetadata, postTags } from "../../lib/metadata";
import { topicColor } from "../../lib/topic";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { BlockBar } from "./BlockBar";
import { BlockMarquee } from "./BlockMarquee";
import { BlockMenu } from "./BlockMenu";
import { BlockRunBar } from "./BlockRunBar";
import { CodeWindow } from "./CodeWindow";
import { useBlockMenu } from "./useBlockMenu";
import { ComposeCard } from "./ComposeCard";
import { PickUpCard } from "./PickUpCard";
import { PromiseBar, StartEntry, StartSectionCard, StartStrip } from "./startPost/StartPost";
import { VisualCard } from "./VisualCard";
import { RewriteCards } from "./RewriteCards";
import { WaitingLines } from "./WaitingLines";
import { SelectionTooltip } from "./SelectionTooltip";
import { SuggestCard } from "./SuggestCard";
import { ImageAssistCard } from "./ImageAssistCard";
import { KeyHint } from "../KeyHint";
import { continueWriting, draftTags, fieldId } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";
import { useSetField } from "./useSetField";

/** Whether an arrow key in this field has no line left to go to, so it goes on to the next field. */
function atEdge(field: HTMLTextAreaElement, direction: "up" | "down"): boolean {
  if (field.selectionStart !== field.selectionEnd) return false;
  const oneLine = field.clientHeight < 2 * parseFloat(getComputedStyle(field).lineHeight);
  return oneLine || field.selectionStart === (direction === "up" ? 0 : field.value.length);
}

type Hovered = { index: number; pos: number; top: number };

/** The top-level block under the pointer, measured against the document column. */
function blockAt(session: EditorSession, target: EventTarget | null, column: HTMLElement): Hovered | null {
  const view = session.editor?.view;
  if (!view || !(target instanceof Element)) return null;
  let element: Element | null = target;
  while (element && element.parentElement !== view.dom) element = element.parentElement;
  if (!element) return null;
  const { doc } = view.state;
  let inside: number;
  try {
    inside = view.posAtDOM(element, 0);
  } catch {
    return null;
  }
  const index = doc.resolve(Math.min(inside, doc.content.size)).index(0);
  if (index >= doc.childCount) return null;
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  const top = element.getBoundingClientRect().top - column.getBoundingClientRect().top;
  return { index, pos, top };
}

/** Meta chips above the title: topic, series, tags, and the ✦ and + shortcuts (Editor board `.ed-meta`). */
function MetaChips({ session }: { session: EditorSession }) {
  const { fields, topics, docs } = session;
  const setField = useSetField();
  const [adding, setAdding] = useState(false);
  const [suggested, setSuggested] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const tags = fields.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  const topic = topics.find((t) => t.key === fields.topic);
  const openField = (field: Parameters<typeof fieldId>[0]) => {
    runAction("editor.openPanel", { panel: "document" });
    window.setTimeout(() => document.getElementById(fieldId(field))?.focus(), 0);
  };
  const addTag = (tag: string) => {
    const clean = tag.replace(/^#/, "").trim();
    if (clean && !tags.some((t) => t.toLowerCase() === clean.toLowerCase())) setField("tags", [...tags, clean].join(", "));
  };
  const suggest = () => {
    if (suggested?.length) {
      suggested.forEach(addTag);
      setSuggested(null);
      return;
    }
    setBusy(true);
    const known = [...new Set(docs.flatMap((doc) => postTags(adminMetadata(doc))))];
    draftTags(session, known)
      .then(setSuggested)
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };

  return (
    <div className="ed-meta" data-cloud="">
      <button type="button" className={`k-chip sm${fields.topic ? " on" : ""}`} style={{ "--c": fields.topic ? topicColor(fields.topic) : undefined } as CSSProperties} onClick={() => openField("topic")}>
        {fields.topic ? (
          <>
            <span className="dot" />
            {topic?.label ?? fields.topic}
          </>
        ) : (
          "+ topic"
        )}
      </button>
      {fields.kind === "post" && fields.seriesName && (
        <button type="button" className="k-chip sm on" style={{ "--c": "var(--vio)" } as CSSProperties} onClick={() => void runAction("editor.openPanel", { panel: "document" })}>
          {fields.seriesName} · part {fields.seriesPart}
        </button>
      )}
      {tags.map((tag) => (
        <span key={tag} className="k-chip sm">
          #{tag}
          <button type="button" className="x" aria-label={`Remove #${tag}`} onClick={() => setField("tags", tags.filter((t) => t !== tag).join(", "))}>
            ×
          </button>
        </span>
      ))}
      {adding ? (
        <input {...fieldProps("slug")}
          className="ed-tag"
          autoFocus
          aria-label="New tag"
          placeholder="#tag"
          onBlur={(event) => {
            addTag(event.target.value);
            setAdding(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              addTag(event.currentTarget.value);
              event.currentTarget.value = "";
            } else if (event.key === "Escape") {
              setAdding(false);
            }
          }}
        />
      ) : (
        <button type="button" className="ed-add" onClick={() => setAdding(true)}>
          + tag
        </button>
      )}
      <button type="button" className="ed-add ai" disabled={busy} onClick={suggest}>
        {busy ? "✦ thinking…" : suggested?.length ? `✦ add ${suggested.map((tag) => `#${tag}`).join(" ")}` : "✦ suggest tags"}
      </button>
      {!fields.coverImage && (
        <button type="button" className="ed-add" onClick={() => openField("cover")}>
          + cover
        </button>
      )}
    </div>
  );
}

/** Accept or replace ghost text, in the slot the editor leaves after the line it continues so the next block moves down. */
function GhostActions({ session }: { session: EditorSession }) {
  const { editor } = session;
  const ghost = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).ghost : null) });
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setSlot(ghost && editor ? editor.view.dom.querySelector<HTMLElement>("[data-ai-ghost]") : null);
  }, [ghost, editor]);
  if (!editor || !ghost || !slot) return null;
  return createPortal(
    <div className="k-ai-acts">
      <button type="button" className="go" onClick={() => editor.chain().focus().acceptGhost().run()}>
        Accept <KeyHint as="span">· Tab</KeyHint>
      </button>
      <button type="button" onClick={() => void continueWriting(session).catch(session.aiFailed)}>
        Next suggestion <KeyHint as="span">· ⌥]</KeyHint>
      </button>
    </div>,
    slot,
  );
}

/** Row and column buttons under the table the cursor is in (EditorParts, "Table · handles"). */
function TableActions({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor } = session;
  const tablePos = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e || !e.isActive("table")) return null;
      const $from = e.state.selection.$from;
      for (let depth = $from.depth; depth > 0; depth -= 1) if ($from.node(depth).type.name === "table") return $from.before(depth);
      return null;
    },
  });
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const table = tablePos === null ? null : editor?.view.nodeDOM(tablePos);
    if (!column || !(table instanceof HTMLElement)) return setAt(null);
    const place = () => {
      const frame = table.getBoundingClientRect();
      const origin = column.getBoundingClientRect();
      setAt({ top: frame.bottom - origin.top, left: frame.left - origin.left });
    };
    place();
    // A line that wraps, a new row or a block above that grows moves the table's end without moving the cursor's table.
    const moved = new ResizeObserver(place);
    moved.observe(table);
    moved.observe(column);
    return () => moved.disconnect();
  }, [tablePos, editor, column]);
  if (!editor || tablePos === null || at === null) return null;
  return (
    <div className="ed-tbl-acts" style={{ position: "absolute", ...at, zIndex: 4 }}>
      <button className="ed-add" type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>
        + row
      </button>
      <button className="ed-add" type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>
        + column
      </button>
      <button className="ed-add" type="button" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>
        Header row
      </button>
    </div>
  );
}

/**
 * The page being written: meta chips, title and dek, the body, and what floats over it (the
 * block gutter, AI suggestions, table actions). Laid out in `.px` so it reads as the post will.
 */
export function Canvas({ session }: { session: EditorSession }) {
  const { editor, fields } = session;
  const setField = useSetField();
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const dek = useRef<HTMLTextAreaElement>(null);
  const [hovered, setHovered] = useState<Hovered | null>(null);

  // The gutter holds a place in the document; an edit can move that block or take it away.
  useEffect(() => {
    if (!editor) return;
    const forget = () => setHovered(null);
    editor.on("update", forget);
    return () => {
      editor.off("update", forget);
    };
  }, [editor]);

  const blockPosAt = useCallback((target: EventTarget | null) => (column ? (blockAt(session, target, column)?.pos ?? null) : null), [session, column]);
  const { menu, openAt, close, onContextMenu } = useBlockMenu(editor, column, blockPosAt);

  const onMove = (event: React.MouseEvent) => {
    // The handle stays on the block whose menu is open.
    if (!column || menu || (event.target as Element).closest?.(".ed-gut")) return;
    const block = blockAt(session, event.target, column);
    if (block && (block.index !== hovered?.index || block.top !== hovered?.top)) setHovered(block);
  };

  const addBelow = () => {
    if (hovered) runAction("editor.insertBlockBelow", { pos: hovered.pos });
  };

  const openFromHandle = (event: React.MouseEvent) => {
    event.preventDefault();
    if (!hovered) return;
    if (menu?.pos === hovered.pos) close();
    else openAt(hovered.pos, event.currentTarget as HTMLElement);
  };

  /** ↑ on the first line of the body goes up to the summary, as the page reads. */
  const onBodyKey = (event: React.KeyboardEvent) => {
    // An open menu, or anything else in the text that used the key, has already said so.
    if (event.key !== "ArrowUp" || event.defaultPrevented || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
    if (!editor || event.target !== editor.view.dom) return;
    const { selection, doc } = editor.state;
    const onFirstLine = selection instanceof TextSelection && selection.empty && selection.$from.sameParent(Selection.atStart(doc).$from) && editor.view.endOfTextblock("up");
    if (!onFirstLine) return;
    event.preventDefault();
    dek.current?.focus();
  };

  const startDrag = (event: React.DragEvent) => {
    if (!editor || !hovered) return;
    const view = editor.view;
    // The handle of a selected block carries all the blocks selected with it.
    const together = holdsBlock(view.state.selection, hovered.pos);
    const selection = together ? view.state.selection : NodeSelection.create(view.state.doc, hovered.pos);
    if (!together) view.dispatch(view.state.tr.setSelection(selection));
    // ProseMirror's own drop handler moves `view.dragging`'s slice and deletes the original.
    view.dragging = { slice: selection.content(), move: true };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", view.state.doc.textBetween(selection.from, selection.to, "\n\n"));
    const dom = view.nodeDOM(hovered.pos);
    if (dom instanceof HTMLElement) event.dataTransfer.setDragImage(dom, 0, 0);
  };

  return (
    <div className="ed-scroll">
      <div className="ed-doc" ref={setPage}>
        <MetaChips session={session} />
        {fields.coverImage && (
          <div className="ed-cover">
            {/* An uploaded URL of unknown size: next/image can't lay it out. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fields.coverImage} alt={fields.coverAlt} style={{ objectPosition: objectPosition(fields.coverFocus) }} />
            <button type="button" className="k-btn xs" onClick={() => { setField("coverImage", null); setField("coverFocus", null); }}>
              Remove
            </button>
          </div>
        )}
        <textarea {...areaProps("text")}
          ref={title}
          id={fieldId("title")}
          className="ed-title"
          rows={1}
          placeholder="Title"
          aria-label="Title"
          value={fields.title}
          onChange={(event) => setField("title", event.target.value.replace(/\n/g, " "))}
          onKeyDown={(event) => {
            if (event.key === "Enter" || (event.key === "ArrowDown" && atEdge(event.currentTarget, "down"))) {
              event.preventDefault();
              dek.current?.focus();
            }
          }}
        />
        <textarea {...areaProps("text")}
          ref={dek}
          className="ed-dek"
          rows={1}
          placeholder="A line under the title: the summary readers see in lists"
          aria-label="Summary"
          value={fields.summary}
          onChange={(event) => setField("summary", event.target.value.replace(/\n/g, " "))}
          onKeyDown={(event) => {
            if (event.key === "Enter" || (event.key === "ArrowDown" && atEdge(event.currentTarget, "down"))) {
              event.preventDefault();
              editor?.commands.focus("start");
            } else if (event.key === "ArrowUp" && atEdge(event.currentTarget, "up")) {
              event.preventDefault();
              title.current?.focus();
            }
          }}
        />
        <PickUpCard session={session} />
        <StartStrip session={session} />
        <PromiseBar session={session} />
        <StartEntry session={session} />
        <div className="px ed-px" ref={setColumn} style={{ position: "relative" }} onKeyDown={onBodyKey} onMouseMove={onMove} onMouseLeave={() => !menu && setHovered(null)} onContextMenu={onContextMenu}>
          {hovered && (
            <div className="ed-gut" style={{ top: hovered.top, left: -60 }}>
              <button type="button" aria-label="Add a block below" data-tip="Add a block below" onClick={addBelow}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 3v10M3 8h10" />
                </svg>
              </button>
              <button type="button" aria-label="Drag or open block menu" aria-haspopup="menu" aria-expanded={menu !== null} data-tip="Drag to move · click for menu" draggable onDragStart={startDrag} onClick={openFromHandle} onContextMenu={openFromHandle}>
                <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <circle cx="6" cy="4" r="1.2" />
                  <circle cx="10" cy="4" r="1.2" />
                  <circle cx="6" cy="8" r="1.2" />
                  <circle cx="10" cy="8" r="1.2" />
                  <circle cx="6" cy="12" r="1.2" />
                  <circle cx="10" cy="12" r="1.2" />
                </svg>
              </button>
            </div>
          )}
          <EditorContent editor={editor} />
          {menu ? (
            <BlockMenu session={session} at={menu} onClose={close} />
          ) : (
            <>
              <BlockBar session={session} column={column} />
              <SelectionTooltip session={session} column={column} />
            </>
          )}
          <ComposeCard session={session} column={column} />
          <StartSectionCard session={session} column={column} />
          <VisualCard session={session} column={column} />
          <SuggestCard session={session} column={column} />
          <ImageAssistCard session={session} column={column} />
          <RewriteCards session={session} />
          <WaitingLines session={session} />
          <GhostActions session={session} />
          <TableActions session={session} column={column} />
          <CodeWindow session={session} />
        </div>
        <BlockMarquee editor={editor} page={page} />
      </div>
      <BlockRunBar session={session} />
    </div>
  );
}
