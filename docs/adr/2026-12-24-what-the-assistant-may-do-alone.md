# What the assistant may do alone is a choice per tool

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
What the assistant did without a card was fixed in code: a few changes to drafts and ideas in Auto mode, everything else on a card.
AGENT-PLAN §67 (M286), §59 and §42 ask for a control the owner turns, an "always allow" on the card itself and a look at what a
choice would have done before it is made. The owner said "Add all" (2026-12-24).

## Decision
- `agent_dials` holds one row for each tool the owner made a choice about: `suggest` (always a card) or `do` (no card). A tool with
  no row behaves as it did before, so nothing changes until the owner chooses.
- Only the tools in `dials::MAY_BE_DONE` can be chosen: changes to drafts and ideas that Undo takes back. A test holds that list to
  the risk the contracts declare. Publishing, deleting, sending and settings are not in it.
- A row keeps a fingerprint of the tool as it was (description, arguments, risk). When the tool has changed, "do" no longer counts:
  the card is back and Settings says why, until the owner chooses again.
- The choices a run began with are stored on the run (`agent_runs.standing`), so a restart carries on under the same ones and a
  change in the middle of a run does not reach it.
- They count in the owner's own chats. Routines, the inbox and outside clients still ask every time.
- A run that has read outside text asks, whatever was chosen.
- Before "Do it" is saved, the owner sees what the last 30 days would have been: how many times the tool was used, and the latest.

## Why
- One switch for everything would have to be set by the riskiest tool in it.
- A level per tool over the whole registry would show a hundred rows, most of which may never be loosened. The list is short because
  the promise is short.
- `suggest` wins over Auto mode: a choice about one tool is more exact than a mode for a whole chat.
- Reading the choice at each call instead of keeping it on the run would let a replayed or resumed run decide differently from the
  one that is written down.

## Consequences
- A new tool that changes drafts is asked about until it is named in `MAY_BE_DONE` with words for Settings.
- A change to the wording of a tool resets the owner's choice for it. That is meant: the words are what was agreed to.
