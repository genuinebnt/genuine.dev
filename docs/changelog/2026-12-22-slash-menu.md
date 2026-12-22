## The editor's /ai menu runs the registry's tools, and reads out to a screen reader
- A `/ai` action now runs the same way the Tools menu runs it. Before, `/ai` sent every tool's instruction straight to the composer, so "Add a diagram for it" put the model's JSON into the draft and the code tools skipped their rules and their quote check.
- A code block offers "Run it and show the result" (the runnable block, twice, in the sandbox), "Write a benchmark" (timings indicative) and the error decoder; tools that open a card are now listed; the SVG tools only where the block holds a drawing.
- In a code block a slash is left alone (a comment or a path used to open the insert menu, and Enter then inserted a block into the code); only `/ai` on its own line opens there.
- The menu is a listbox the editor points at (`aria-controls`, `aria-activedescendant`), groups are named, the number of choices is announced, the picked row scrolls into view, and Tab is left alone where it has nothing to show.
- The assistant is no longer offered the two tools that run code, which it could only have answered by making results up.
