# Assistant runs use database connections of their own

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §23 asks for a reserved pool share, so agent work cannot starve page requests. Pages, runs, routines and
drafting shared one pool of five connections. A few runs that write their logs and search the site at the same moment could
hold all five, and a reader's page then waited up to half a minute for one.

## Decision
- The API keeps two pools to the same database: `AppState.pool` for pages (`DB_MAX_CONNECTIONS`, 5) and `AppState.run_pool`
  for assistant work (`AGENT_DB_MAX_CONNECTIONS`, 3). The second opens nothing until a run needs it and closes a connection
  after a minute unused.
- The owner's runs, visitors' runs, runs carried on after a restart, routines, drafting, the glossary's background reading,
  the frame log and the routes an assistant's tools call query on the second. `RunPool` is a type of its own, so a handler
  says which one it takes.
- Handlers the owner's screens call about runs (the list, a conversation, Capacity) are pages and stay on the first.

## Why
- Two pools cannot take from each other whatever the code does. A semaphore over one pool would have to be taken around
  every query a run makes, and one forgotten place would undo it.
- Three is enough because a run spends its time waiting on its model. Postgres allows 20 connections in production, and
  the two pools and the change listener use at most nine.
- The caches in `AppState` (posts, site settings) are shared and refill on the pages' pool, so a run that reads a post no
  one has read since the last change uses a page connection for that one query. A second cache would show pages stale posts.
