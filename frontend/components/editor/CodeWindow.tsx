"use client";

import type { Editor } from "@tiptap/core";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../hooks/useLayer";
import type { Cursor } from "../../lib/codeProject/cursor";
import { DIAGRAM_LANGUAGE, languageFor } from "../../lib/codeProject/highlight";
import { moveFrom } from "../../lib/codeProject/popup";
import { parseRanges, toggleLines } from "../../lib/codeProject/ranges";
import { barTarget } from "../../lib/editor/blockBar";
import { codeOf, writeCode } from "../../lib/editor/blockCode";
import { describeBlock } from "../../lib/editor/blocks";
import { caretKind } from "../../lib/editor/composeTargets";
import { fencedBody, partAt, partName, placeOfPart } from "../../lib/editor/drawnParts";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { onOutsidePress } from "../../lib/outsidePress";
import { Segmented } from "../admin/settings/controls";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";
import { useFocusTrap } from "../ui/useFocusTrap";
import { AskList, type AskTarget } from "./AskList";
import { CodeArea } from "./codebase/CodeArea";
import { isDrawing } from "./extensions/drawingAsk";
import { codeWindowAt } from "./extensions/sourceView";
import { CODE_LANGUAGES } from "./nodeViews";
import { Rendered } from "./Rendered";
import { AskSheet } from "./TouchAsk";
import type { EditorSession } from "./useEditorSession";
import { usePhoneEditor } from "./usePhoneEditor";

/** The code's share of the window's width, and how far the divider takes it. */
const SPLIT = { start: 44, min: 25, max: 75, step: 4 };

/** The languages of directives whose source is mostly one other language. */
const DIRECTIVE_LANGUAGES: Record<string, string> = { mermaid: DIAGRAM_LANGUAGE, svg: "xml", "safe-svg": "xml", diagram: "xml" };

type Place = { line: number; column?: number };
type Problem = { text: string; line: number | null };

/**
 * One block's code in a window over the page (a full screen on a phone), its drawing beside it. It edits the same block
 * the page shows, so there is nothing to save and closing it loses nothing.
 */
export function CodeWindow({ session }: { session: EditorSession }) {
  const { editor } = session;
  const shown = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const pos = e ? codeWindowAt(e.state) : null;
      const node = e && pos !== null ? e.state.doc.nodeAt(pos) : null;
      return node && pos !== null ? { pos, node } : null;
    },
    equalityFn: (a, b) => a?.pos === b?.pos && a?.node === b?.node,
  });
  const root = editor && shown ? editor.view.dom.closest<HTMLElement>(".ed-ws") : null;
  if (!editor || !shown || !root) return null;
  return createPortal(<Window session={session} editor={editor} {...shown} />, root);
}

