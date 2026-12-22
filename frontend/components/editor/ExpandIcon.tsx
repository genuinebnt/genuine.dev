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
