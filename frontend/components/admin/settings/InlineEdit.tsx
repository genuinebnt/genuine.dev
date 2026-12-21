"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useRef, useState } from "react";
import IconButton from "../../ui/IconButton";

/**
 * A name that edits in place (board 27, M221): the pencil turns it into a field; Enter commits, Escape or leaving the
 * field puts it back. `onCommit` decides what committing means (a rename may ask first), so the text only changes
 * when the page changes `value`.
 */
export default function InlineEdit({ value, label, onCommit }: { value: string; label: string; onCommit: (next: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  if (draft === null) {
    return (
      <>
        <span className="set-name">{value}</span>
        <IconButton size="sm" label={`Rename ${label}`} onClick={() => setDraft(value)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m3 13 .6-2.6 6.9-6.9a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2l-6.9 6.9z" />
          </svg>
        </IconButton>
      </>
    );
  }

  const commit = () => {
    const next = draft.trim();
    setDraft(null);
    if (next && next !== value) onCommit(next);
  };
  return (
    <input {...fieldProps("text")}
      ref={(node) => {
        field.current = node;
        node?.focus();
      }}
      className="k-inp mono set-edit"
      aria-label={`New name for ${label}`}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        if (event.key === "Escape") setDraft(null);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
