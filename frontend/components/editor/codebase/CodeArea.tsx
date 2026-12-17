"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { cursorAt, indentEdit, newlineEdit, type Cursor, type TextEdit } from "../../../lib/codeProject/cursor";
import { normalizeCode } from "../../../lib/codeProject/model";

interface CodeAreaProps {
  /** The file's text as the document holds it. */
  code: string;
  label: string;
  /** Called with each change; the document keeps the text without its final newline. */
  onChange: (text: string) => void;
  onCursor: (cursor: Cursor) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Where to put the cursor when the area opens; a step's first line. */
  focusLine?: number;
}

/**
 * The editing surface for one file: a line-number gutter beside a plain text area. Mount it with a
 * `key` of the file's path, so each file starts from its own text.
 *
 * The text shown is a local draft, because the document is written asynchronously and a field that waits
 * for it loses the cursor. The document's own text wins whenever it changes to something this draft did
 * not make (an undo).
 */
export function CodeArea({ code, label, onChange, onCursor, onUndo, onRedo, focusLine }: CodeAreaProps) {
  const [draft, setDraft] = useState({ text: code, doc: code });
  const ref = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const pending = useRef<[number, number] | null>(null);
  const leaving = useRef(false);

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

  useLayoutEffect(() => {
    const area = ref.current;
    if (!area || !focusLine) return;
    let at = 0;
    for (let line = 1; line < focusLine; line += 1) {
      const next = area.value.indexOf("\n", at);
      if (next === -1) break;
      at = next + 1;
    }
    area.setSelectionRange(at, at);
  }, [focusLine]);

  const change = (edit: TextEdit) => {
    pending.current = [edit.from, edit.to];
    setDraft({ text: edit.text, doc: code });
    onChange(edit.text);
  };

  const report = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    const area = event.currentTarget;
    onCursor(cursorAt(area.value, area.selectionStart, area.selectionEnd));
  };

  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // The editor beneath must not act on keys typed here.
    event.stopPropagation();
    const area = event.currentTarget;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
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
      change(indentEdit(area.value, area.selectionStart, area.selectionEnd, event.shiftKey));
    } else if (event.key === "Enter" && !mod && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      change(newlineEdit(area.value, area.selectionStart, area.selectionEnd));
    }
    if (event.key !== "Escape" && event.key !== "Tab") leaving.current = false;
  };

  const lines = text.split("\n").length;
  return (
    <div className="cpe-code">
      <pre ref={gutter} className="cpe-gutter" aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => i + 1).join("\n")}
      </pre>
      <textarea
        ref={ref}
        className="cpe-ta"
        value={text}
        aria-label={label}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        onChange={(event) => {
          setDraft({ text: event.target.value, doc: code });
          onChange(event.target.value);
        }}
        onKeyDown={keys}
        onKeyUp={report}
        onSelect={report}
        onClick={report}
        onFocus={report}
        onScroll={(event) => {
          if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
        }}
      />
    </div>
  );
}
