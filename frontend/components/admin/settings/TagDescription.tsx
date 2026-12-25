"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useId, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import EditWithAi from "../editAi/EditWithAi";
import ErrorNote from "../../ui/ErrorNote";

/** The longest description a tag takes (`domain::MAX_TAG_DESCRIPTION`). */
export const TAG_DESCRIPTION_MAX = 280;

/**
 * A tag's description under its row on Settings → Tags (board "Admin · Edit with AI · surfaces that had no
 * screen", 5c-1): the saved sentence, and an editor that opens in place with "Edit with AI" above the text.
 * Save writes it; Cancel drops the draft.
 */
export default function TagDescription({ tag, saved, onSave }: { tag: string; saved: string; onSave: (description: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const edit = () => {
    setDraft(saved);
    setError(null);
    setOpen(true);
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(draft.trim());
      setOpen(false);
    } catch (e) {
      setError(failureReason(e, "The description didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ea-tagdesc">
      <div className="ea-tagdesc-line">
        {saved ? <span className="meta">{saved}</span> : <span className="meta ea-none">No description yet</span>}
        <button type="button" className="set-btn" aria-expanded={open} aria-label={`${saved ? "Edit" : "Add"} the description of ${tag}`} onClick={open ? () => setOpen(false) : edit}>
          {open ? "Close" : saved ? "Edit" : "Add"}
        </button>
      </div>
      {open && (
        <div className="ea-tagdesc-edit">
          <EditWithAi kind="tag" values={{ description: draft }} onChange={({ description }) => description !== undefined && setDraft(description)} context={`The tag is "${tag}".`} />
          <label className="k-fld-l" htmlFor={id}>
            Description
          </label>
          <textarea {...areaProps("text")} id={id} className="k-inp set-area" rows={2} maxLength={TAG_DESCRIPTION_MAX} value={draft} placeholder="One sentence readers see when they filter by this tag" onChange={(event) => setDraft(event.target.value)} />
          <span className="k-help">{draft.length} of {TAG_DESCRIPTION_MAX}</span>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="ea-tagdesc-acts">
            <button type="button" className="set-btn p" disabled={busy || draft.trim() === saved} onClick={() => void save()}>
              Save
            </button>
            <button type="button" className="set-btn" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
