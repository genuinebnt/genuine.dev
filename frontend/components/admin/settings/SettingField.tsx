"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { FieldContext, type JoinField } from "@/components/ui/fieldControl";
import { forgetFilled, registerField, undoFilled, useFilled, valueOf, type Control } from "@/lib/actions/fields";
import { nativeControl } from "@/lib/actions/nativeControl";
import ErrorNote from "../../ui/ErrorNote";

/**
 * What the row holds, for the assistant: the one control in it. A secret among several makes the row secret, and with several
 * controls nothing says which one a value is for, so the row is the owner's.
 */
function controlOf(root: HTMLElement | null, joined: ReadonlySet<() => Control | null>): Control | null {
  const native = root ? nativeControl(root) : null;
  if (native?.kind === "secret") return native;
  const controls = [native, ...[...joined].map((read) => read())].filter((control) => control !== null);
  return controls.length === 1 ? controls[0] : null;
}

const KEPT_AT_ONCE = "That setting is kept the moment it changes, so the owner sets it.";
const SENDS_SECRETS = "Keys or drafts are sent to what that field says, so the owner sets it.";

/**
 * The one settings row (board 27, M219): the label with its changed dot and anchor link, one line of help, the
 * control on the right, a Reset when the value differs from what is saved, and the error under it. `wide` puts the
 * control under the label for text fields and areas that need the room.
 *
 * A value the assistant typed in is marked until the owner saves it, changes it or takes it back (board AssistantForms).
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
  ownerOnly = false,
  children,
}: {
  /** Names the row's anchor (`#set-<id>`); also the input's id unless `labelFor` says otherwise. */
  id: string;
  label: string;
  help?: ReactNode;
  error?: string | null;
  /** The value differs from what is saved. */
  changed?: boolean;
  /** Puts back the saved value. A row without it is kept the moment it changes, so the assistant never fills it in. */
  onReset?: () => void;
  wide?: boolean;
  /** The control's id when the row holds one input; leave out for a switch or a segmented choice. */
  labelFor?: string;
  /** What it holds decides where a key or the drafts are sent, so nobody but the owner types in it. */
  ownerOnly?: boolean;
  children: ReactNode;
}) {
  const helpId = help ? `set-${id}-help` : undefined;
  const root = useRef<HTMLDivElement>(null);
  const joined = useRef<ReadonlySet<() => Control | null>>(new Set());
  const join = useCallback<JoinField>((read) => {
    joined.current = new Set([...joined.current, read]);
    return () => void (joined.current = new Set([...joined.current].filter((other) => other !== read)));
  }, []);
  const ownersReason = ownerOnly ? SENDS_SECRETS : onReset ? null : KEPT_AT_ONCE;
  useEffect(() => registerField({ id, label, control: () => controlOf(root.current, joined.current), ownersReason }), [id, label, ownersReason]);

  const mark = useFilled(id);
  const filled = changed ? mark : null;
  // Saved, discarded or typed over: it is no longer what the assistant put there. Looked at after every render, since that is when
  // the control holds its new value.
  useEffect(() => {
    if (!mark) return;
    const control = controlOf(root.current, joined.current);
    if (!changed || !control || valueOf(control) !== mark.now) forgetFilled(id);
  });

  return (
    <div id={`set-${id}`} className={`set-f${wide ? " wide" : ""}${changed ? " changed" : ""}${filled ? " filled" : ""}`} data-tile="setting-field">
      <b>
        {labelFor ? <label htmlFor={labelFor}>{label}</label> : <span>{label}</span>}
        {filled ? <i className="set-by">✦ filled in by the assistant</i> : changed && <i className="set-dot" role="img" aria-label="Changed" />}
        <a className="set-anchor" href={`#set-${id}`} aria-label={`Link to ${label}`}>
          #
        </a>
      </b>
      {help && (
        <small id={helpId} className="set-help">
          {help}
        </small>
      )}
      <div ref={root} className="c" aria-describedby={helpId}>
        <FieldContext.Provider value={join}>{children}</FieldContext.Provider>
        {changed && onReset && (
          <button type="button" className={filled ? "set-btn set-undo" : "set-btn"} onClick={filled ? () => undoFilled(id) : onReset}>
            {filled ? "Undo" : "Reset"}
          </button>
        )}
      </div>
      {filled && (
        <small className="set-was">
          Was: {filled.wasWords ? <s>{filled.wasWords}</s> : "empty"}
        </small>
      )}
      {error && (
        <ErrorNote className="set-err">
          {error}
        </ErrorNote>
      )}
    </div>
  );
}
