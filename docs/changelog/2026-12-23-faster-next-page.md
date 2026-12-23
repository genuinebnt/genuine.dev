## The next page comes sooner

- The page behind a link is asked for while the mouse rests on it or a finger touches it, so the way to the server and back runs before the press and not after it.
- The grey placeholder shows only when a page takes longer than 300 ms. Before, it always showed, and React then kept it for 300 ms even when the page was there.
- Calendar, AI, Speed, Site health, Author tools, Articles, Topics, Graph and Follow lost an extra waiting step of 300 ms that they did not need.
- Links in an article's text change the page in place instead of loading the whole site again.
- The editor asks for a post, its pending changes and its renderer together; it opens about two trips to the server sooner.
- The reasons and the numbers are in ADR `2026-12-23-the-next-page-is-asked-for-early`.
