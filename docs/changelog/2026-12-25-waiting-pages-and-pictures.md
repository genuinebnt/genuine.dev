## Pages that wait, and pictures that do not come

- **Pages that wait for the server draw grey rows in the places of what is on its way.** The Library, the calendar and Analytics were
  blank until the answer came, and about twenty lists said only "Loading…". `RowsWaiting`, `ColumnsWaiting` and `PanelsWaiting`
  (`components/ui/Skeleton.tsx`) are the one look for it; an answer that is there at once never shows them.
- **No facts before the answer.** The Images tabs said "All 0", the Trash page's rail "Nothing yet", AI settings "Off" and "$0",
  Deploy "unknown" and the newsletter's test email that the server was not set up. They now show a dash, or nothing.
- **Settings panels stay hidden until their values are read** (`useSettingsRead`): switches no longer flip by themselves a moment
  after the page opens, and nothing typed too early is lost.
- **A picture that cannot be loaded** shows a crossed-out picture in its own place, everywhere, articles included
  (`lib/unreadPictures.ts`), in place of the browser's torn page or of nothing.
- **Editor:** the file list, "More like this" and the notes for readers say when they could not be loaded. The file list said
  "Loading…" for ever, and the others that there was nothing.
- The grey rows can be seen on a dark page.
