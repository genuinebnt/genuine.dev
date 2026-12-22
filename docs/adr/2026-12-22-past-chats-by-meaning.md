# Past chats and runs are searched by words and by meaning, with one vector per turn

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (it extends ADR-206, which searched them by words only)

## Context
Posts and memories are found by meaning; past conversations were found only by the words used in them (ADR-206). Routine runs are turns of a conversation too, so one index covers both.

## Decision
- `agent_turn_vectors` has one row per finished turn: the vector, and the model that made it. Vectors of two models are never compared. The row goes with its turn.
- `turn_search` runs the word search and the meaning search and joins the two orders by reciprocal rank fusion, as posts and memories do. Missing vectors are made in the background, a batch at a time, when a search is made.
- The scan is exact, for the reason in ADR 2026-12-22-hybrid-retrieval-exact-scan.
- Without a key, with the Passages switch off, or when the provider fails, the words answer alone.

## Why
The text of a chat goes to the embedding provider for this. It is the provider the owner already chose for posts and notes, and the same switch turns it off. The lowest similarity counted as a match (0.45) is a guess: there was no live key to measure it with.
