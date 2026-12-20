import type { ReactNode } from "react";

/**
 * The one settings row (board 27, M219): the label with its changed dot and anchor link, one line of help, the
 * control on the right, a Reset when the value differs from what is saved, and the error under it. `wide` puts the
 * control under the label for text fields and areas that need the room.
 */
export default function SettingField({
  id,
  label,
  help,
  error,
  changed = false,
  onReset,
  wide = false,
  labelFor,
  children,
}: {
  /** Names the row's anchor (`#set-<id>`); also the input's id unless `labelFor` says otherwise. */
  id: string;
  label: string;
  help?: ReactNode;
  error?: string | null;
  /** The value differs from what is saved. */
  changed?: boolean;
  onReset?: () => void;
  wide?: boolean;
  /** The control's id when the row holds one input; leave out for a switch or a segmented choice. */
  labelFor?: string;
  children: ReactNode;
}) {
  const helpId = help ? `set-${id}-help` : undefined;
  return (
    <div id={`set-${id}`} className={`set-f${wide ? " wide" : ""}${changed ? " changed" : ""}`} data-tile="setting-field">
      <b>
        {labelFor ? <label htmlFor={labelFor}>{label}</label> : <span>{label}</span>}
        {changed && <i className="set-dot" role="img" aria-label="Changed" />}
        <a className="set-anchor" href={`#set-${id}`} aria-label={`Link to ${label}`}>
          #
        </a>
      </b>
      {help && (
        <small id={helpId} className="set-help">
          {help}
        </small>
      )}
      <div className="c" aria-describedby={helpId}>
        {children}
        {changed && onReset && (
          <button type="button" className="set-btn" onClick={onReset}>
            Reset
          </button>
        )}
      </div>
      {error && (
        <small className="set-err" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
