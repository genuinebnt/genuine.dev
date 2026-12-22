"use client";

import type { ReactNode } from "react";

/** Replaces the browser checkbox: a button with `role="checkbox"`, so Space toggles and a label click works. */
export function Checkbox({ checked, onChange, children, disabled, className }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} disabled={disabled} className={`k-check${className ? ` ${className}` : ""}`} onClick={() => onChange(!checked)}>
      <span className="k-box" aria-hidden="true">
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m2.5 6.3 2.4 2.4 4.6-5" />
        </svg>
      </span>
      {children}
    </button>
  );
}
