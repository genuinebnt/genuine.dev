# The finished text of a post with waiting changes is worked out by the tools on the server, and nothing is saved until Apply

- Date: 2026-12-22
- Status: ✅ accepted

## Context
Several suggestions for one post were several cards, each showing a fragment. The owner asked to read the result and answer once (`docs/redesign/ReadFinished.html`). That needs the text with some of the changes in it, where each change stands in that text, which changes exclude each other, and, after Apply, which row of the journal belongs to which suggestion.

## Decision
`POST /admin/agent/finished` takes the words of a document and the waiting calls, each with `keep`, and returns the finished words, a place for each change and the ones that are not in the text with the reason (`infra/agent/finished.rs` over the pure fold in `domain/finished_draft.rs`). Each call is worked out by the code of its own tool, in the order asked, so what is on screen is what Apply makes. The route reads and writes nothing.

Apply is not a second write path: the browser answers the same waiting calls through `answerWaiting`, in the same order, and Undo is the journal's undo. `action_journal.call_id` (nullable, additive) ties a journal row to the call it was made for.

The browser marks the places by putting a pair of private-use characters around each before the site's own renderer draws the text, and compares the result with the same text drawn without them. A pair that would alter the page (inside an address, a table, a drawing) is moved out to the whole block, and a change that still cannot be marked is only listed. The renderer stays unaware of it.

Which changes start ticked is decided by comparing the old and new words (`lib/agent/finished/kinds.ts`, and the dictionary on the server for typing slips), never by the tool's `why`, because the words of a suggestion can come from a page a stranger wrote (docs/AGENT-THREATS.md). Whatever is not surely small waits for a look.

## Consequences
A tool that changes the words of a post has to be added to `TEXT_TOOLS` in `lib/agent/finished/read.ts` and be known to `finished.rs`; until then it keeps its own card. A change left out stays waiting on the server until the screen is closed, so it can still be put back; closing the browser before that leaves it waiting, which is the safe side.

## Rejected
Applying everything to a hidden copy and showing a diff: it needs a second place to save, and the marks would come from a text comparison instead of from the changes themselves, so one change could not be taken out by itself.
