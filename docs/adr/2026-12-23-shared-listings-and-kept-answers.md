# Listings are shared, and slow answers are kept by what they were made from

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: nothing (extends the in-process cache in front of `ContentRepository`)

## Context

Sixty addresses were measured on two cores, each alone and then under six readers while `/healthz` was asked beside it. Two stood out.
Every feed took 320 ms, because every post's text was rendered for readers even when the feed carries summaries. The glossary's list of
uses took 110 ms on a thread that also answers other requests, and `/healthz` waited 200 ms for it. The list of terms, which every article
asks for, was no better: Postgres counted each term's uses with a regular expression over every post, half a second on the live site.
Behind both, each request copied the full text of every published post out of the cache, only to read titles and dates.

## Decision

- `ContentRepository::list_published_posts` and `list_published_by_kind` return `Listing`, an `Arc<[Document]>`. A request borrows it.
- A feed renders a post's text when it carries it, after choosing which posts it lists.
- `KeptGlossary` keeps the glossary's two public answers, the terms with their counts and the list of uses, under a hash of what they were
  made from: every term, and of every post its address, title, topic, times and length (a rename leaves the time of change alone). One
  search in Rust gives both, where the count was a second rule in SQL. Nothing has to remember to clear it. Requests that arrive while
  they are being made wait for that one, and the work goes through `cpu::run`.

## Why

- A key made from the inputs cannot go stale the way a cache cleared by its writers can, and posts have many writers.
- Rejected: keeping finished feeds. With summaries one takes less than a millisecond, and one with full texts is rendered while the
  worker's other requests go on elsewhere.
- Rejected: a second Tokio runtime for slow work. After this change nothing among the sixty holds a worker for longer than a few
  milliseconds.
