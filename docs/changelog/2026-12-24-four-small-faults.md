## Four small faults
- Search keeps every letter: what is typed between ⌘K and the search box being ready, on a page that has just opened, now lands in the box (`lib/search/earlyWords.ts`). Until then those letters were lost, or pressed the page's own single keys (T switched the theme).
- At the end of an article the reading rail, the contents sheet and zen say "Done" in place of "0 min left".
- Like and the three picks under an article show no number while it is zero, like the counters in the header. A post nobody has liked shows no "♥ 0" under its title either.
- Pages that belong to no area (not found, offline, gone, the site's status, the newsletter's own pages) say their name in the header and no longer show Home's tabs, which are parts of the home page.
