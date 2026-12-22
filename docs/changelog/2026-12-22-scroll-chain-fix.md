## The exported-run line scrolls sideways without swallowing the page's wheel
- `.exported-line` (Export for a post) used `overscroll-behavior: contain` on a sideways-only scroller, which `lib/scrollChaining.test.ts` rejects; it now contains only the sideways direction.
