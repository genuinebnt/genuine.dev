"use client";

import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { EditorContent, useEditorState } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { adminMetadata, postTags } from "../../lib/metadata";
import { topicColor } from "../../lib/topic";
import { aiSuggestion } from "./extensions/aiSuggestion";
import { AI_ACTIONS, type AiAction } from "./FormatStrip";
import { ComposeCard } from "./ComposeCard";
import { SelectionTooltip } from "./SelectionTooltip";
import { continueWriting, draftTags, fieldId, requestRewrite } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";

/** Grows a textarea to its content, so the title and dek wrap like the page they become. */
function fit(element: HTMLTextAreaElement | null) {
  if (!element) return;
  element.style.height = "auto";
  element.style.height = `${element.scrollHeight}px`;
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
  const { fields, setField, topics, docs, dispatchLayout } = session;
  const [adding, setAdding] = useState(false);
  const [suggested, setSuggested] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const tags = fields.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  const topic = topics.find((t) => t.key === fields.topic);
  const openField = (field: Parameters<typeof fieldId>[0]) => {
    dispatchLayout({ type: "openRight", tab: "document" });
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
    <div className="ed-meta">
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
        <button type="button" className="k-chip sm on" style={{ "--c": "var(--vio)" } as CSSProperties} onClick={() => dispatchLayout({ type: "openRight", tab: "document" })}>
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
        <input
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

/** The AI rewrite card under the paragraph it changes: accept, retry, or ask for another kind. */
function RewriteCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, aiModel } = session;
  const rewrite = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrite : null) });
  const [top, setTop] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [tweak, setTweak] = useState("");

  useLayoutEffect(() => {
    if (!rewrite || !editor || !column) return setTop(null);
    const view = editor.view;
    const $from = view.state.doc.resolve(rewrite.from);
    const block = view.nodeDOM($from.before(1));
    if (!(block instanceof HTMLElement)) return setTop(null);
    setTop(block.getBoundingClientRect().bottom - column.getBoundingClientRect().top + 8);
  }, [rewrite, editor, column]);

  if (!editor || !rewrite || top === null) return null;
  const current = AI_ACTIONS.find((action) => action === rewrite.request?.kind) ?? AI_ACTIONS.find((action) => rewrite.action.startsWith(action)) ?? "Rewrite";
  const again = (action: AiAction, tweaks: string[] = []) => {
    setBusy(true);
    requestRewrite(session, action, rewrite.from, rewrite.to, tweaks)
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };
  const tweakIt = () => {
    const asked = tweak.trim();
    if (!asked) return;
    setTweak("");
    again(current, [...(rewrite.request?.tweaks ?? []), asked]);
  };

  return (
    <div className="ed-aicard k-ai-card" style={{ top, left: 0 }}>
      <div className="h">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        {rewrite.action}
        <span className="sp" />
        {aiModel && (
          <span className="cap" style={{ letterSpacing: 0, textTransform: "none" }}>
            {aiModel}
          </span>
        )}
      </div>
      <div className="k-ai-acts">
        <button type="button" className="go" onClick={() => editor.chain().focus().acceptRewrite().run()}>
          Accept <kbd>⌘↵</kbd>
        </button>
        <button type="button" disabled={busy} onClick={() => again(current)}>
          {busy ? "Asking…" : "Try again"}
        </button>
        {AI_ACTIONS.filter((action) => action !== current && action !== "Shorten").map((action) => (
          <button key={action} type="button" disabled={busy} onClick={() => again(action)}>
            {action}
          </button>
        ))}
        <button type="button" onClick={() => editor.chain().focus().dismissSuggestion().run()}>
          Reject
        </button>
      </div>
      <div className="tw">
        <input
          value={tweak}
          disabled={busy}
          onChange={(event) => setTweak(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              tweakIt();
            }
          }}
          placeholder="Tweak it: shorter, plainer, add an example"
          aria-label="Tweak this block"
        />
        <button type="button" disabled={busy || !tweak.trim()} onClick={tweakIt}>
          Tweak
        </button>
      </div>
    </div>
  );
}

