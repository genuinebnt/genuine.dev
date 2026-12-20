"use client";

import { KeyHint } from "../KeyHint";

/** Opens the ⌘K palette: the header listens for the same key chord a reader would press. */
export function OpenSearchButton() {
  return (
    <button
      type="button"
      className="k-btn"
      onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }))}
    >
      Search <KeyHint>⌘K</KeyHint>
    </button>
  );
}
