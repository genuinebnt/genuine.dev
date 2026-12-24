## Reading on a phone keeps your place, and code projects answer where you press
From a review of the live phone site by five reviewers. Analytics → Server is in here too, on desktop and phone.
- **Going on where you stopped.** "Resume" opened an article at its first line. It now opens at the paragraph you left (`lib/resumeReading.ts`), and an article opened any other way offers "Go on at …" at its beginning.
- A change of text size keeps the paragraph you are looking at. A long swipe to the end of an article no longer opens the next one: that takes a second pull from the end.
- "Back to where you were" stays as an arrow until you have read on, and the two hints are said when they help and not on opening.
- **Code projects.** Run on a phone shows the result right under it (it was below the code, off the screen), and as an Output tab when expanded. The file list is a sheet over the page that closes with a pull; Find, Copy all, Download and GitHub are words in the options menu (ADR 2026-12-24-phone-code-project-output).
- **Drawings.** "Open larger" on a phone lays a wide drawing on its side, so it is larger than on the page. A step whose changes do not fit the screen visits them one after the other. Letters in a drawing never go under 11px.
- A small table with long column names stays a table. A stacked one names its first column too.
- Reading time counts words and a look at each listing, not table bars or the source of drawings, so long technical articles say fewer minutes.
- Discover showed passages of raw code. It shows the prose of the passage, or the page's summary.
- **Moving around.** The bottom bar stays while a page changes. A long article answers taps sooner: the topic's colour is set before the first paint and the page is styled once.
- The tabs of a phone page keep their place when a filter changes the address. The filter button says "Filter", and says what is filtered once something is.
- Status says that nothing checks the site from outside until something does, in place of empty charts. Glossary marks the letter being read. An empty Guestbook has its button in the first note. The footer says what its two parts are for. Focus mode can be left from the reading bar.
- A theme's figure on the reading line is not cut at the edge of the screen, leaves "min left" readable and takes no room over the text; it draws at half the rate on a phone, for the battery.
- The four switcher tabs over Glossary, Guestbook, TIL and Changelog are gone: "Also here" in the header has the same four.
- **Analytics → Server.** Errors and Database backups take the panel's whole width, a message runs from edge to edge of its card, a long message is cut after three lines with "Show all", and the columns of Background jobs fit their words.
