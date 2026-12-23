## The spelling and grammar checker gives its memory back

- The checker runs in a second copy of the server's program that ends after two quiet minutes. It held 146 MB of the API's
  256 MB from the first check until the next restart (ADR 2026-12-22-grammar-in-a-process).
- If the server runs out of memory all the same, the checker is ended instead of the site, and the next check starts it again.
- Reading, linting and comparing whole documents for the assistant waits for a core in one bounded line (`cpu::run`, AGENT-PLAN
  §37), and rendering or checking one for a save, a proposal, a feed or an import hands the thread's other work over first
  (`cpu::in_place`). Each held a thread that answers pages for 20 to 70 ms on an article of 130 KB.
- So do the jobs that read every article: the hourly look for suggestions (it held a thread for 119 ms with 82 documents), the
  link check, Site health, link suggestions after a publish and the writing style. Found by measuring, not by reading.
- The caches of published posts are limited by weight (48 MB together) instead of by count, and the queue in front of the
  request statistics is bounded.
- The page fetcher forgets a site's turn and its robots.txt once they no longer matter; both lists only grew before.
