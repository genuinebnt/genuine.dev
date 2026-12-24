import type { ReactNode } from "react";
import { useFieldControl } from "./fieldControl";

/** The board's switch (`.sw`), as a real `role="switch"` button. */
export function Switch({
  id,
  on,
  onChange,
  label,
  children,
  disabled,
}: {
  id?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  /** Accessible name when the switch has no visible text. */
  label?: string;
  children?: ReactNode;
  disabled?: boolean;
}) {
  useFieldControl(disabled ? null : { kind: "switch", value: on, set: onChange });
  return (
    <button
      id={id}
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
