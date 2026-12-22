"use client";

import { fieldProps, type FieldKind } from "@/lib/fieldKinds";
import { useState, type InputHTMLAttributes } from "react";

/**
 * A field that writes what is typed into the block at once. The text stays as typed while it means what is stored ("32 " on the way
 * to "32 threads"), and what cannot be stored is marked and dropped on leaving, so the block never holds it.
 */
export function DraftField({
  kind,
  value,
  clean,
  onWrite,
  className = "",
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur"> & {
  kind: FieldKind;
  value: string;
  /** What is stored for what was typed, or `null` when it cannot be. */
  clean: (typed: string) => string | null;
  onWrite: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const meant = draft === null ? null : clean(draft);
  const shown = draft !== null && (meant === null || meant === value) ? draft : value;
  const wrong = clean(shown) === null;
  return (
    <input {...fieldProps(kind)}
      {...input}
      className={`${className}${wrong ? " err" : ""}`}
      aria-invalid={wrong || undefined}
      value={shown}
      onChange={(event) => {
        const typed = event.target.value;
        setDraft(typed);
        const next = clean(typed);
        if (next !== null && next !== value) onWrite(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
