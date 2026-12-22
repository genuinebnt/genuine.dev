## A page of everything the assistant changed, and Edit before allowing (§56, §59)

- `/admin/assistant/changes` lists every run that changed something, the latest first, each with the Undo, Undo to here and Undo run its answer carries. It is reached from the Inbox and from ⌘K. `GET /admin/agent/journal/runs` serves it, 20 runs at a time.
- An old change whose before and after were already cleared is named without an Undo that could only fail.
- A change to a draft's words that waits for you has "Edit": change the words, then allow it. Only the words can change, and the assistant is told what you allowed (ADR 2026-12-22-edit-a-change-before-allowing, contract 0.13.0).
- "Accept all" sends the words you typed on a card, not the ones suggested, and an answer that did not arrive brings the card back with your words still in it.
