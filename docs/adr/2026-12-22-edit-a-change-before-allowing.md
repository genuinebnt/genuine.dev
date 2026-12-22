# The owner can reword a change before allowing it

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A change that waits for the owner could be allowed or refused. When one word was wrong, the owner refused it and asked again.

## Decision
- The owner's yes may carry words: `POST /admin/agent/runs/{run}/decision {call, approve, words}`. The server puts them in the
  one argument that holds the words (`replacement` of `docs.replace_text`, `markdown` of `docs.append_text`) and leaves the rest
  of the call as it was asked (`infra/agent/reworded.rs`). Any other tool refuses an edited yes.
- The core's `OwnerDecision` event carries the changed arguments (`edited`, contract 0.13.0), so a replay of the log runs what
  was really run. The model is told, as the owner's own message, that the change was reworded and how it now reads.

## Why
The browser sends words, not arguments, so an edited yes can never point at another draft or passage than the card showed. The
tool checks the new words as it checks its own. Standing approvals ("always allow this") were left out: they need the tool
fingerprints of plan §59 and the owner's decision on how much may run alone.
