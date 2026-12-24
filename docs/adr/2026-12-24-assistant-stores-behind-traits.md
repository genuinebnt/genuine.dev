# What the assistant keeps is reached through one trait per store

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Only the run log and the ledger had a port. Proposals, conversations, memory, search and usage were SQL in `infra/agent`, so nothing but this app's Postgres could hold them, and another product would have had to copy the code. The owner asked for the interfaces (AGENT-PLAN §71.1).

## Decision
`agent_ports::stores` has one trait per store. Each has a version in memory (`agent_testkit::stores`) and one in Postgres, and both pass the same cases (`agent_testkit::conformance`). The app picks its versions in `infra/agent/stores.rs` (`Stores`), which handlers take from `AppState` and workers are given; runs get `run_stores`, over their own connections. The rules of this blog (who may leave a proposal, what accepting one saves) stay in `infra/agent`, on top of the trait.

A Postgres version lives in `agent-store-postgres` when its table says nothing about posts, and in the app when it does. `agent_proposals` gained `target`, a copy of `slug` under a name any app can use; a trigger keeps the two the same, so the version of the app being replaced and one put back both still work. Pages are the app's own (`infra/page_index.rs`), and the trait only looks up: writing pages and their index stays with whoever owns them.

Conversations are two traits. `ConversationStore` keeps them and `TurnSearch` finds past turns, because a store that keeps turns need not hold vectors. The rules that are the same everywhere (which turns are one way of a conversation, which are versions of each other) are plain functions beside the trait, so no store writes them again. A summary says up to which turn it reads, not until when. What a clearing set aside in other stores is a list of ids it hands back on Undo, since a memory may be kept elsewhere: the clearing is written first, so nothing is ever in the Trash that Undo does not know of.

Memories are two traits in the same way, `MemoryStore` and `MemorySearch`. A change to a memory can carry a record: a value the store does not read, which stands if, and only if, the change does. The Postgres store hands it to a `RecordWriter` the app gave it, inside its own transaction, and that is how the assistant's journal row is written with the change (`JournalRecords`). A store without a writer refuses a record; it never drops one. What stays as SQL in the app: the move of a memory when its post is renamed, which is part of the rename, and the kept verdicts of the clean-up, which are a cache of the app's own.

Usage is `UsageStore`: write a request down, note whether anything came of it, say what the requests since a time came to by purpose, and forget old ones. Every budget (the month's cap, the readers' share, a day's searches and pictures, an audience's quota) is held against that one question. Its Postgres version stays in the app, because its table names the post a request was about; so does `stores::usage(pool)`, for the many places a request leaves from that have a pool and know nothing of the assistant.

`scripts/check-store-sql.py` fails when SQL names a store's table outside its store. What may, says why in the script: the backup, the export and the reports read whole tables, and a few statements join a turn with a row of their own. A product that keeps a store elsewhere has to replace those files, and the list says which they are.

## Why
- One trait per store, not one large one: a product can keep conversations in its own database and leave the rest in memory.
- Trait objects, because the choice is made when the app starts and a boxed future costs nothing beside a query.
- Filters are data (`ProposalFilter`), so a new question to a store is a field and not a method in three places.
- Rejected: renaming the column (the running version would fail during a deploy); keeping host words in the shared crate (its check exists so that another app can use it unchanged).
