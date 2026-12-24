## A page of our own when the site cannot answer, and a switch for maintenance
- The gateway gives its own page when the API or the page server is down, instead of a bare error that Cloudflare replaced with its own. It keeps looking and opens what the reader asked for once the site is back.
- Settings → Site notice → Maintenance closes the site to readers with your words and the time it opens again; it opens by itself then. You see the site as usual while signed in, and Settings says that it is closed.
- Both wear the theme that is on, by day and by night, drawn by the same code as the site's own error pages.
- Readers who were here before get the article they had saved, or this page, even when the whole server is gone.
- A deploy checks the new version while the site is closed too.
