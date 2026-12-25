## The last typed icons are drawn, and a code project's lists match

- Page arrows, graph zoom, undo and redo, the editor's new tab and panel arrows, drag handles in Settings, table handles, find in a post and the like used "↑", "+", "⋮⋮" or "«" from whatever font was there. They are `LineIcon` now, so they have one weight and sit in the middle of their button.
- ESLint `genuine/drawn-icons` refuses those characters too, as the whole of a button.
- A code project's command list and "Go to file" have the rows of every other list (rounded, inset, one highlight), and each command has its icon.
- A code project's "+ Folder" button broke in two lines in a narrow tree; the buttons take a second row instead.
