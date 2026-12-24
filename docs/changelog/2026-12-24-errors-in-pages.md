## The error log in pages
- Analytics, Server: Errors shows ten at a time with numbered pages under the list, the same as the Library's. It was one list of up to a hundred, and the older ones could not be reached at all; now every error that is kept can.
- `GET /api/admin/errors` answers one page (`?offset=`) with the total, so the assistant's `ops.errors` reads a page at a time too.
- The Library's pages are now the shared `components/ui/Pager.tsx`.