function Window({ session, editor, pos, node }: { session: EditorSession; editor: Editor; pos: number; node: Node }) {
  const phone = usePhoneEditor();
  const frame = useRef<HTMLDivElement>(null);
  const askBox = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState<"code" | "preview">("code");
  const [asking, setAsking] = useState(false);
  /** Where a phone's ask sheet goes, so that it comes up over this window. */
  const [sheets, setSheets] = useState<HTMLElement | null>(null);
  const [cursor, setCursor] = useState<Cursor>({ line: 1, col: 1, fromLine: 1, toLine: 1 });
  const [jump, setJump] = useState<Place>();
  const isCode = node.type.name === "codeBlock";
  const code = codeOf(node);
  const name = describeBlock(node).name;
  const directive = String(node.attrs.name ?? "");
  const lines = code.split("\n");

  const close = useCallback(() => {
    editor.commands.closeSource();
    editor.view.focus();
  }, [editor]);
  /** A drawing is asked about under itself, where its boxes can be tapped; anything else from a list here. */
  const drawing = isDrawing(node);
  const openAsk = useCallback(() => {
    if (!drawing) return setAsking(true);
    close();
    editor.commands.askDrawing(pos);
  }, [drawing, close, editor, pos]);
  useLayer(true, close);
  useFocusTrap(frame);

  // Grown out of the block it edits. On a touch screen the keyboard waits for a tap: up at once, it would cover half of the code.
  useLayoutEffect(() => {
    const block = editor.view.nodeDOM(pos);
    if (frame.current && block instanceof HTMLElement) void moveFrom(frame.current, block.getBoundingClientRect());
    const touch = window.matchMedia("(pointer: coarse)").matches;
    frame.current?.querySelector<HTMLElement>(touch ? ".ed-cw-done" : "textarea.cpe-ta")?.focus();
    // Only when the window opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (event.key === "Escape") {
        // A menu, a dialog or a figure opened larger goes first.
        if (event.defaultPrevented || document.querySelector(".k-menu, .ed-dialog, .lbx")) return;
        if (asking) setAsking(false);
        else close();
      } else if (event.key === "F6") {
        const text = frame.current?.querySelector<HTMLElement>("textarea.cpe-ta");
        const inText = document.activeElement === text;
        (inText ? frame.current?.querySelector<HTMLElement>(".ed-cw-h button:not(:disabled)") : text)?.focus();
      } else if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "j" && session.aiModel) openAsk();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [asking, close, openAsk, session.aiModel]);

  useEffect(() => {
    if (!asking || phone) return;
    return onOutsidePress((target) => Boolean(askBox.current?.contains(target)), () => setAsking(false));
  }, [asking, phone]);

  // Undo and Redo stay within what was done here: a change elsewhere on the page would go unseen behind the window.
  const [undoFloor] = useState(() => undoDepth(editor.state));
  const redoFloor = useRef(redoDepth(editor.state));
  const canUndo = undoDepth(editor.state) > undoFloor;
  const takeInput = useCallback((panel: HTMLDivElement | null) => panel?.querySelector("input")?.focus(), []);
  const undo = () => {
    if (undoDepth(editor.state) > undoFloor) editor.commands.undo();
  };
  const redo = () => {
    if (redoDepth(editor.state) > redoFloor.current) editor.commands.redo();
  };
  const change = (write: (tr: Transaction, block: Node) => void) => {
    redoFloor.current = 0;
    return editor.commands.command(({ tr }) => {
      const block = tr.doc.nodeAt(pos);
      if (block) write(tr, block);
      return block !== null;
    });
  };
  const setAttrs = (attrs: Record<string, unknown>) => change((tr, block) => tr.setNodeMarkup(pos, undefined, { ...block.attrs, ...attrs }));

  const target = barTarget(editor.state);
  const ask: AskTarget | null = target?.pos === pos ? { from: target.from, to: target.to, what: target.what, inCode: isCode, kind: caretKind(editor.state.doc, target.from), block: { pos } } : null;
  const askProps = ask && { session, selection: ask, onClose: () => setAsking(false), onAsked: close };

  const language = String(node.attrs.language ?? "") || "plaintext";
  const highlighted = parseRanges(String(node.attrs.highlight ?? "")) ?? [];
  const problem = useProblem(isCode ? null : code, directive);
  const goTo = (place: Place) => {
    setPane("code");
    // Taking the focus reports where the cursor was, which forgets a jump asked for before it.
    frame.current?.querySelector<HTMLElement>("textarea.cpe-ta")?.focus();
    setJump(place);
  };

  return (
    <div ref={frame} className={`ed-cw${isCode ? " solo" : ""}`} data-pane={pane} role="dialog" aria-modal="true" aria-label={`${name} code`}>
      <header className="ed-cw-h">
        <b>{name}</b>
        {session.fields.title && <small>in {session.fields.title}</small>}
        {isCode && (
          <Select
            className="cb-lang"
            mono
            ariaLabel="Language"
            value={language}
            onChange={(option) => setAttrs({ language: option === "plaintext" ? null : option })}
            options={(CODE_LANGUAGES.includes(language) ? CODE_LANGUAGES : [language, ...CODE_LANGUAGES]).map((option) => ({ value: option, label: option }))}
          />
        )}
        <span className="sp" />
        <div className="ed-cw-ask" ref={askBox}>
          <button type="button" className={`k-btn xs ghost ask${asking ? " on" : ""}`} aria-haspopup="dialog" aria-expanded={asking} disabled={!session.aiModel || !ask} data-tip={session.aiModel ? undefined : (session.aiReason ?? undefined)} onClick={() => (asking ? setAsking(false) : openAsk())}>
            ✦ Ask
          </button>
          {asking && askProps && !phone && (
            <div className="ed-askpop" role="dialog" aria-label="Ask about the block" ref={takeInput}>
              <AskList {...askProps} />
            </div>
          )}
        </div>
        <button type="button" className="k-btn xs ghost" disabled={!canUndo} onClick={undo}>
          ↩ Undo
        </button>
        <button type="button" className="k-btn xs ed-cw-done" onClick={close}>
          Done
        </button>
      </header>
      {!isCode && (
        <div className="ed-cw-panes">
          <Segmented label="Show" mono value={pane} onChange={setPane} options={[{ value: "code", label: "Code" }, { value: "preview", label: "Preview" }]} />
        </div>
      )}
      <Split alone={isCode}>
        <div className="ed-cw-code">
          <CodeArea
            code={code}
            label={`${name} code`}
            leaveHint="press F6"
            language={isCode ? languageFor("", language) : (DIRECTIVE_LANGUAGES[directive] ?? "markdown")}
            marks={{ highlight: highlighted, ins: [], del: [], lit: [[cursor.line, cursor.line]] }}
            focusLine={jump?.line}
            focusColumn={jump?.column}
            onChange={(text) => change((tr, block) => writeCode(tr, pos, block, text))}
            onCursor={(at) => {
              setCursor(at);
              setJump(undefined);
            }}
            onUndo={undo}
            onRedo={redo}
            onChord={(key) => {
              if (key === "e") close();
              return key === "e";
            }}
            onHighlight={isCode ? (from, to) => setAttrs({ highlight: toggleLines(highlighted, from, to).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(",") || null }) : undefined}
            assist={isCode && session.aiModel ? () => editor.storage.bridge.assist : undefined}
          />
        </div>
        {!isCode && <Preview source={code} drawing={directive === "mermaid"} cursor={cursor} onPick={goTo} />}
      </Split>
      <footer className="ed-cw-f">
        {problem ? (
          <button type="button" className="bad" disabled={problem.line === null} onClick={() => problem.line !== null && goTo({ line: problem.line })}>
            ● {problem.line !== null && `Line ${problem.line}: `}
            {problem.text}
          </button>
        ) : (
          !isCode && <span className="ok">● Draws without problems</span>
        )}
        <span>{lines.length === 1 ? "1 line" : `${lines.length} lines`}</span>
        <span className="sp" />
        {isCode && (
          <>
            <Switch on={node.attrs.lineNumbers !== false} onChange={(on) => setAttrs({ lineNumbers: on })}>
              Line numbers
            </Switch>
            <Switch on={Boolean(node.attrs.wrap)} onChange={(on) => setAttrs({ wrap: on })}>
              Wrap
            </Switch>
          </>
        )}
        <span className="at">
          Ln {cursor.line}, Col {cursor.col}
        </span>
      </footer>
      <div ref={setSheets} />
      {asking && askProps && phone && sheets && <AskSheet {...askProps} root={sheets} />}
    </div>
  );
}

