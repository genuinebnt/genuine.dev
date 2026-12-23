# A festival draws one landscape under the words of ⌘K's cards

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-tools-and-progress-line)

## Context
The owner asked for a richer ⌘K in every theme. Its cards ("Continue reading", "Newest post", or the owner's three) change in number and in length of title. A first drawing stood in the room beside the words of the last card: with two cards or a long title there was none, and it shrank or went away.

## Decision
- ⌘K is a part of its own (`search`), apart from the other panels (`panel`), because its top edge has room for something to stand on.
- Every card is a part (`lead`) that knows the row it stands in (`Part.row`). `onFacts` in `lib/festival/onTools.ts` draws one ground along the whole row and shows each card its own stretch of it, with one thing standing in each.
- While such a festival is on, the cards keep a band of 38 px free under their words (`_search.scss`). What stands there is drawn smaller where words or the reading bar come near.
- `SearchRide` puts the line of the progress strip under the box, so each festival's traveller (`<festival>/strip.ts`) goes along it as the reader types.
- The keys named along the foot are parts (`key`).

## Why
A band that is always there needs no measuring to be safe, so nothing can end up over the words whatever a title says. Windows on one landscape look the same with one card as with three.
