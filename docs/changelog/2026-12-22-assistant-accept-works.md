## Accept works on every card, with Accept all and one Undo

- **Accept did nothing on suggestions kept from earlier.** The assistant panel showed suggestions left by a publish, a routine or another conversation, but sent the answer to the run they came from instead of to the stored suggestion. The server said "not found" and the same card came straight back. The panel, the Assistant page, the editor and the Inbox now all answer through `answerWaiting`, which knows both kinds.
- **Accepting several edits at once kept only one.** They were made side by side from the same version of the post, so the last save wrote over the others. Changes that wait for a yes are now made one at a time, and each save is refused and planned again when the post moved underneath it (ADR 2026-12-22-assistant-saves-from-the-version-it-read).
- **Accept all and Reject all** stand under the cards when two or more can go together. Publishing, sending, deleting and similar steps keep their own button.
- **Undo stands where you accepted.** What changed is listed in place with Undo for each change, and one Undo all for changes accepted together, in the panel, on a phone, on the Assistant page and in the Inbox.
- **An answer that does not arrive says so.** A dropped connection, a suggestion that no longer fits the text, or one already answered elsewhere shows a line of plain words instead of a card that comes back or disappears.
- In the editor, accepting one of several rewrites no longer turns the others down, and the next one is drawn by itself.
- The layout check now looks at the assistant with changes waiting and after Accept all, and knows that a count on its button's corner and suggestion chips on two lines are meant.
