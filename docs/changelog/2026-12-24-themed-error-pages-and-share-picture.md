## Every error page and the share picture wear the theme
- All error pages inside the site carry what went wrong as `data-lost`, so each of the 22 themes draws its place and its sign on them: also links that no longer work, the admin's sign-in page, a draft that cannot be shown and the status page.
- The drawings write the number the page shows (403, 429, 500) and no longer 404 everywhere. Each sign has its own spot on wide and on narrow pages, clear of the words.
- A crash of the whole page has a page of its own (`app/global-error.tsx`), in the theme the browser last knew (`lib/festival/kept.ts`), since the server's answer may be what failed.
- The offline page works in the theme without a network: once a day a page tells the service worker which build files the theme needs, and the saved offline page is made new. Where a theme's drawings are not there the page is plain, without gaps for them.
- An error in place of Home no longer has Home's scene behind it, and one drawing that fails no longer stops the rest of the page's.
- Endless library drew nothing on a phone's error pages, because the hidden footer was measured as nothing wide.
- The share picture shows the theme's scene in WhatsApp, Signal and Apple's Messages while it is on. Sites that keep pictures get the plain card, so none shows a festival after it is over (ADR 2026-12-24-share-picture-in-the-theme). A world picked for the whole year goes to everyone.
- The last word of a card's title no longer loses the foot of its g, p and y.
