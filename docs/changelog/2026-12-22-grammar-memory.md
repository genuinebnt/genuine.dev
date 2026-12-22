## The spelling and grammar checker gives its memory back

- The checker runs in a second copy of the server's program that ends after two quiet minutes. It held 146 MB of the API's
  256 MB from the first check until the next restart (ADR 2026-12-22-grammar-in-a-process).
- If the server runs out of memory all the same, the checker is ended instead of the site, and the next check starts it again.
- Reading, linting and comparing whole documents for the assistant waits for a core in one bounded line (`infra::cpu`, AGENT-PLAN
  §37), so a check of a long post no longer stalls the threads that answer pages.
- The caches of published posts are limited by weight (48 MB together) instead of by count, and the queue in front of the
  request statistics is bounded.
- The page fetcher forgets a site's turn and its robots.txt once they no longer matter; both lists only grew before.
