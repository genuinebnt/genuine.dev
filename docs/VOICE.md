# Voice guide

How the interface talks. Applies to every string a reader or the owner sees: buttons, errors, empty states, toasts.

- **Sentence case** everywhere. Mono labels in capitals are a style (`text-transform`), not how the string is written.
- **Buttons are verbs**: "Save changes", "Publish", "Copy link". Not "Submit", "OK" or "Yes".
- **Errors say what happened, then what to do**: "Couldn't save the card. Try again." Never "Oops", "Something went wrong" or a bare status code.
- **No jargon** in reader-facing text: "page" over "document" unless the owner's tools call it that; "link" over "URL".
- **Say "couldn't", not "could not" or "failed to"**, to sound like a person.
- **Empty states offer one action** and say what will appear there.
- **Status pills on the redesign boards** (`not saved`, `saved`) are the boards' own wording; change them only with the board.
- Check before shipping a screen: read every string aloud; if it sounds like a log line, rewrite it.
