## The ⌘K title list is made once, not on every visit

- `/api/search/index` read and parsed the HTML of every published page for each request, and since ⌘K fetches its titles while the page is idle, that was once per visit. The list is now kept in memory (`infra/search_index.rs`) and made again only when a published page changes.
- What decides that is the version Postgres gives each row on every write, so a rename, a tag clean-up or a change made straight in the database shows up in search at once too.
- Assistant capacity lists what the kept titles weigh.
