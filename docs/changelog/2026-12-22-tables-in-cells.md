## Tables in the editor stay tables

- A table cell holds lines of text and nothing else (`lib/editor/schema.ts`). It used to accept any block, so pressing Table with the cursor in a cell put a table inside the cell, and a list, code block or nested table in a cell was gone after the next save, because Markdown has nothing for one there.
- A block asked for in a cell (the strip, the slash menu, the Insert menu, a paste, the assistant) goes after the table. `extensions/tableCells.ts` does it for every insert at once; ProseMirror's own answer is to cut the table in two.
- Pasting into a cell keeps the words: a line for each list item, heading or line of code. A pasted web table with lists or tables in its cells stays one table.
- Saving keeps what is in a cell: lines are written as `<br>` and read back as lines (they were joined into one), and a `|` in inline code, a link or a wikilink is escaped (it used to start a new cell).
- Columns are at least 110px wide and a wide table scrolls sideways in its frame. The cells are outlined while the cursor is in the table, so an empty one can be seen, and the row and column buttons follow the table when a line wraps.
- Vitest now runs `components/**/*.test.ts` as well as `.test.tsx`; three test files there had never run in CI.
