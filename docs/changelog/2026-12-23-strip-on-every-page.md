## The multicolour strip at the top is on every page
- The strip that fills as you scroll shows on every page with the site header, desktop and phone, as the Header board draws it. It had been limited to articles and the TIL page (`isReadPage`, deleted). A page that fits on the screen has nothing to fill, so it shows none.
- In the editor it follows the document (visual and Markdown), which scrolls in a pane of its own; on a phone it lies under the editor's own top bar, which covers the site header. The strip is now `components/header/PageStrip.tsx`, for any bar that takes the header's place. The pane is marked `data-page-scroll` and `pageProgress` reads it.
- The glowing tip is at the end of the strip everywhere once a page is scrolled, not only in articles.
- On an installed phone app the strip stays below the status bar when the header slides away, instead of behind it.
