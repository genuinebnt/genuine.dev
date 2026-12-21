"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState, type ComponentProps } from "react";

interface TitleFieldProps extends Omit<ComponentProps<"input">, "value" | "onChange"> {
  /** The title as the project holds it (trimmed). */
  value: string;
  /** Called with each change; returns whether the project took it. */
  onChange: (title: string) => boolean;
}

/**
 * The project title. The project keeps it trimmed, so a field that shows the project's value eats every
 * space as it is typed; this one shows what was typed and takes the project's value back when it is
 * something else (an undo). A title the project refuses is not shown.
 */
export function TitleField({ value, onChange, ...rest }: TitleFieldProps) {
  const [draft, setDraft] = useState({ text: value, doc: value });
  let text = draft.text;
  if (value !== draft.doc) {
    text = value === draft.text.trim() ? draft.text : value;
    setDraft({ text, doc: value });
  }
  return (
    <input {...fieldProps("text")}
      {...rest}
      value={text}
      onChange={(event) => {
        const typed = event.target.value;
        // `doc` stays the value this edit started from until the project's own value arrives.
        if (onChange(typed)) setDraft({ text: typed, doc: value });
      }}
    />
  );
}
