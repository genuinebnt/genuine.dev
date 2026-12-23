## Feeds, the glossary list and post listings do no work twice
- Feeds: a post's text is made ready only for a feed that carries it, and only for the posts in that feed. A feed of summaries went from 320 ms of a core to under 1 ms.
- Glossary: every article asks for the terms, and for each asking the database searched every post for every term to count the uses: half a second on the live site. The count now comes from the same search as `/api/glossary/appearances`, which itself held up other requests for 200 ms. Both answers are made together off the async workers and kept until a term or a post changes.
- A listing of published posts is one shared list (`Listing`, an `Arc`), where each request used to copy every post's full text out of the cache (ADR 2026-12-23-shared-listings-and-kept-answers).
- A post page takes the headings and the word count from one reading of its HTML, where there were two.
- Admin writing statistics: the queries run side by side.
