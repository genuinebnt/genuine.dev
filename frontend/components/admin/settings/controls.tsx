"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState, type ReactNode } from "react";
import ScrollStrip from "@/components/ui/ScrollStrip";
import { Select } from "@/components/ui/Select";
import SettingField from "./SettingField";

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

/** The shares of runs a tool or a model may be put on for: all of them, or a gradual rollout. */
export const SHARES = [100, 50, 25, 10];

/** How a share reads. */
export const shareWords = (percent: number) => (percent >= 100 ? "All runs" : `${percent}% of runs`);

/** Which share of runs a tool or model is on for, beside its switch. A share the owner set some other way is listed as itself. */
export function ShareSelect({ percent, label, onChange, disabled }: { percent: number | null; label: string; onChange: (percent: number) => void; disabled?: boolean }) {
  const current = percent ?? 100;
  const shares = SHARES.includes(current) ? SHARES : [current, ...SHARES].sort((a, b) => b - a);
  return (
    <Select
      className="pk-share"
      ariaLabel={label}
      mono
      value={String(current)}
      disabled={disabled}
      options={shares.map((share) => ({ value: String(share), label: shareWords(share) }))}
      onChange={(value) => onChange(Number(value))}
    />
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
    <ScrollStrip selected={value}>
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
    </ScrollStrip>
  );
}

/**
 * A stored secret: shows the server's masked copy, never the key itself. "Replace"
 * swaps in an empty field; saving sends the new key once and it never comes back.
 * It saves on its own, so it never joins the Settings save bar.
 */
export function SecretField({
  id,
  label,
  masked,
  placeholder,
  help,
  onSave,
}: {
  id: string;
  label: string;
  masked: string | null;
  placeholder: string;
  /** What the key is for, shown before the line saying where it is kept. */
  help?: ReactNode;
  onSave: (key: string) => Promise<void>;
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
    <SettingField
      id={id}
      label={label}
      labelFor={`${id}-input`}
      help={
        <>
          {help} Stored on the server. Never sent to the browser.
        </>
      }
      error={error}
      wide
    >
      {replacing ? (
        <div className="k-inpw" style={{ "--pr": "120px" } as React.CSSProperties}>
          <input {...fieldProps("password", { autoComplete: "off" })}
            id={`${id}-input`}
            className="k-inp mono"
            type="password"
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <span className="suf">
            <button className="set-btn" type="button" disabled={busy || !draft.trim()} onClick={() => void save()}>
              Save
            </button>
            {masked && (
              <button className="set-btn" type="button" onClick={() => setReplacing(false)}>
                Cancel
              </button>
            )}
          </span>
        </div>
      ) : (
        <div className="k-inpw">
          <input {...fieldProps("secret")} id={`${id}-input`} className="k-inp mono ok" value={masked ?? ""} readOnly />
          <span className="suf">
            <button className="set-btn" type="button" onClick={() => setReplacing(true)}>
              Replace
            </button>
          </span>
        </div>
      )}
    </SettingField>
  );
}