/** What keeps the block from drawing as meant, from the renderer or, for a diagram, from Mermaid's own parser; `null` when all is well. */
function useProblem(source: string | null, directive: string): Problem | null {
  const settled = useDeferredValue(source);
  const [broken, setBroken] = useState<{ source: string; problem: Problem } | null>(null);
  const issue = useMemo(() => (settled === null ? undefined : loadedRenderer().render(settled).directives.find(({ severity }) => severity !== "note")), [settled]);
  useEffect(() => {
    if (settled === null || directive !== "mermaid") return;
    let current = true;
    void lintMermaid(fencedBody(settled)).then((lint) => {
      if (!current) return;
      if (lint.ok) return setBroken(null);
      // Mermaid counts from the body's first line, which is the source's second.
      const line = /line (\d+)/i.exec(lint.message);
      setBroken({ source: settled, problem: { text: line ? "Mermaid can't read this" : lint.message, line: line ? Number(line[1]) + 1 : null } });
    });
    return () => {
      current = false;
    };
  }, [settled, directive]);
  if (issue) return { text: issue.title, line: issue.line };
  return broken?.source === settled ? (broken?.problem ?? null) : null;
}

/** The code and the preview side by side, with a divider that is dragged or moved with the arrow keys; code alone takes the whole width. */
function Split({ alone, children }: { alone: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [share, setShare] = useState(SPLIT.start);
  const size = (next: number) => setShare(Math.round(Math.min(SPLIT.max, Math.max(SPLIT.min, next))));
  const [first, second] = Array.isArray(children) ? children : [children, null];
  if (alone) return <div className="ed-cw-b">{first}</div>;
  return (
    <div ref={box} className="ed-cw-b" style={{ "--code-w": `${share}%` } as CSSProperties}>
      {first}
      <div
        className="ed-cw-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the code"
        aria-valuenow={share}
        aria-valuemin={SPLIT.min}
        aria-valuemax={SPLIT.max}
        tabIndex={0}
        onDoubleClick={() => setShare(SPLIT.start)}
        onKeyDown={(event) => {
          const to = { ArrowLeft: share - SPLIT.step, ArrowRight: share + SPLIT.step, Home: SPLIT.min, End: SPLIT.max }[event.key];
          if (to === undefined) return;
          event.preventDefault();
          size(to);
        }}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId) || !box.current) return;
          const { left, width } = box.current.getBoundingClientRect();
          size(((event.clientX - left) / width) * 100);
        }}
      />
      {second}
    </div>
  );
}

