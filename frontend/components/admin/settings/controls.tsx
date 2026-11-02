"use client";

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";

/** The board's switch (`.sw`), as a real `role="switch"` button. */
export function Switch({
  on,
  onChange,
  label,
  children,
  disabled,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  /** Accessible name when the switch has no visible text. */
  label?: string;
  children?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="k-switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className="k-track" />
      {children}
    </button>
  );
}

/** A segmented choice (`.seg`). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  color,
  mono,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  color?: string;
  mono?: boolean;
}) {
  return (
    <div className={`k-seg wide${mono ? " mono" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? "on" : ""}
          style={option.value === value && color ? ({ "--c": color } as React.CSSProperties) : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A stored secret: shows the server's masked copy, never the key itself. "Replace"
 * swaps in an empty field; saving sends the new key once and it never comes back.
 */
export function SecretField({
  id,
  label,
  masked,
  placeholder,
  onSave,
  extraAction,
}: {
  id: string;
  label: string;
  masked: string | null;
  placeholder: string;
  onSave: (key: string) => Promise<void>;
  extraAction?: ReactNode;
}) {
  const [replacing, setReplacing] = useState(!masked);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave(draft.trim());
      setDraft("");
      setReplacing(false);
    } catch {
      setError("Couldn't save the key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="k-fld" style={{ gridColumn: "1 / -1" }}>
      <label htmlFor={id}>{label}</label>
      {replacing ? (
        <div className="k-inpw" style={{ "--pr": "120px" } as React.CSSProperties}>
          <input
            id={id}
            className="k-inp mono"
            type="password"
            autoComplete="off"
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <span className="suf">
            <button className="k-btn xs" type="button" disabled={busy || !draft.trim()} onClick={() => void save()}>
              Save
            </button>
            {masked && (
              <button className="k-btn xs ghost" type="button" onClick={() => setReplacing(false)}>
                Cancel
              </button>
            )}
          </span>
        </div>
      ) : (
        <div className="k-inpw">
          <input id={id} className="k-inp mono ok" value={masked ?? ""} readOnly aria-label={label} />
          <span className="suf">
            {extraAction}
            <button className="k-btn xs" type="button" onClick={() => setReplacing(true)}>
              Replace
            </button>
          </span>
        </div>
      )}
      {error ? (
        <span className="k-help err">{error}</span>
      ) : masked && !replacing ? (
        <span className="k-help ok">✓ Stored on the server. Never sent to the browser.</span>
      ) : null}
    </div>
  );
}

/** Lets panels tell the Settings frame they hold edits that are not saved yet. */
export const UnsavedChangesContext = createContext<((panelId: string, dirty: boolean) => void) | null>(null);

/** Reports one panel's dirty state so the frame can guard navigation away from it. */
function useReportUnsavedChanges(dirty: boolean) {
  const report = useContext(UnsavedChangesContext);
  const panelId = useId();
  useEffect(() => {
    report?.(panelId, dirty);
    return () => report?.(panelId, false);
  }, [report, panelId, dirty]);
}

/** "saved" / "unsaved" / "saving…" in a panel head, with a save button while dirty. */
export function SaveState({
  dirty,
  saving,
  error,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  error: string | null;
  onSave: () => void;
}) {
  useReportUnsavedChanges(dirty);
  if (error) return <span className="k-pill c" style={{ "--c": "var(--bad)" } as React.CSSProperties}>{error}</span>;
  if (saving) return <span className="k-pill">saving…</span>;
  if (dirty) return <button type="button" onClick={onSave}>save</button>;
  return <span className="k-pill c k-st-pub">saved</span>;
}
