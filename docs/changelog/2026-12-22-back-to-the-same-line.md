## Back returns to the same line of an article

- **The place is kept by the text, not only by the distance.** An article comes back shorter than it was left, before its charts are drawn, so Back landed up to two phone screens further on. `lib/scrollMemory.ts` now also keeps which block was at the top of the window and how much of it had gone past.
- **The browser no longer moves the page again after that.** It keeps an offset of its own with each history entry and also looks for the heading in the address, so Back to a post opened at a heading glided to that heading. A page being left hands its restoring to us; the page showing keeps the browser's for Back between two headings.
- **A reload keeps the place too.** The article streams in after the page has loaded, so the browser looked for its offset too early and left the reader near the top. Phones reload a tab that was in the background.
- **The line stays put while the page settles.** What is above the place still changes its height for about a second after Back, so each round moved the reader some 100px. The place is now held for that moment and given up at the first touch, wheel or key.
- **A link opens the next page at its top and forgets the old place there**, so a reload just after no longer jumps to where that page was left last time.
- **The contents sheet's tools on a phone held sideways** keep their names readable at 667px wide.
