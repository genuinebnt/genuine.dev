"use client";

import type { ViewMode } from "../../lib/viewMode";

export function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (mode: ViewMode) => void }) {
  return (
    <div className="view-toggle">
      <button
        type="button"
        className={`vt-btn${mode === "list" ? " vt-active" : ""}`}
        aria-label="List view"
        aria-pressed={mode === "list"}
        onClick={() => onChange("list")}
      >
        ≡ list
      </button>
      <button
        type="button"
        className={`vt-btn${mode === "grid" ? " vt-active" : ""}`}
        aria-label="Grid view"
        aria-pressed={mode === "grid"}
        onClick={() => onChange("grid")}
      >
        ⊞ grid
      </button>
    </div>
  );
}
