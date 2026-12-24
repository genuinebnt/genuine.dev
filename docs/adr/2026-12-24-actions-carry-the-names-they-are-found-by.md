# Actions carry the names they are found by

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §41 asks for slash commands from the action registry. The registry (ADR 2026-12-22-ui-action-layer) held about forty
actions of the editor with no words a person would search for. ⌘K had six of them written out by hand, and the chat's `/` menu had a
fixed list of its own, so the two offered different things and a new button reached neither.

## Decision
- Every action of a surface has its names in one table (`lib/actions/editorNames.ts`, `CHAT_NAMES` in `lib/actions/chat.ts`), typed
  over the action ids: leaving an action out does not compile. An action that needs more than a name (a place, some words) says so.
- The chat is a surface with actions of its own (`lib/actions/chat.ts`); the composer that was used last registers it.
- `actionCommands()` gives the ones that can run on what is on screen. ⌘K lists them, and the `/` menu lists the chat's under short
  names and then everything ⌘K has, once something is typed.
- The commands run through `runAction`'s path, so a tier or an `enabled` rule holds however the action was asked for.

## Why
One list cannot drift apart from itself, and the compiler asks for the name when an action is added. Making names from ids was
rejected (`toggleMark` is four things to a person: bold, italic, strikethrough, code), and so was a second list for the chat.
