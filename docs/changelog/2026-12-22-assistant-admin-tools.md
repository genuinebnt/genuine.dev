## The assistant can start a draft, suggest a wording everywhere, and set the notice and search rules

- `docs.start_draft`: a new draft with a title and, when there is one, a summary, a first text, a topic and tags. It asks first, refuses an address that is taken, and Undo removes the draft while nobody has written in it.
- `docs.propose_replace_everywhere`: the same words changed wherever they are written, as one suggestion per line in your inbox. Nothing changes until you accept one.
- `settings.set_notice` and `settings.set_search`: the bar above every page, and the readers' search synonyms and pinned results. Both ask first, like every setting tool, and can be undone. The switch that holds your own saves during a deploy stays yours: a setting tool now only takes the fields it describes.
- It can read the addresses readers open that nothing answers (`redirects.missing`) and propose a redirect for each.
