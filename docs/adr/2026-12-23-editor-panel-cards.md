# The editor's right panel is made of cards on one grid

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the look in ADR 2026-12-23-editor-inspector-sheet (how settings are listed, found and folded stays)

## Context
The first right panel was rich but repeated itself and lined up with nothing. The flat sheet that replaced it was tidy, and the
owner found it "a little downgrade": they want the pictures, colour and motion of the first in the order of the second.

## Decision
- Everything sits in a card (`.ed-group`), and every card, tile, gap and padding is a multiple of 4px. The two sizes that
  repeat are named once in `styles/_inspector.scss`: `$pad` inside a card and `$gap` between cards.
- A setting (`Property`) and a section (`Fold`) start with a coloured picture tile (`SheetIcon`). A tile's colour belongs to
  its subject, so the same subject looks the same in Document, Checks and Block.
- `ReadyCard` is the only word on readiness: a ring that fills as passes clear, and the five passes as steps. In Document a
  step opens that pass in Checks. Both tabs read the same passes through `usePasses`.
- An action is a bordered button. A value stays plain text until it is pointed at.
- Motion answers a press or shows a value arriving (ring, steps, counts, a section opening), with the motion tokens only.
- Outline and History on the phone are two cards of the same kind above the form.

## Why
- Colour and pictures let the eye find a row without reading its label, which a list of names and values does not.
- What every document needs is still always in sight and the rest folded, so the panel did not grow back to its first height.
- Rejected: keeping the sheet and adding colour to it. Without edges the rows had nothing to line up against.
