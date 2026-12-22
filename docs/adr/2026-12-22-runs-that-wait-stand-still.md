# A run that waits stands still, and goes on by itself

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: ADR-132 only where it says who keeps `paused_at` and `paused_ms`

## Context
A review of the assistant found one cause behind several faults: waiting was treated as running. An Allow card left alone for
six minutes ended the run with "ran out of time". A run stopped by the monthly AI cap ended for good when nobody was there to
resume it, and the time it stood still counted against it. A run that waited held one of the few run slots, so three open cards
kept a fourth question from starting. A restart replayed a chat under the default rules rather than the mode it was started in,
so an Auto run could not be carried on, and a run that was carried on well was still given up after a few restarts.

## Decision
- **The clock.** `Run::step` stops the run's clock on entering `Paused`, `AwaitingOwner` or `BudgetStopped` and starts it on
  leaving (`Run::stands_still`). No event handler touches `paused_at` itself. After a restart the driver sets its clock on from
  the last logged step (`Clock::carry_on_from`), so the time the server was down is not run time either.
- **The cap.** The driver of a budget-stopped run asks the budget again every 20 seconds and applies `BudgetRaised` itself; the
  inbound message of that name is gone, because nothing sent it. The jobs snapshot says `out_of_budget`. Nobody waits for budget
  on a visitor's question, a workflow step or a child run, so those are ended with a reason instead.
- **The slots.** The hub counts a run as working unless it is parked: held, or waiting for the owner or this browser with no
  other call under way. Only working runs take a slot and hold up a shutdown.
- **The mode.** `agent_runs.mode` keeps the chat's mode, and a restart shapes the run by it. A run that has gone on for five
  minutes after a restart gets its count of restarts back. A question refused before it started leaves no run and no turn.

## Why
One rule in the reducer covers every waiting state, including one added later, and the property tests check it for every
sequence of events. Rejected: a longer time limit (a card may wait overnight), and a "resume" button for the cap (the run is
the owner's question; they should not have to come back to it twice). Polling the budget is a cheap read and needs no signal
from the three places that can raise the cap.
