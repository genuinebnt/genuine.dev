## Long titles, keys on every keyboard, and a server that is away

- A word longer than its line (an identifier in a title) breaks instead of running out of its box or widening the page: `overflow-wrap` on `body`, and `minmax(0, 1fr)` on the lists that had grown with it (Up next, the calendar's cards and ideas, author tools, home's series cards, TIL, a series' parts, the path in the header).
- Keys are written the way the reader's keyboard names them: "Ctrl+K" off a Mac, "⌘K" on one. They are still declared once, with the Mac's signs; `lib/keyNames.ts` writes them, through `KeyHint`, `KeyWords`, tooltips and notices.
- When the API is away, home, Articles, Topics, Series, Wiki, TIL, Glossary, Guestbook and Changelog say so (`app/error.tsx`, which comes back by itself) where they used to say that nothing was written yet.
- A page waits ten seconds for the API and the proxy two: a server that hangs left the reader with an empty tab for as long as it hung.
- "Load older" in the changelog says when it failed; it used to end the list.
- The keyboard's place is visible on the last controls that hid it: the picked day of the calendar, a read-only field, the topic and other pickers of the Document tab, a new memory.
- The offline bar speaks of a draft only where one is open.
