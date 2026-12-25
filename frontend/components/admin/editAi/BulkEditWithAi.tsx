"use client";

import { Fragment, type ReactNode } from "react";
import { fieldProps } from "@/lib/fieldKinds";
import { FIELD_LABEL, KIND_NOUN, type EditKind, type FormValues } from "../../../lib/admin/editWithAi";
import { MAX_BULK_ITEMS, callsLine, changedRows, isRunning, saveLabel, type BulkItem } from "../../../lib/admin/bulkEditState";
import { plural } from "../../../lib/plural";
import FillBar from "../../ui/FillBar";
import { DiffText } from "./FieldDiff";
import { useBulkEdit } from "./useBulkEdit";
import ErrorNote from "../../ui/ErrorNote";

/** The bar above a list while rows are selected: how many, and what can be done to them. */
export function BulkBar({ count, children }: { count: number; children: ReactNode }) {
  return (
    <div className="ea-bulk" role="toolbar" aria-label="Selected rows">
      <b>{count} selected</b>
      <span className="sp" />
      {children}
    </div>
  );
}

/**
 * "Edit with AI" on the selected rows of a list (board "A list · Tags"): one instruction, one call per row, a diff per
 * changed field with Accept and Skip, and "Accept N, save". Skipped fields are not saved; the list's own save does the
 * writing, so every rule of its edit forms still applies.
 */
export default function BulkEditWithAi({
  kind,
  items,
  onSave,
  onClose,
  toDraft = false,
}: {
  kind: EditKind;
  items: BulkItem[];
  onSave: (saves: { id: string; changes: FormValues }[]) => Promise<void>;
  onClose: () => void;
  /** The page keeps changes with its own Save bar, so Accept writes into its draft and does not save. */
  toDraft?: boolean;
}) {
  const edit = useBulkEdit({ kind, items, save: onSave });
  const { state, gate } = edit;
  if (gate.state === "checking") return null;
  const noun = items.length === 1 ? KIND_NOUN[kind].one : KIND_NOUN[kind].many;
  const labels = FIELD_LABEL[kind];
  const started = Object.keys(state.runs).length > 0;
  const running = isRunning(state);
  const rows = changedRows(state, items);
  const saved = state.save.phase === "saved";
  const saving = state.save.phase === "saving";

  return (
    <div className="ea-card" role="group" aria-label={`Edit ${items.length} ${noun} with AI`}>
      <div className="ea-ph">
        <span>✦ Edit {items.length} {noun}</span>
        <span className="sp" />
        <span className="ea-cap">{callsLine(items.length, state.model ?? gate.model)}</span>
      </div>
      <div className="ea-ins">
        <input
          {...fieldProps("chat")}
          className="ea-in"
          aria-label={`Instruction for the ${items.length} ${noun}`}
          placeholder={gate.ready ? "Say what to change in each one" : (gate.reason ?? "")}
          maxLength={4000}
          value={state.instruction}
          disabled={!gate.ready || running || saving}
          data-tip={gate.ready ? undefined : (gate.reason ?? undefined)}
          onChange={(event) => edit.type(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            edit.ask();
          }}
        />
        <kbd>↵</kbd>
      </div>
      {edit.tooMany && <ErrorNote tone="warn">Select at most {MAX_BULK_ITEMS} at a time: each one is a call.</ErrorNote>}

      {started && (
        <div className="ea-rows">
          {items.map((item) => {
            const run = state.runs[item.id];
            if (!run) return null;
            const mine = rows.filter((row) => row.id === item.id);
            return (
              <Fragment key={item.id}>
                {mine.length === 0 && <div className="ea-grp">{item.label}</div>}
                {run.status === "waiting" && <div className="ea-brow done"><span className="ea-cap">Waiting…</span></div>}
                {run.status === "asking" && (
                  <div className="ea-brow done" role="status">
                    <span className="ea-cap">Asking…</span>
                    <FillBar fraction={null} />
                  </div>
                )}
                {run.status === "failed" && (
                  <div className="ea-brow">
                    <ErrorNote>{run.message}</ErrorNote>
                    <div className="ea-acts"><button type="button" onClick={() => edit.retry(item.id)}>Try again</button></div>
                  </div>
                )}
                {run.status === "done" && mine.length === 0 && (
                  <div className="ea-brow done">
                    <span className="ea-cap">{run.rejected.length > 0 ? `${run.rejected.map((miss) => `${labels[miss.field] ?? miss.field} ${miss.reason}`).join("; ")}. Left as it is.` : "unchanged"}</span>
                  </div>
                )}
                {mine.map((row) => (
                  <Fragment key={row.key}>
                    <div className="ea-grp">{row.itemLabel} · {row.label.toLowerCase()}</div>
                    <div className={`ea-brow${row.decision === "skipped" ? " skipped" : ""}`}>
                    <DiffText before={row.before} after={row.after} />
                    <div className="ea-acts">
                      <button type="button" className={row.decision === "accepted" ? "go on" : "go"} aria-pressed={row.decision === "accepted"} onClick={() => edit.decide(row.key, "accepted")}>
                        {row.decision === "accepted" ? "Accepted" : "Accept"}
                      </button>
                      <button type="button" aria-pressed={row.decision === "skipped"} onClick={() => edit.decide(row.key, "skipped")}>
                        {row.decision === "skipped" ? "Skipped" : "Skip"}
                      </button>
                    </div>
                    </div>
                  </Fragment>
                ))}
              </Fragment>
            );
          })}
        </div>
      )}

      {state.save.phase === "failed" && <ErrorNote>{state.save.message}</ErrorNote>}
      {state.save.phase === "saved" && (
        <p className="ea-sub" role="status">
          {toDraft ? "Applied" : "Saved"} {plural(state.save.count, KIND_NOUN[kind].one, KIND_NOUN[kind].many)}
          {toDraft ? " to the page. Press Save to keep it." : "."}
        </p>
      )}
      {edit.stale > 0 && !saved && <p className="ea-sub">{edit.stale} changed since you asked and will be left alone.</p>}

      <div className="k-ai-acts">
        {started && !running && !saved && (
          <button type="button" className="go" disabled={edit.count === 0 || saving} onClick={edit.commit}>
            {saving ? "Saving…" : saveLabel(edit.count, toDraft)}
          </button>
        )}
        {!started && (
          <button type="button" className="go" disabled={!gate.ready || !state.instruction.trim() || edit.tooMany} onClick={edit.ask}>
            Ask for all {items.length}
          </button>
        )}
        {started && !running && !saved && (
          <button type="button" onClick={edit.ask}>
            Try again
          </button>
        )}
        <button type="button" onClick={onClose}>
          {saved ? "Done" : "Close"}
        </button>
      </div>
    </div>
  );
}
