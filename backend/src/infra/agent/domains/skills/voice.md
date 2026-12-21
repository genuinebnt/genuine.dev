---
name: voice
description: How the interface talks: sentence case, verb buttons, errors that say what to do. Load before writing or judging any string a reader or the owner sees.
tools: []
---
# Voice

## Overview
The rules for every string the interface shows: buttons, errors, empty states, toasts. They are the owner's, written down in [docs/VOICE.md](docs/VOICE.md); this skill is that file in the order you use it.

## When to use
- Writing or rewording a label, button, error, empty state, toast or notification.
- Judging whether a proposed string fits the site.
- Not for the body of a post: that is the author's own voice, and `editor-review` covers how it reads.

## Process
1. Write the string in sentence case. Capital letters on a mono label are a style (`text-transform`), not how the string is written.
2. A button is a verb: "Save changes", "Publish", "Copy link". Never "Submit", "OK" or "Yes".
3. An error says what happened, then what to do: "Couldn't save the card. Try again." Never "Oops", "Something went wrong" or a bare status code.
4. In reader-facing text, drop jargon: "page" over "document" unless the owner's tools call it that, "link" over "URL".
5. Say "couldn't", not "could not" or "failed to".
6. An empty state offers one action and says what will appear there.
7. Read the string aloud. If it sounds like a log line, rewrite it.

## Red flags
- A string that starts with "Error:" or ends with an exclamation mark to cheer the reader up.
- Two actions in one empty state.
- The status pills on the redesign boards (`not saved`, `saved`) are the boards' own wording: change them only together with the board.

## Verification
Check each string against the list in Process and say which rule a change follows. A string that breaks none of them is left as it is.
