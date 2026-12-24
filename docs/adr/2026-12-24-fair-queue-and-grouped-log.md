# A fair queue for model calls, and a run log written in groups

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (adds to 207b in ARCHITECTURE.md)

## Context
Model calls that waited for a slot were woken all at once and the owner's always went first, so under steady use a check or a routine
could wait until its patience ran out. A hub with every slot taken refused the owner's fifth question while a routine kept its own.
Every step of every run was one transaction, and the next model call waited for it. The owner asked for the speed items of
AGENT-PLAN §8 and §37 on 2026-12-24 ("Lets add it").

## Decision
- `agent_runtime::limit` keeps one line per class and hands out slots by start-time fair queueing with costs 1, 2, 4 and 8. A class that
  was quiet starts from the charge of the last one served, so it is owed no burst. The slot kept for the owner stays.
- An interactive launch into a full hub sets one working background run aside. It takes no slot, finishes what it is doing and holds in
  `Inbox::turn` before its next model call, until there is room or two minutes have passed. The driver listens for Stop meanwhile.
- `RunStore::submit` hands a record over and returns a `Receipt`. The driver goes on without waiting only when a model call is all that
  follows, and asks for the receipt before anything is done with the answer. Every other step is kept before it is acted on.
- `GroupedRunStore` is the only writer of live runs: it keeps whatever was handed over since its last write with one statement. It never
  waits for a group to fill. A group in which one record is refused is written one by one, so each run gets its own answer.
- `EarlyConnection` sends a bare `HEAD` to the provider's host through the client the model calls use, when the owner starts to type.

## Why
- Cancelling a background run and starting it again from its log was rejected: it throws away the model call it has paid for.
- Writing the log a fixed few milliseconds behind was rejected: it delays a lone run, and a busy moment makes groups by itself.
- Writing fully behind the run was rejected: a crash could then lose the record of an answer that had already changed something.
- Keeping a connection open all day was rejected. It would be opened again every 90 seconds for a question that may never come.
