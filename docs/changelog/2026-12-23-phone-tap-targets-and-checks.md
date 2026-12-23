## Phone tap targets, and a check that no longer hangs
- **Articles and Explore on a phone:** the List, Cards and Timeline buttons and the handle of Explore's card are 44px tall to a finger. They look the same.
- **`npm run smoke`:** the phone checks look at the phone's own graph (`.xp-map`) and at a table's cells, not at the larger name each row of a stacked table begins with.
- **`explore.mjs`:** "Leave this page?" is not asked during the check. A page that started leaving on its own while the check was leaving asked it a second time, where no answer could reach it, and the new post page timed out in about one run in six.
