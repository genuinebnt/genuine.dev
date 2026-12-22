"use client";

import { areaProps } from "@/lib/fieldKinds";

/** A block's Markdown, edited in place under its preview. */
export function SourceBox({ source, label, onChange, onDone }: { source: string; label: string; onChange: (source: string) => void; onDone: () => void }) {
  return (
    <textarea {...areaProps("code")}
      value={source}
      aria-label={label}
      autoFocus
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        // Keys typed here belong to the textarea, not the editor's shortcuts.
        event.stopPropagation();
        if (event.key === "Escape") onDone();
      }}
    />
  );
}