/** Accept or replace ghost text, under the line it continues. */
function GhostActions({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor } = session;
  const ghost = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).ghost : null) });
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!ghost || !editor || !column) return setTop(null);
    const block = editor.view.nodeDOM(editor.view.state.doc.resolve(ghost.pos).before(1));
    setTop(block instanceof HTMLElement ? block.getBoundingClientRect().bottom - column.getBoundingClientRect().top + 2 : null);
  }, [ghost, editor, column]);
  if (!editor || !ghost || top === null) return null;
  return (
    <div className="k-ai-acts" style={{ position: "absolute", top, left: 0, zIndex: 5 }}>
      <button type="button" className="go" onClick={() => editor.chain().focus().acceptGhost().run()}>
        Accept · Tab
      </button>
      <button type="button" onClick={() => void continueWriting(session).catch(session.aiFailed)}>
        Next suggestion · ⌥]
      </button>
    </div>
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
  // The table grows as rows go in; its size moves the buttons.
  const rows = useEditorState({ editor, selector: ({ editor: e }) => (e && tablePos !== null ? e.state.doc.nodeAt(tablePos)?.childCount ?? 0 : 0) });
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (tablePos === null || !editor || !column) return setTop(null);
    const dom = editor.view.nodeDOM(tablePos);
    setTop(dom instanceof HTMLElement ? dom.getBoundingClientRect().bottom - column.getBoundingClientRect().top : null);
  }, [tablePos, editor, column, rows]);
  if (!editor || tablePos === null || top === null) return null;
  return (
    <div className="ed-tbl-acts" style={{ position: "absolute", top, left: 0, zIndex: 4 }}>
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
  const { editor, fields, setField, dispatchLayout } = session;
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  const dek = useRef<HTMLTextAreaElement>(null);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const titleRef = useCallback((element: HTMLTextAreaElement | null) => fit(element), []);

  useLayoutEffect(() => fit(dek.current), [fields.summary]);

  const onMove = (event: React.MouseEvent) => {
    if (!column || (event.target as Element).closest?.(".ed-gut")) return;
    const block = blockAt(session, event.target, column);
    if (block && (block.index !== hovered?.index || block.top !== hovered?.top)) setHovered(block);
  };

  const addBelow = () => {
    if (!editor || !hovered) return;
    const node = editor.state.doc.child(hovered.index);
    const at = hovered.pos + node.nodeSize;
    editor.chain().insertContentAt(at, { type: "paragraph" }).setTextSelection(at + 1).insertContent("/").focus().run();
  };

  const selectBlock = () => {
    if (!editor || !hovered) return;
    editor.chain().focus().setNodeSelection(hovered.pos).run();
    dispatchLayout({ type: "openRight", tab: "block" });
  };

  const startDrag = (event: React.DragEvent) => {
    if (!editor || !hovered) return;
    const view = editor.view;
    const selection = NodeSelection.create(view.state.doc, hovered.pos);
    view.dispatch(view.state.tr.setSelection(selection));
    // ProseMirror's own drop handler moves `view.dragging`'s slice and deletes the original.
    view.dragging = { slice: selection.content(), move: true };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", selection.node.textContent);
    const dom = view.nodeDOM(hovered.pos);
    if (dom instanceof HTMLElement) event.dataTransfer.setDragImage(dom, 0, 0);
  };

  return (
    <div className="ed-scroll">
      <div className="ed-doc">
        <MetaChips session={session} />
        {fields.coverImage && (
          <div className="ed-cover">
            {/* An uploaded URL of unknown size: next/image can't lay it out. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fields.coverImage} alt={fields.coverAlt} />
            <button type="button" className="k-btn xs" onClick={() => setField("coverImage", null)}>
              Remove
            </button>
          </div>
        )}
        <textarea
          id={fieldId("title")}
          ref={titleRef}
          className="ed-title"
          rows={1}
          placeholder="Title"
          value={fields.title}
          onChange={(event) => {
            setField("title", event.target.value.replace(/\n/g, " "));
            fit(event.target);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              dek.current?.focus();
            }
          }}
        />
        <textarea
          ref={dek}
          className="ed-dek"
          rows={1}
          placeholder="A line under the title: the summary readers see in lists"
          aria-label="Summary"
          value={fields.summary}
          onChange={(event) => setField("summary", event.target.value.replace(/\n/g, " "))}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              editor?.commands.focus("start");
            }
          }}
        />
        <div className="px ed-px" ref={setColumn} style={{ position: "relative" }} onMouseMove={onMove} onMouseLeave={() => setHovered(null)}>
          {hovered && (
            <div className="ed-gut" style={{ top: hovered.top, left: -60 }}>
              <button type="button" aria-label="Add a block below" onClick={addBelow}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M8 3v10M3 8h10" />
                </svg>
              </button>
              <button type="button" aria-label="Drag, or click for the block's settings" draggable onDragStart={startDrag} onClick={selectBlock}>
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
          <SelectionTooltip session={session} column={column} />
          <ComposeCard session={session} column={column} />
          <RewriteCard session={session} column={column} />
          <GhostActions session={session} column={column} />
          <TableActions session={session} column={column} />
        </div>
      </div>
    </div>
  );
}
