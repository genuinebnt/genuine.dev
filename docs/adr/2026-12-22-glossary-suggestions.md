# Glossary suggestions are read from published pages and wait for the owner

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The owner asked for the glossary to be filled by AI when content is indexed or added, "or something else". The glossary is public and was empty.

## Decision
- A worker (`infra/agent/glossary_harvest.rs`) reads one published post, wiki page or short note a minute with the fast model, newest first, so the back catalogue is covered by the same path as new pages. `glossary_scans` keeps a hash of each page's running text; a page is sent again only when that text changes, and two minutes after its last save.
- The model only proposes. `domain::term_harvest` drops a suggestion unless the page holds, word for word, the sentence quoted for it and that sentence uses the term; it also drops terms the glossary or an earlier suggestion already has, under plural, hyphen or bracketed-abbreviation spellings.
- A suggestion is a stored proposal (`agent_proposals.kind = 'glossary_term'`, source `publishing`), so it has the inbox row, the out-of-date check, the journal row and Undo. Accepting runs the same code as `glossary.add` and `glossary.update`.
- At most twenty wait at once. The switch is `AiFeature::Glossary`, on by default, under the monthly cap.

## Why
Indexing happens on every save and includes drafts, whose words must not reach a public page and would be paid for repeatedly; publishing is when a page's terms become the site's. A scan table rather than the `post.published` event: the event does not fire when a live page changes, and could not cover pages published before this. Rejected: adding terms without approval (a wrong definition would be public), and drafting definitions from the model's own knowledge (nothing to check them against).
