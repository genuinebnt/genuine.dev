# A post with no chosen cover gets its own drawing, not its topic's

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the last fallback sentence of ADR-093 ("A post with no chosen cover draws its topic's existing animation")

## Context
A post with no `metadata.cover` drew its topic's animation (`.cov-*`, five drawings in all). Sample posts had their covers withdrawn, and Rust and Performance were folded into Systems, so on the live site 28 of 29 posts had no cover and 20 of those were Systems: Home, Most read and Articles showed one animation again and again. The owner asked why every article has the same one.

## Decision
`withDefaultCovers` (`frontend/lib/cover/defaults.ts`) fills `metadata.cover` for every post that has none, where the posts are fetched (Home, Articles, the Featured preview; the editor and calendar previews use the same rule through `useDefaultCover`). The drawing is the best catalogue match for the post's title, summary, tags and glyph that no other post is using. Picks are made oldest first, so publishing a post does not change older covers. Nothing is written to the database, a chosen cover is never replaced, and a stored motif the catalogue lacks counts as no choice.

The topic animations are deleted. A topic's `cover` value stays as the family its posts' automatic covers lean towards.

## Why
- The rule also covers every post written later, which assigning covers to the current posts would not.
- Writing picks into `metadata` would change the owner's documents and need the catalogue in the backend.
- Choosing per post by a hash alone lets a series of posts on one subject land on the same drawing; choosing across the list does not.
- The catalogue stays out of the public client bundle: the pick happens in server components.

## Trade-offs
Unpublishing a post, or retitling an older one, can move the automatic cover of a post published after it. Choosing the cover in the editor pins it.
