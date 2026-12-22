# The words of a change are shown while the model writes them

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the part of [ADR 2026-12-22-assistant-presence](2026-12-22-assistant-presence.md) that shows words only once the save lands

## Context
A rewrite takes a model ten seconds or more, and until its save landed the editor showed only a ring. The owner asked for the
words to appear as they are written, which is what the board draws. The model sends a change as the arguments of a tool call,
piece by piece, and nothing passed those pieces on.

## Decision
- A new frame, `composing { tool, call, json, first }` (contract 0.12.0), carries each piece of a call's arguments. The runtime
  sends it only for tools that propose a change, never for reads. The log does not keep it: the finished call is what counts.
- The browser reads the half-written JSON (`lib/agent/composing.ts`), and draws the new words as decorations over the draft
  (`components/editor/agent/useWriting.ts`). The draft itself changes only through the save, as before.
- The pieces count as activity, so a long change is not cut off as a stalled answer. They do not count as something said, so a
  model that fails halfway can still be tried again.

## Why
The presence ADR rejected writing tool arguments into the editor, because that would be a second writer. Decorations keep that
rule: a stopped, refused or failed change leaves nothing behind, and typing in the ringed passage takes the words away at once.
A frame per piece is small next to the text frames of an answer, and a client that does not know it skips it.

Costs: `docs.replace_text` and `docs.append_text` are shown; a call that inserts a whole block still appears when it lands,
because half a `:::` block is not a picture. A provider that sends arguments in one piece shows them in one piece.
