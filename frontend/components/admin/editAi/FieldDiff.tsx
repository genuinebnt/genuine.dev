"use client";

import { diffOfProposal } from "../../../lib/admin/editWithAi";
import type { DiffRow } from "../../../lib/admin/editWithAiState";

/** The words of a field as a word-level diff: kept words plain, taken-out words struck, put-in words marked. */
export function DiffText({ before, after }: { before: string; after: string }) {
  return (
    <div className="ea-ch">
      {diffOfProposal({ before, after }).map((op, index) =>
        op.op === "keep" ? <span key={index}>{op.text}</span> : op.op === "del" ? <del key={index}>{op.text}</del> : <ins key={index}>{op.text}</ins>,
      )}
    </div>
  );
}

/** One changed field: its own tick, then the words that change. The tick decides whether Apply writes it. */
export function FieldDiff({ row, onTick, disabled = false }: { row: DiffRow; onTick: () => void; disabled?: boolean }) {
  return (
    <div className="ea-fd">
      <button type="button" role="switch" aria-checked={row.ticked} className="k-switch" disabled={disabled} onClick={onTick}>
        <span className="k-track" />
        {row.label}
      </button>
      <DiffText before={row.before} after={row.after} />
    </div>
  );
}

/** A field the answer left as it is, shown dimmed so the list still names every field the assistant looked at. */
export function UnchangedField({ label }: { label: string }) {
  return (
    <div className="ea-fd off">
      <span className="k-switch" aria-hidden="true">
        <span className="k-track" />
        {label}
      </span>
      <span className="ea-cap">unchanged</span>
    </div>
  );
}
