import { useFilledCount } from "../../../lib/actions/fields";
import { unsavedText } from "../../../lib/admin/settingsDraft";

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
  const byAssistant = useFilledCount();
  const text = error ? `Not saved · ${error}` : saving ? "Saving…" : unsavedText(changes, byAssistant);
  return (
    <div className="set-save" role="region" aria-label="Unsaved changes" data-tile="save-bar">
      <span className="t">{text}</span>
      <span className="k-spoken" aria-live="polite">
        {text}
      </span>
      <button type="button" className="set-btn" onClick={onDiscard} disabled={saving}>
        Discard
      </button>
      <button type="button" className="set-btn p" onClick={onSave} disabled={saving}>
        {error ? "Try again" : "Save"}
        <kbd className="set-kbd">⌘S</kbd>
      </button>
    </div>
  );
}
