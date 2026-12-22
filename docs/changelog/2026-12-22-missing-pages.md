## Missing pages, each with a redirect beside it

- **Settings → Redirects → Missing pages** lists the addresses under `/writing` that readers opened more than once in the last 30 days and nothing answers: how often, where most came from, and the page to point it to. A close match is filled in when there is one (`domain::closest_page` compares the letters, so a missing word or hyphen still matches, and suggests nothing rather than something wrong). Save makes an ordinary redirect, with Undo; Ignore hides an address for good (`ignored_missing_pages`).
- The suggestion on the home page about missing pages reads the same query, so it no longer brings up an ignored address, and names a source only when most readers came from it.
- The assistant can read the list (`redirects.missing`), marked as text visitors wrote.
