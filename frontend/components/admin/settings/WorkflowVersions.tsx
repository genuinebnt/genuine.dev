"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { adminCompareVersions, adminRestoreVersion, adminWorkflowVersions, whenWords, type Change, type WorkflowVersion } from "../../../lib/admin/workflows";
import { plural } from "../../../lib/plural";
import ErrorNote from "../../ui/ErrorNote";

/** One difference as the board draws it: the old line struck red, the new one green. */
function ChangeLines({ change }: { change: Change }) {
  return (
    <li className="wf-change">
      <b>{change.what}</b>
      {change.change !== "added" && <span className="wf-del">− {change.before}</span>}
      {change.change !== "removed" && <span className="wf-add">+ {change.after}</span>}
    </li>
  );
}

/** A routine's versions: each with what it changed, a way to compare any with the live one, and Restore. */
export default function WorkflowVersions({ name, onRestored }: { name: string; onRestored: () => void }) {
  const confirm = useConfirm();
  const [versions, setVersions] = useState<WorkflowVersion[] | null>(null);
  const [shown, setShown] = useState<{ version: number; changes: Change[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminWorkflowVersions(name).then(setVersions, () => setError("Couldn't load the versions."));
  }, [name]);

  const live = versions?.find((version) => version.current);

  async function compare(version: number) {
    if (!live) return;
    setError(null);
    try {
      setShown({ version, changes: await adminCompareVersions(name, version, live.version) });
    } catch (err) {
      setError(failureReason(err, "Couldn't compare."));
    }
  }

  async function restore(version: number) {
    const ok = await confirm({
      title: `Restore version ${version}?`,
      body: "It is saved as a new version, so the one you have now stays in the list and nothing is lost.",
      confirmLabel: "Restore",
    });
    if (!ok) return;
    try {
      await adminRestoreVersion(name, version);
      onRestored();
    } catch (err) {
      setError(failureReason(err, "Not restored."));
    }
  }

  if (!versions) return error ? <ErrorNote>{error}</ErrorNote> : null;
  return (
    <div className="wf-versions" aria-label={`Versions of ${name}`}>
      <b>Versions</b>
      <ul className="wf-vlist">
        {versions.map((version) => (
          <li key={version.version}>
            <span>
              Version {version.version} · {whenWords(version.created_at)}
            </span>
            {version.current ? (
              <span className="k-tp" style={{ "--c": "var(--grn)" } as React.CSSProperties}>
                live
              </span>
            ) : (
              <span className="wf-actions">
                <button type="button" className="k-btn xs" onClick={() => void compare(version.version)}>
                  Compare
                </button>
                <button type="button" className="k-btn xs" onClick={() => void restore(version.version)}>
                  Restore
                </button>
              </span>
            )}
            {version.changes.length > 0 && (
              <small className="wf-why">
                {plural(version.changes.length, "change")}: {version.changes.map((change) => change.what).slice(0, 3).join(", ")}
              </small>
            )}
          </li>
        ))}
      </ul>
      {shown && live && (
        <>
          <small className="wf-why">
            Version {shown.version} to the live version {live.version}:
          </small>
          {shown.changes.length === 0 ? <p className="wf-why">No differences.</p> : <ul className="wf-diff">{shown.changes.map((change, index) => <ChangeLines key={index} change={change} />)}</ul>}
        </>
      )}
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      <small className="wf-why">Restoring saves the old text as a new version; nothing is lost.</small>
    </div>
  );
}
