## The assistant's cards can be closed
- Errors, notices, plans, questions and changes that wait for a yes have a cross, on the page, in the floating pane and on the phone. Closing answers nothing and applies nothing; "Closed · Undo" brings the card back (`components/admin/assistant/Closable.tsx`).
- A closed question or change stays as one small line in its place that opens it again, and a change is still in the waiting list. "Accept all" leaves closed ones out, because they are not on screen to be read.
- An error folds by itself once a later message was answered. An answer that was cut off keeps the line "This answer was not finished", so a conversation never looks complete when it is not.
- What was closed is remembered in the browser (`lib/agent/closed.ts`), the last 200 cards.
- "Export for a post" moved into the answer's "More", with the other things an answer can become: the row under an answer wrapped onto a second line beside the open history at 1024px.
