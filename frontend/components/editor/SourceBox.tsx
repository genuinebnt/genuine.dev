"use client";

import { runAction } from "../../lib/actions/registry";
import { areaProps } from "@/lib/fieldKinds";
import type { NodeViewProps } from "@tiptap/react";
import { ExpandButton } from "./ExpandIcon";

/** A block's Markdown, edited in place under its preview, and the way to the code window. */
export function SourceBox({ source, label, onChange, onDone, editor, getPos }: Pick<NodeViewProps, "editor" | "getPos"> & { source: string; label: string; onChange: (source: string) => void; onDone: () => void }) {
  return (
    <div className="nv-src">
      <textarea {...areaProps("code")}
        value={source}
        aria-label={label}
        autoFocus
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Keys typed here belong to the textarea, not the editor's shortcuts.
          event.stopPropagation();
          if (event.key === "Escape") onDone();
          const pos = getPos();
          if (event.key.toLowerCase() === "e" && event.shiftKey && (event.metaKey || event.ctrlKey) && typeof pos === "number") {
            event.preventDefault();
            runAction("editor.openCode", { pos, window: true });
          }
        }}
      />
      <ExpandButton editor={editor} getPos={getPos} />
    </div>
  );
}
