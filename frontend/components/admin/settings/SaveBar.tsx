import { changesText } from "../../../lib/admin/settingsDraft";

/** The save bar (board 27, M223): sticks to the bottom of the panels while anything in Settings is unsaved. */
export default function SaveBar({
  changes,
  saving,
  error,
  onSave,
  onDiscard,
}: {
  changes: number;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="set-save" role="region" aria-label="Unsaved changes" data-tile="save-bar">
      <span aria-live="polite">{error ? `Not saved · ${error}` : saving ? "Saving…" : changesText(changes)}</span>
      <button type="button" className="set-btn push" onClick={onDiscard} disabled={saving}>
        Discard
      </button>
      <button type="button" className="set-btn p" onClick={onSave} disabled={saving}>
        {error ? "Try again" : "Save"}
        <kbd className="set-kbd">⌘S</kbd>
      </button>
    </div>
  );
}
