"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { cursorAt, indentEdit, newlineEdit, type Cursor } from "../../../lib/codeProject/cursor";
import { normalizeCode } from "../../../lib/codeProject/model";
import { highlightLines } from "../../../lib/codeProject/highlight";
import { inRanges, rangeLabel } from "../../../lib/codeProject/ranges";
import { lineClasses, type LineMarks } from "../../../lib/codeProject/lineMarks";
import type { AssistHandle } from "../extensions/bridge";
import { TextProposalCard } from "../TextProposalCard";
import { useCodeAssist, type CodeAssistAction } from "./useCodeAssist";

interface CodeAreaProps {
  /** The file's text as the document holds it. */
  code: string;
  label: string;
  /**
   * Called with each change; the document keeps the text without its final newline. Returns whether the
   * document took it: a change it refuses (over the size limit) is taken back here, so the field never
   * shows text the document does not hold.
   */
  onChange: (text: string) => boolean;
  onCursor: (cursor: Cursor) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Ctrl or ⌘ with Shift and a letter the block owns; says whether it took the key. */
  onChord: (key: string) => boolean;
  /** Where to put the cursor when the area opens, and again whenever it changes: a step's first line. */
  focusLine?: number;
  /** Which column of that line, from 1. */
  focusColumn?: number;
  /** The language to colour the text in, or `null` for none. */
  language: string | null;
  marks: LineMarks;
  /** How to leave the field with the keyboard, as Tab indents; said to a screen reader. */
  leaveHint?: string;
  /** What the bubble over a selection offers: add a step on the lines, or light them. With nothing to offer there is no bubble. */
  onStepFromLines?: () => void;
  onHighlight?: (from: number, to: number) => void;
  /** The assistant behind the bubble's ✦ actions, read when one is used; none and the bubble leaves them out. */
  assist?: () => AssistHandle;
  /** ✦ Explain: asks in the AI tab, quoting the selected code verbatim. */
  onExplain?: (code: string, language: string) => void;
}

/**
 * The editing surface for one file: a line-number gutter beside a plain text area. Mount it with a
 * `key` of the file's path, so each file starts from its own text.
 *
 * The text shown is a local draft, because the document is written asynchronously and a field that waits
 * for it loses the cursor. The document's own text wins whenever it changes to something this draft did
 * not make (an undo).
 */
