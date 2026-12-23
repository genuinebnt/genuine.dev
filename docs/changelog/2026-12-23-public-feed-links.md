## Feed links open for readers

- The RSS, Atom and JSON links in the footer, on Feeds, on Writing (the phone layout too) and after unsubscribing carried `http://backend:3001`, the address the server uses for itself, and the browser never corrected it, so none of them opened. They now carry the site's own address, and so do the copy buttons on Feeds.
- ESLint fails a link or picture address built from `API` (the server's own address while a page is rendered) and names `BROWSER_API` instead.