/** Whether every diagram under `root` has been drawn; until then a diagram shows its own source as text. */
const isDrawn = (root: HTMLElement) => root.querySelector('pre.mermaid:not([data-processed="true"])') === null;

/**
 * The block as readers will see it, at a desktop's or a phone's width. The next drawing is made out of sight and takes the
 * last one's place once it is ready, so the preview never blinks while typing and keeps the last good drawing while the
 * code is broken.
 */
function Preview({ source, drawing, cursor, onPick }: { source: string; drawing: boolean; cursor: Cursor; onPick: (place: Place) => void }) {
  const latest = useDeferredValue(source);
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  const [shown, setShown] = useState({ source: latest, width });
  // Typed and taken back, it is the page already on show.
  const next = useMemo(() => (shown.source === latest && shown.width === width ? shown : { source: latest, width }), [shown, latest, width]);
  const coming = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const layer = coming.current;
    if (!layer || next === shown) return;
    const show = () => isDrawn(layer) && setShown(next);
    show();
    const drawn = new MutationObserver(show);
    drawn.observe(layer, { subtree: true, attributes: true, attributeFilter: ["data-processed"] });
    return () => drawn.disconnect();
  }, [next, shown]);

  // The box being written is lit in the drawing, again whenever Mermaid has drawn it anew.
  const line = latest.split("\n")[cursor.line - 1] ?? "";
  const { col } = cursor;
  useEffect(() => {
    const layer = current.current;
    if (!layer || !drawing) return;
    const light = () => {
      const boxes = [...layer.querySelectorAll<SVGElement>("g.node[id]")].map((box) => ({ box, name: partName(box.id) }));
      const lit = partAt(line, col - 1, new Set(boxes.flatMap(({ name }) => name ?? [])));
      for (const { box, name } of boxes) box.classList.toggle("lit", name !== null && name === lit);
    };
    light();
    const drawn = new MutationObserver(light);
    drawn.observe(layer, { subtree: true, childList: true });
    return () => drawn.disconnect();
  }, [drawing, line, col, shown]);

  const pick = (event: React.MouseEvent) => {
    const box = drawing && event.target instanceof Element ? event.target.closest("g.node[id]") : null;
    const name = box && partName(box.id);
    const at = name ? placeOfPart(source, name) : null;
    if (at === null) return;
    // A click on a drawing would open it larger.
    event.stopPropagation();
    onPick(at);
  };

  return (
    <section className="ed-cw-pv" aria-label="Preview">
      <div className="ed-cw-pvh">
        <span className="lab">Preview</span>
        <Segmented label="Preview width" mono value={width} onChange={setWidth} options={[{ value: "desktop", label: "Desktop" }, { value: "phone", label: "Phone" }]} />
      </div>
      <div className={`ed-cw-pvb${drawing ? " picks" : ""}`} data-width={shown.width} onClickCapture={pick}>
        {(next === shown ? [shown] : [shown, next]).map((page) => (
          // Keyed by what it draws, so a page that was out of sight comes into view without being drawn again.
          <div key={`${page.width} ${page.source}`} ref={page === shown ? current : coming} className={`ed-cw-page${page === shown ? "" : " coming"}`} data-width={page.width} aria-hidden={page !== shown || undefined}>
            <Rendered markdown={page.source} interactive />
          </div>
        ))}
      </div>
    </section>
  );
}
