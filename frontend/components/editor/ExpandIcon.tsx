import { runAction } from "../../lib/actions/registry";
import type { NodeViewProps } from "@tiptap/react";

/** The reader header's expand glyph (board CodebaseExpand): opens a block in a window of its own. */
export function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" />
    </svg>
  );
}

/** The keys that open and close that window, as this computer writes them. */
export const EXPAND_KEYS = () => (/Mac/.test(navigator.platform) ? "⌘⇧E" : "Ctrl+Shift+E");

/** Opens the block in the code window. */
export function ExpandButton({ editor, getPos }: Pick<NodeViewProps, "editor" | "getPos">) {
  return (
    <button
      type="button"
      className="nv-expand"
      aria-label="Expand the code"
      data-tip={`Expand (${typeof navigator === "undefined" ? "" : EXPAND_KEYS()})`}
      onClick={() => {
        const pos = getPos();
        if (typeof pos === "number") runAction("editor.openCode", { pos, window: true });
      }}
    >
      <ExpandIcon />
    </button>
  );
}
