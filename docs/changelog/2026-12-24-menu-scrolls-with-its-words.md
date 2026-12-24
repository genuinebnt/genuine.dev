## Menus and cards scroll with what they belong to
- The menu over selected text kept the place on the screen where it opened, so scrolling left it over other words. It is now a part of the page (`hooks/useBeside.ts`) and the browser scrolls the two together, under the header like the rest of the page. It opens clear of the header and of a phone's bottom bar, and stays in view beside a paragraph taller than the screen.
- The same for the note, the quote card, the link, glossary, figure and code-name cards, and the calendar's quick add and preview, which had the same fault. The quote card is placed by its own size and no longer covers the quoted words.
- A note stays open while the page scrolls. It used to close on the first scroll and lose what was typed. Its field also takes the focus when it opens, as it was meant to; before, typing pressed the page's shortcuts.
- The editor's link box reads its place afresh when the page scrolls, and menus hung off a button move in the same frame as the button.
- `layout:hidden` scrolls under every popup it opens and reports one that is left behind.
