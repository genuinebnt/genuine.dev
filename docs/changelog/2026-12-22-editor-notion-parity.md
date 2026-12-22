## The editor answers to Notion's habits
- Slash menu: `/h2`, `/ul`, `/ol`, `/todo`, `/hr` and `/text` find their blocks (they found nothing, and Enter then broke the line). A slash inside a word ("client/server") no longer opens it, where Enter could insert a block or start an AI request.
- A block put in from a menu opens empty with a hint in it ("Heading 2", "To-do") instead of sample words to delete, and the caret goes where writing goes on: in the block, under a divider, or on a chart so its bar opens. `insertTemplate` in `lib/actions/editor.ts` is the one place that does this.
- Typing or pasting while a divider, diagram, chart or image is selected writes on a new line under it. The first letter used to replace the block.
- Blocks from the keyboard: Escape selects the block (after a suggestion, and after Zen), ↑ and ↓ go from block to block, ⇧↑ and ⇧↓ add more, Enter goes back to writing. ⌘A takes the block's words first and the page second.
- ⌥↑, ⌥↓ and ⌘D act on the list item the caret is in, not the whole list. ⌘↵ ticks a to-do. ⌘⇧S strikes through (it saved). Backspace at the start of a heading makes it text before joining the line above. ↑ and ↓ move between title, summary and body.
- Pasting: to-dos, emoji callouts, toggles and code languages from Notion, GitHub and Google Docs keep their shape (`lib/editor/pastedHtml.ts`); the address of one of the site's own pages becomes a page link.
- A copied code block keeps its file name, language, highlighted lines and switches, and a table its alignments; a copy used to lose them.
