## Editor: what you cut waits in History
- `EditorRoom.dc.html` section 3, approved as drawn. A deleted paragraph of 12 words or more, a deleted block, code or picture, and the sentences an accepted Cut to N drops, wait under History, Cuttings: searchable, put back where they were, at the cursor, copied as Markdown or deleted (with Undo).
- The editor compares the page each time the author pauses for 1.2 s (`CuttingsKeeper`), so an edit, a move, a split or a new style is not a cutting, and undo, a paste or putting it back takes it off the list. A version restored or taken from another device adds nothing. No model is used.
- They are kept with the document (`document_cuttings`, additive migration; `GET/PUT/DELETE /admin/docs/{slug}/cuttings`), so they follow the author to the phone. Readers and review links never see them. Removing one only marks it.
- A cutting is written to an outbox in the browser before it is sent, so closing the tab or losing the connection right after a deletion does not lose it; a new document's cuttings are sent with its first save.
- On a phone, Details lists Outline and History, which open in the same sheet.
- History moved out of `LeftPanels.tsx` into `HistoryPanel.tsx`.
- ESLint refuses an effect that returns a scroll call: Chrome made those promises, and React then crashes calling one as the cleanup.
