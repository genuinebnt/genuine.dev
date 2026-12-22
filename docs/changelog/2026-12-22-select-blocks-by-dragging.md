## Select several blocks by dragging
- In the editor, press in the empty margin beside the text and drag: a rectangle is drawn and every block it touches is selected. On a touch screen hold still for a moment first, so a plain swipe still scrolls. The page scrolls when the pointer nears its top or bottom; Shift adds to the selection; Escape gives the drag up; a click in the margin lets go.
- A bar at the foot of the page acts on all the selected blocks: Ask ✦, move up or down, Duplicate, Delete, Clear. The keys (⌥↑, ⌥↓, ⌘D, ⌫), copy and cut, the drag handle and the right-click menu do the same.
- The selection is `NodeRangeSelection` from `@tiptap/extension-node-range`. Only that class is used: the extension around it takes over Shift+arrows and ⌘A, which here still select text.
- The Library's bar for picked rows (`.k-bulk`) moved from `_library.scss` to the kit, because the editor uses it too.
- Deleting several blocks shows "3 blocks deleted" with Undo, the same notice as deleting one, and no single-block bar shows while several are selected.
