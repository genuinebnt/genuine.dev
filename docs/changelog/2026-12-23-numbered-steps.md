## Numbered steps a reader ticks off

- `:::steps` with a `:::step "Title"` for each is a block for instructions: a step holds text, code, pictures and other blocks, which a numbered list has no room for (board `DrawingAndMedia.html`, second drawing). A click on a number ticks it, the line above says how many are done, and "Start over" clears them (`lib/stepTicks.ts`).
- What is ticked stays in the reader's browser and is sent nowhere. A tick goes by the step's title, so it stays with its step when others are added or moved.
- On a phone, code in a step starts under the number and has the full width. On paper the numbers show whatever was ticked, a book has a numbered list, and a feed gets the same as Markdown.
- In the editor the titles, and a step's text when it is one paragraph, are typed in place; steps are added, moved and removed like cards; and a numbered list turns into steps and back with its code (`lib/editor/convert.ts`). Three paragraphs that say "First", "Then", "Finally" are now offered as steps, where a timeline asked for years they do not have, and so is a numbered list with more than a line under a number.
- The assistant picks it for something the reader does in order. The article on SKIP LOCKED has one: try it with two windows.
