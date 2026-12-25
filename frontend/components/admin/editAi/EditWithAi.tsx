"use client";

import { fieldProps } from "@/lib/fieldKinds";
import Link from "next/link";
import { useId, type KeyboardEvent } from "react";
import { shortReason } from "../../../lib/ai/gate";
import { FIELD_LABEL, KIND_NOUN, type EditKind, type FormValues } from "../../../lib/admin/editWithAi";
import { applyLabel } from "../../../lib/admin/editWithAiState";
import FillBar from "../../ui/FillBar";
import { FieldDiff, UnchangedField } from "./FieldDiff";
import { tickedCount, useEditWithAi, type EditWithAi as Edit } from "./useEditWithAi";
import ErrorNote from "../../ui/ErrorNote";

const MAX_INSTRUCTION = 4000;

export function Spark() {
  return (
    <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
    </svg>
  );
}

/**
 * "Edit with AI" on one admin form (board "Admin · Edit with AI"): an instruction field, then the answer as a diff per
 * field with a tick on each, and Apply, Try again and Discard. Apply writes the ticked fields into the form only; the
 * form's own Save keeps them, and Undo puts back what Apply wrote. It draws nothing until the AI gate has answered,
 * one line that leads to Settings → AI when it cannot be used, and only the fields the server lists for `kind` are ever sent.
 */
export default function EditWithAi({
  kind,
  values,
  onChange,
  context,
  className,
}: {
  kind: EditKind;
  /** The form's fields as text; a list field is one entry per line, tags are comma-separated. */
  values: FormValues;
  onChange: (changes: FormValues) => void;
  context?: string | (() => string);
  className?: string;
}) {
  const edit = useEditWithAi({ kind, values, onChange, context });
  const { state, gate } = edit;
  const inputId = useId();
  if (gate.state === "checking") return null;
  if (!gate.ready) {
    return (
      <Link className={`ea-off${className ? ` ${className}` : ""}`} href={gate.settings}>
        <Spark />
        <span>{shortReason(gate.state, "Edit with AI")}</span>
        <b>Settings → AI</b>
      </Link>
    );
  }
  const noun = KIND_NOUN[kind].one;
  const asking = state.phase === "asking";

  // Not a <form>: the card sits inside forms (a series, a glossary term) and forms do not nest. Enter would otherwise save that form.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    edit.ask();
  };

  return (
    <div className={`ea-card${className ? ` ${className}` : ""}`} role="group" aria-label="Edit with AI" data-phase={state.phase}>
      <div className="ea-ins">
        <Spark />
        <input
          {...fieldProps("chat")}
          id={inputId}
          className="ea-in"
          aria-label={`Edit this ${noun} with AI`}
          placeholder="Say what to change"
          maxLength={MAX_INSTRUCTION}
          value={state.instruction}
          disabled={asking}
          onChange={(event) => edit.type(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <kbd>↵</kbd>
      </div>

      <EditAnswer edit={edit} kind={kind} />
    </div>
  );
}

/** What came of an instruction: that it is being asked, why it failed, or the diff per field with its ticks and buttons. */
export function EditAnswer({ edit, kind }: { edit: Edit; kind: EditKind }) {
  const { state } = edit;
  const noun = KIND_NOUN[kind].one;
  const labels = FIELD_LABEL[kind];
  const count = tickedCount(state);
  return (
    <>
      {state.phase === "asking" && (
        <>
          <p className="ea-sub" role="status">
            Reading the {noun} and rewording what the instruction needs
          </p>
          <FillBar fraction={null} />
        </>
      )}

      {state.phase === "failed" && (
        <ErrorNote>
          {state.message}
        </ErrorNote>
      )}

      {(state.phase === "answered" || state.phase === "applied") && (
        <>
          {state.rows.map((row) => (
            <FieldDiff key={row.field} row={row} disabled={state.phase === "applied"} onTick={() => edit.tick(row.field)} />
          ))}
          {state.unchanged.map((field) => (
            <UnchangedField key={field} label={labels[field] ?? field} />
          ))}
          {state.rejected.length > 0 && (
            <p className="ea-sub">
              {state.rejected.map((miss) => `${labels[miss.field] ?? miss.field} ${miss.reason}`).join("; ")}. Left as it is.
            </p>
          )}
          {state.note && <p className="ea-sub">{state.note}</p>}
        </>
      )}

      {state.phase === "answered" && (
        <>
          <div className="k-ai-acts">
            {state.rows.length > 0 && (
              <button type="button" className="go" disabled={count === 0} onClick={edit.apply}>
                {applyLabel(count)}
              </button>
            )}
            <button type="button" onClick={edit.ask}>
              Try again
            </button>
            <button type="button" onClick={edit.discard}>
              Discard
            </button>
          </div>
          {state.rows.length > 0 && <p className="ea-sub">Applied to the form only. Press Save to keep it; Undo restores the saved text.</p>}
        </>
      )}

      {state.phase === "applied" && (
        <>
          <div className="k-ai-acts">
            <button type="button" onClick={edit.undo}>
              Undo
            </button>
            <button type="button" onClick={edit.discard}>
              Close
            </button>
          </div>
          <p className="ea-sub" role="status">
            {state.applied.length === 0 ? "Nothing was written." : `Applied ${state.applied.length} to the form. Press Save to keep it; Undo restores the saved text.`}
          </p>
        </>
      )}
    </>
  );
}
