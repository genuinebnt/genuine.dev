## Ten small details for readers, and a count of what is selected in the editor

- The finished card says the reader's own time next to the post's length ("An 11 minute read. You took 9."), once nearly all of it was read in one visit (`lib/readingPace.ts`). Leaving the tab for a moment no longer splits the reading in two.
- "New this week" becomes "new since Monday" from a reader's second day on, and a thin line in the list of articles marks where they left off (`lib/lastVisit.ts`). The day is kept in the browser; `/api/nav` and `/api/posts` now say the moment a post went out, not only its day.
- Copying code sends a soft light down its lines, and the button says how many ("7 lines"). Pressing Copy twice no longer leaves the button on its tick.
- Shifts, hexadecimals, binaries and very long numbers in code say their plain value when pointed at or tapped (`lib/codeNumbers.ts`): `1 << 20` is 1,048,576, 2²⁰, 1 MiB. The tooltip opens on a tap only for these.
- A pause after `G` shows where it goes, and `G` waits while that is on screen. The `?` sheet reads the same list.
- An empty list says what belongs there, with a line of SQL under it (`EmptyState`'s `query`). Saved, Started, Read and Unread each have words of their own instead of "No posts match these filters".
- The header's clock turns to UTC and to Unix time when pressed, and the moon of the light and dark switch is tonight's (`lib/moon.ts`).
- The console greets whoever opens it.
- The editor's bottom bar counts the selection in words and reading time.
