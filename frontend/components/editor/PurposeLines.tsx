"use client";

import { closeHistory } from "@tiptap/pm/history";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { areaProps } from "../../lib/fieldKinds";
import type { LineVerdict } from "../../lib/editor/purposeCheck";
import { PURPOSE_LIMIT } from "../../lib/editor/purposes";
import { jumpTo } from "./panelTree";
import type { EditorSession } from "./useEditorSession";
import type { PurposeCheck } from "./usePurposeCheck";

/** The longest promise the server takes. */
const PROMISE_MAX = 400;

/** Writes the line on the heading at `pos`, or takes it off; one undo step. */
export function setPurpose({ editor }: EditorSession, pos: number, line: string) {
  const text = line.replace(/\s+/g, " ").trim();
  if (text === (editor.state.doc.nodeAt(pos)?.attrs.purpose ?? "")) return;
  editor.view.dispatch(closeHistory(editor.state.tr).setNodeAttribute(pos, "purpose", text || null));
}

/** A line being written: Enter keeps it and goes on, Escape leaves it as it was, and leaving the field keeps it. */
function LineField({ value, label, placeholder, max, onKeep, onNext, onClose }: { value: string; label: string; placeholder: string; max: number; onKeep: (text: string) => void; onNext: () => void; onClose: () => void }) {
  const [text, setText] = useState(value);
  const field = useRef<HTMLTextAreaElement>(null);
  const closing = useRef(false);
  useLayoutEffect(() => {
    if (!field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = `${field.current.scrollHeight}px`;
  }, [text]);
  return (
    <textarea
      {...areaProps("text")}
      ref={field}
      className="k-inp"
      rows={1}
      autoFocus
      aria-label={label}
      placeholder={placeholder}
      maxLength={max}
      value={text}
      onFocus={(event) => event.target.setSelectionRange(text.length, text.length)}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        // The outline's own keys walk its rows; here they move the caret.
        event.stopPropagation();
        if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        closing.current = true;
        if (event.key === "Escape") onClose();
        else {
          onKeep(text);
          onNext();
        }
      }}
      onBlur={() => {
        if (closing.current) return;
        onKeep(text);
        onClose();
      }}
    />
  );
}

type Editing = { on: boolean; onEdit: () => void; onNext: () => void; onClose: () => void };

/** What the post promises, above its sections; the part no section keeps is underlined after Compare. */
export function PromiseLine({ session, check, locked, on, onEdit, onNext, onClose }: { session: EditorSession; check: PurposeCheck; locked: boolean } & Editing) {
  const { fields, startPost } = session;
  const promise = fields.promise.trim();
  const verdict = check.report?.promise?.text === promise ? check.report.promise : null;
  const missing = verdict && !verdict.met ? verdict : null;
  const at = missing?.part ? promise.indexOf(missing.part) : -1;
  return (
    <div className={`ed-prom${missing ? " w" : ""}`} data-tile="editor-outline-promise">
      <span className="lab">The reader can{verdict?.met && <em aria-label="Kept by the draft"> ✓</em>}</span>
      {on ? (
        <LineField value={fields.promise} label="What the reader can do after this post" placeholder="build a lock-free queue and say why it is safe." max={PROMISE_MAX} onKeep={(text) => startPost.dispatch({ type: "setPromise", promise: text.trim() })} onNext={onNext} onClose={onClose} />
      ) : (
        <button type="button" disabled={locked} onClick={onEdit}>
          {promise === "" ? <i>What can they do after this post?</i> : at < 0 || !missing?.part ? promise : (
            <>
              {promise.slice(0, at)}
              <mark>{missing.part}</mark>
              {promise.slice(at + missing.part.length)}
            </>
          )}
        </button>
      )}
      {missing && <small>{missing.why}</small>}
    </div>
  );
}

/** What Compare found about one section, as the sign at the end of its heading. */
export function PurposeMark({ verdict, suggested }: { verdict: LineVerdict | null; suggested: string | null }): ReactNode {
  if (suggested) return <em className="mk v" aria-label="A line is suggested">✦</em>;
  if (!verdict) return null;
  return verdict.met ? <em className="mk ok" aria-label="The section does this">✓</em> : <em className="mk no" aria-label="The section does something else">▲</em>;
}

/** The line under a heading: what the section is for, what Compare said about it, or a suggested line to keep or discard. */
export function PurposeLine({ session, check, section, verdict, suggested, locked, on, onEdit, onNext, onClose }: { session: EditorSession; check: PurposeCheck; section: { pos: number; heading: string; line: string }; verdict: LineVerdict | null; suggested: string | null; locked: boolean } & Editing) {
  const { editor } = session;
  if (on) return <LineField value={section.line} label={`What “${section.heading}” is for`} placeholder="What is this section for?" max={PURPOSE_LIMIT} onKeep={(text) => setPurpose(session, section.pos, text)} onNext={onNext} onClose={onClose} />;
  if (suggested)
    return (
      <div className="why sg">
        <span>{suggested}</span>
        <small>
          Suggested
          <button type="button" onClick={() => (setPurpose(session, section.pos, suggested), check.settle(section.heading))}>Keep</button>
          <button type="button" onClick={() => check.settle(section.heading)}>Discard</button>
        </small>
      </div>
    );
  const block = verdict && !verdict.met ? verdict.at : null;
  const jump = () => {
    let pos = 0;
    for (let index = 0; index < Math.min((block ?? 1) - 1, editor.state.doc.childCount); index += 1) pos += editor.state.doc.child(index).nodeSize;
    jumpTo(session, pos);
  };
  return (
    <div className="why">
      <button type="button" disabled={locked} onClick={onEdit}>
        {section.line || <i>What is this section for?</i>}
      </button>
      {verdict && !verdict.met && (
        <small>
          {verdict.why.replace(/\.$/, "")}
          {block === null ? "." : (
            <>
              , at{" "}
              <button type="button" onClick={jump}>
                ¶ {block}
              </button>
            </>
          )}
        </small>
      )}
    </div>
  );
}
