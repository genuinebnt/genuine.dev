## Raw HTML in a post can no longer run a script
- The finished page is checked tag by tag before it is stored. Scripts, iframes and other embeds, and forms are shown as text; event handlers and script links are taken out. Before, all of them went to the reader's browser as written.
- Harmless HTML (`<br>`, `<kbd>`, `<details>`, tables, video) works as before, and the public pages come out the same.
- The editor names each thing that was stopped, with its line.
- `Vec<T>` typed outside a code span shows its `<T>`; it used to disappear.
- A margin note's number is written as text, not as HTML.
