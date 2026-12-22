# Assistant presence follows the run and the saves

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The owner approved the board "Assistant: motion and presence" (docs/redesign/AgentMotion.dc.html, AGENT-PLAN §32): while a run
works, the editor shows where it is, what it changed, and how to stop or undo it. The assistant changes a draft's words on the
server (`docs.replace_text`), and the browser already takes a server save in through the saved-elsewhere path.

## Decision
The presence layer only watches. It reads the run's frames (to ring the block a rewrite names) and its action journal (for the
count, the tree and Undo run), and it draws the change as the difference between the draft before and after the existing path
takes the save in. A browser action is ringed by a stage the action runner passes through (`lib/agent/presence/stage.ts`).
Marks, the ring and an Edit-mode proposal are ProseMirror decorations; they never enter the document.

## Why
One way into the editor keeps the conflict rules of working copies (the owner's typing is never overwritten), and motion cannot
change what is saved. Rejected: applying tool arguments to the editor as they arrive, which would be a second writer, and a new
server frame per edit. The cost: words fade in when the save lands, not token by token, and a live post's staged edit is not
animated.

Later the same day the words of a change came to show while they are written, with one new frame: see
[ADR 2026-12-22-words-shown-while-written](2026-12-22-words-shown-while-written.md).
