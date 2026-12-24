## Waiting messages survive closing the tab; a conversation can be paused and copied
- A message sent while four answers are being written, or behind one in the same conversation, is kept on the server and starts by itself, also when the tab or the computer is closed. Several can wait behind one answer; "Cancel all" puts them back in the box (ADR 2026-12-24-the-server-keeps-the-messages-that-wait).
- Pause and Resume in the list of conversations: the answer being written holds at its next step and nothing that waits there starts.
- "Make a copy" goes on in a second conversation from the same point; the first stays as it is. The copy shares the earlier turns, so nothing is stored twice.
- The list reads itself again while a conversation in it is at work, so "running" turns into "done" without a reload.
- A conversation's other ways (‹ 1 / 2 ›) are now in the content backup and come back in the right order.
- On a phone the microphone and Send stay at the end of the message box when its controls take two rows, and the words "queued", "editing" and "branch" above the box have their own small type again.
