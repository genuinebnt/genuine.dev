# A block's code opens in a window with a live preview

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A block drawn from code (a diagram, an SVG) was edited in a small box under it: no line numbers, no colours, and the
drawing scrolled out of view. Ordinary code blocks were edited in the column's width. Only a code project had a popup.

## Decision
- `CodeWindow` is one window for every block whose text is code: any `:::` directive's source, and a fenced code block.
  Which block it shows is editor state beside the source box's (`extensions/sourceView.ts`). A code project keeps its own.
- It edits the block in the document, not a copy: there is no Save, and Done, Escape and the phone's Back all just close it.
  Undo and Redo in it stop at what was done in it, since a change elsewhere would go unseen.
- The code area is the code project's (`CodeArea`), so indentation, colours and ✦ actions are the same in both.
- The preview draws the next version out of sight and swaps it in when it is ready, so it does not blink while typing and
  keeps the last good drawing while the code is broken. The footer says what is wrong and on which line.
- In a Mermaid drawing the box on the cursor's line is lit, and a click on a box goes to its line (`lib/editor/drawnParts.ts`).
- What ✦ Ask starts there is answered at the block, with its Accept, so the window closes when something is asked.
- Below 860px it shows the code or the preview; on a phone it covers the screen and "Edit source" opens it directly.

## Why
- Drawing takes a moment and fails halfway through most words, so a preview that follows each keystroke has to buffer.
- Rejected: an editor library (CodeMirror, Monaco). A text area over highlighted lines is already here, works with the
  phone's own selection and keyboard, and adds nothing to download.
- Rejected: a preview for code blocks. The site shows them as the same code, so it would only repeat the left side.
