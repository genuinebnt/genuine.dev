"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { adminCheckReferences } from "../../lib/admin/client";
import { tieState } from "../../lib/editor/referenceTies";
import { addressesToCheck, healthItems, kindLine, mergeRows, type HealthAnswer, type HealthItem } from "../../lib/referenceHealth";
import { KIND_LABEL, type ReferenceDraft } from "../../lib/references";

/** The list is checked this long after the last change to its addresses, so typing an address is not a request per key. */
const CHECK_AFTER_EDIT_MS = 900;

/**
 * The Health card in the References fold (board "references" and "references · states"): addresses that no longer
 * answer, with the Wayback Machine's copy when it has one, sources listed twice, and a kind the address contradicts.
 * The server checks addresses at most daily and asks the Wayback Machine at most weekly; every fix is a press.
 */
export function ReferenceHealth({ rows, blocks, onChange }: { rows: ReferenceDraft[]; blocks: string[]; onChange: (rows: ReferenceDraft[]) => void }) {
  const addresses = useMemo(() => addressesToCheck(rows), [rows]);
  const addressKey = addresses.join("\n");
  const [state, setState] = useState<{ phase: "checking" } | { phase: "done"; answers: HealthAnswer[] } | { phase: "error" }>({ phase: "checking" });

  useEffect(() => {
    if (!addressKey) return;
    let current = true;
    setState((was) => (was.phase === "done" ? was : { phase: "checking" }));
    const timer = window.setTimeout(() => {
      adminCheckReferences(addressKey.split("\n")).then(
        (answers) => current && setState({ phase: "done", answers }),
        () => current && setState({ phase: "error" }),
      );
    }, CHECK_AFTER_EDIT_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [addressKey]);

  const items = useMemo(
    () =>
      healthItems(rows, state.phase === "done" ? state.answers : [], (row) => {
        const tie = row.cite ? tieState(blocks, row.cite) : null;
        return tie?.state === "found" ? tie.paragraph : null;
      }),
    [rows, state, blocks],
  );
  if (rows.length === 0) return null;

  const patch = (key: string, change: Partial<ReferenceDraft>) => onChange(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const dead = items.filter((item) => item.kind === "dead").length;
  const twice = items.filter((item) => item.kind === "duplicate").length;
  const pill = dead ? `${dead} dead ${dead === 1 ? "link" : "links"}` : twice ? `${twice} listed twice` : `${items.length} to correct`;

  return (
    <div className="ag-cardx ed-health" role="group" aria-label="Reference health">
      <div className="ph">
        <span>✦ References · {items.length ? `${items.length} to look at` : state.phase === "checking" ? "checking the links" : "checked"}</span>
        <span className="sp" />
        {items.length > 0 && (
          <span className="tp" style={{ "--c": "var(--warn)" } as CSSProperties}>
            {pill}
          </span>
        )}
        {items.length === 0 && state.phase === "done" && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            all fine
          </span>
        )}
      </div>
      {state.phase === "checking" && items.length === 0 && (
        <div className="bar" aria-hidden="true">
          <u />
        </div>
      )}
      {state.phase === "error" && items.length === 0 && <p className="sub">The links could not be checked just now; they are checked again when the list changes.</p>}
      {items.length > 0 && (
        <div className="ag-tbl">
          {items.map((item) => (
            <HealthLine key={item.id} item={item} rows={rows} patch={patch} onChange={onChange} />
          ))}
        </div>
      )}
    </div>
  );
}

function HealthLine({ item, rows, patch, onChange }: { item: HealthItem; rows: ReferenceDraft[]; patch: (key: string, change: Partial<ReferenceDraft>) => void; onChange: (rows: ReferenceDraft[]) => void }) {
  if (item.kind === "dead") {
    const row = rows.find((candidate) => candidate.key === item.rowKey);
    return (
      <div className="ag-ln">
        <i className="ag-sv w" aria-hidden="true" />
        <span>
          <b>{item.address}</b>
          {item.status ?? 404} on last check
          <small>
            {item.archive ? (
              <>
                Wayback has a copy from {item.archive.year} ·{" "}
                <button type="button" className="ed-link" onClick={() => row && patch(row.key, { url: item.archive!.url })}>
                  use it
                </button>
              </>
            ) : (
              <>
                The Wayback Machine has no copy.{" "}
                <button type="button" className="ed-link" onClick={() => onChange(rows.filter((candidate) => candidate.key !== item.rowKey))}>
                  Remove it
                </button>
              </>
            )}
          </small>
        </span>
        <span className="mono cap">{item.paragraph ? `¶ ${item.paragraph}` : `ref ${item.number}`}</span>
      </div>
    );
  }
  if (item.kind === "duplicate") {
    return (
      <div className="ag-ln">
        <i className="ag-sv w" aria-hidden="true" />
        <span>
          <b>Listed twice</b>
          {item.title}, two spellings of the address
          <small>
            <button type="button" className="ed-link" onClick={() => onChange(mergeRows(rows, item.rowKeys))}>
              Merge them
            </button>
          </small>
        </span>
        <span className="mono cap">refs {item.numbers.join(", ")}</span>
      </div>
    );
  }
  return (
    <div className="ag-ln">
      <i className="ag-sv i" aria-hidden="true" />
      <span>
        <b>{item.title}</b>
        {kindLine(item)}
        <small>
          <button type="button" className="ed-link" onClick={() => patch(item.rowKey, { kind: item.looksLike })}>
            Correct it to {KIND_LABEL[item.looksLike]}
          </button>
        </small>
      </span>
      <span className="mono cap">ref {item.number}</span>
    </div>
  );
}
