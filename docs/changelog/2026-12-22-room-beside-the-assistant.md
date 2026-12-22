## Pages fit beside the docked assistant
- Side columns take their share of the room left, not of the window, so docking no longer crushes the middle column.
- Breakpoints for Library, Analytics, Discover, articles, the editor, author tools and the footer now see the docked assistant; the editor's left panel yields and its panels float when there is no room.
- The docked column narrows itself before the page would get under 768px, and now pushes the page from a 1048px window (was 1200px).
- Crowded spots fixed at small widths: insight cards, the articles table, glossary letters, graph title and toolbar, Home's most-read rows.
- The panel buttons follow the same room: a panel opened over the page sits beside the docked assistant, and the editor closes its panels when a docked assistant would leave them lying on the text.
- `docs.append_text` now says that it changes documents, so an open page reads them again (two changes merged side by side and left it out).