export function CodeArea({ code, label, onChange, onCursor, onUndo, onRedo, onChord, focusLine, focusColumn = 1, language, marks, leaveHint = "press Escape, then Tab", onStepFromLines, onHighlight, assist, onExplain }: CodeAreaProps) {
  const hintId = useId();
  const [draft, setDraft] = useState({ text: code, doc: code });
  const ref = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLPreElement>(null);
  const pending = useRef<[number, number] | null>(null);
  const leaving = useRef(false);
  const lastSelection = useRef<[number, number]>([0, 0]);
  // The selection's lines and where its bubble sits (px from the top of the area); null when nothing is selected.
  const [bubble, setBubble] = useState<{ from: number; to: number; top: number } | null>(null);

  const codeAssist = useCodeAssist(assist, language);
  const lastAsk = useRef<{ action: CodeAssistAction; from: number; to: number; original: string } | null>(null);
  // "Fix this error" asks for the error first: a project file has no run output of its own to read it from.
  const [errorField, setErrorField] = useState<string | null>(null);

  let text = draft.text;
  if (code !== draft.doc) {
    const ownWrite = normalizeCode(draft.text) === code;
    text = ownWrite ? draft.text : code;
    setDraft({ text, doc: code });
  }

  useLayoutEffect(() => {
    const area = ref.current;
    if (area && pending.current) {
      area.setSelectionRange(...pending.current);
      pending.current = null;
    }
  });

  // A step's first line is shown and the cursor put on it; with none, the cursor tells the status bar where this file starts.
  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    if (focusLine) {
      let at = 0;
      for (let line = 1; line < focusLine; line += 1) {
        const next = area.value.indexOf("\n", at);
        if (next === -1) break;
        at = next + 1;
      }
      area.setSelectionRange(at + focusColumn - 1, at + focusColumn - 1);
      const lineHeight = parseFloat(getComputedStyle(area).lineHeight);
      if (lineHeight > 0) area.scrollTop = Math.max(0, (focusLine - 1) * lineHeight - area.clientHeight / 3);
    }
    lastSelection.current = [area.selectionStart, area.selectionEnd];
    onCursor(cursorAt(area.value, area.selectionStart, area.selectionEnd));
    // Only when the area opens or its step changes: `onCursor` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLine, focusColumn]);

  const change = (next: string, selection: [number, number]) => {
    if (onChange(next)) {
      pending.current = selection;
      lastSelection.current = selection;
      setDraft({ text: next, doc: code });
    } else {
      // Refused: the text and the cursor stay as they were.
      pending.current = lastSelection.current;
      setDraft({ text, doc: code });
    }
  };

  /** The selection as text offsets, widened to whole lines: an edit proposed for half a line is hard to read as a diff. */
  const selectedLines = (area: HTMLTextAreaElement): { from: number; to: number } => {
    const from = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1;
    const end = area.value.indexOf("\n", area.selectionEnd);
    return { from, to: end === -1 ? area.value.length : end };
  };

  const askAssistant = (action: CodeAssistAction) => {
    const area = ref.current;
    if (!area) return;
    const { from, to } = selectedLines(area);
    lastAsk.current = { action, from, to, original: area.value.slice(from, to) };
    setErrorField(null);
    setBubble(null);
    void codeAssist.run(action, from, to, lastAsk.current.original);
  };

  const acceptProposal = () => {
    const { proposal } = codeAssist;
    if (proposal?.phase !== "ready") return;
    const proposed = proposal.versions[proposal.chosen];
    change(text.slice(0, proposal.from) + proposed + text.slice(proposal.to), [proposal.from, proposal.from + proposed.length]);
    codeAssist.close();
    ref.current?.focus();
  };

  const retryProposal = () => {
    const last = lastAsk.current;
    if (last) void codeAssist.run(last.action, last.from, last.to, last.original);
  };

  const explainSelection = () => {
    const area = ref.current;
    if (!area || !onExplain) return;
    const { from, to } = selectedLines(area);
    onExplain(area.value.slice(from, to), language ?? "text");
  };

  const report = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    const area = event.currentTarget;
    lastSelection.current = [area.selectionStart, area.selectionEnd];
    const cursor = cursorAt(area.value, area.selectionStart, area.selectionEnd);
    onCursor(cursor);
    setBubble(area.selectionStart === area.selectionEnd ? null : placeBubble(area, cursor.fromLine, cursor.toLine));
  };

  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // The editor beneath must not act on keys typed here.
    event.stopPropagation();
    const area = event.currentTarget;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.shiftKey && onChord(event.key.toLowerCase())) {
      event.preventDefault();
    } else if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      (event.shiftKey ? onRedo : onUndo)();
    } else if (mod && event.key.toLowerCase() === "y") {
      event.preventDefault();
      onRedo();
    } else if (event.key === "Escape") {
      // Tab is indentation here; Escape lets the next Tab move on, as in a code editor.
      leaving.current = true;
    } else if (event.key === "Tab" && !mod && !event.altKey) {
      if (leaving.current) return;
      event.preventDefault();
      const edit = indentEdit(area.value, area.selectionStart, area.selectionEnd, event.shiftKey);
      change(edit.text, [edit.from, edit.to]);
    } else if (event.key === "Enter" && !mod && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      const edit = newlineEdit(area.value, area.selectionStart, area.selectionEnd);
      change(edit.text, [edit.from, edit.to]);
    }
    if (event.key !== "Escape" && event.key !== "Tab") leaving.current = false;
  };

  const textLines = text.split("\n");
  const lines = textLines.length;
  const shown = highlightLines(text, language);
  return (
    <>
    <div className="cpe-code">
      <span id={hintId} className="k-spoken">
        Tab indents. To leave the field with the keyboard, {leaveHint}.
      </span>
      <div ref={gutter} className="cpe-gutter" aria-hidden="true">
        <pre>{Array.from({ length: lines }, (_, i) => i + 1).join("\n")}</pre>
      </div>
      <div className="cpe-stack">
      <pre ref={overlay} className="cpe-hl" aria-hidden="true">
        {shown.map((html, i) => (
          <span key={i} className={`ln ${lineClasses(i + 1, marks)}`} dangerouslySetInnerHTML={{ __html: html }} />
        ))}
      </pre>
      <textarea {...areaProps("code")}
        ref={ref}
        className="cpe-ta"
        value={text}
        aria-label={label}
        aria-describedby={hintId}
        wrap="off"
        onChange={(event) => {
          const area = event.target;
          change(area.value, [area.selectionStart, area.selectionEnd]);
        }}
        onBlur={() => {
          leaving.current = false;
        }}
        onKeyDown={keys}
        onKeyUp={report}
        onSelect={report}
        onClick={report}
        onFocus={report}
        onScroll={(event) => {
          const { scrollTop, scrollLeft } = event.currentTarget;
          setBubble((was) => (was ? placeBubble(event.currentTarget, was.from, was.to) : was));
          if (gutter.current) gutter.current.scrollTop = scrollTop;
          if (overlay.current) {
            overlay.current.scrollTop = scrollTop;
            overlay.current.scrollLeft = scrollLeft;
          }
        }}
      />
      {bubble && (onStepFromLines || onHighlight || assist) && (
        <div className="cpe-bub" role="toolbar" aria-label="Selection" style={{ insetBlockStart: bubble.top }} onMouseDown={(event) => event.preventDefault()}>
          {onStepFromLines && (
            <>
              <button type="button" onClick={onStepFromLines}>＋ Step from lines {rangeLabel([bubble.from, bubble.to])}</button>
              <i aria-hidden="true" />
            </>
          )}
          {onHighlight && <button type="button" onClick={() => onHighlight(bubble.from, bubble.to)}>{inRanges(bubble.from, marks.highlight) && inRanges(bubble.to, marks.highlight) ? "Remove highlight" : "Highlight"}</button>}
          {assist && (
            <>
              {onHighlight && <i aria-hidden="true" />}
              {onExplain && <button type="button" className="ai" onClick={explainSelection}>✦ Explain</button>}
              <button type="button" className="ai" onClick={() => askAssistant("add-comments")}>✦ Add comments</button>
              <button type="button" className="ai" onClick={() => askAssistant("tighten-code")}>✦ Tighten</button>
              <button type="button" className="ai" aria-expanded={errorField !== null} onClick={() => setErrorField(errorField === null ? "" : null)}>✦ Fix this error</button>
            </>
          )}
        </div>
      )}
      {bubble && errorField !== null && (
        <form
          className="cpe-err"
          style={{ insetBlockStart: bubble.top + 38 }}
          onMouseDown={(event) => event.stopPropagation()}
          onSubmit={(event) => {
            event.preventDefault();
            if (errorField.trim()) askAssistant({ error: errorField });
          }}
        >
          <input {...fieldProps("code")} autoFocus value={errorField} onChange={(event) => setErrorField(event.target.value)} placeholder="Paste the compiler or runtime error" aria-label="The error to fix" />
          <kbd>↵</kbd>
        </form>
      )}

      </div>
    </div>
    {codeAssist.proposal && (
      <TextProposalCard className="cpe-assist" proposal={codeAssist.proposal} currentText={text} onAccept={acceptProposal} onReject={codeAssist.close} onRetry={retryProposal} />
    )}
    </>
  );
}

/** Where the selection's bubble goes: just above its first line, or below its last when the first is at the top edge. */
function placeBubble(area: HTMLTextAreaElement, from: number, to: number): { from: number; to: number; top: number } {
  const lineHeight = parseFloat(getComputedStyle(area).lineHeight) || 20;
  const above = 2 + (from - 1) * lineHeight - area.scrollTop - 40;
  const below = 2 + to * lineHeight - area.scrollTop + 6;
  return { from, to, top: Math.round(above >= 0 ? above : below) };
}
