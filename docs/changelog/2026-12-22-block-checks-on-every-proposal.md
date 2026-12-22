## Every proposal is checked against the whole draft (AGENT-PLAN §16 P3, §34 W11 and W21)
- Before a card is shown, the assistant's change is worked out on the whole document: a `:::` block it would break, a heading that would skip a level, a figure or image with no text, motion, contrast, colour literals and anything held wider than a phone go back to the assistant, at most twice, and are listed on the card if they stay.
- A change left in the inbox that would break a block is refused with the reason, since nobody is there to correct it.
- New read-only tool `docs.check`: the same rules on a saved document, or on a change before it is proposed. The reviewer agent can use it, and can now run code and open sources too.
- New rule in Checks and on the composer card: "It is wider than a phone screen" (a drawing with a fixed width and no viewBox, or a pixel width with nothing to let it shrink).
- The composer checks its answer where it will stand in the draft, so a heading level that does not fit is on the card.
- `TODO: you`, the line the assistant is told to leave where only the author knows, no longer counts as a forgotten placeholder.
