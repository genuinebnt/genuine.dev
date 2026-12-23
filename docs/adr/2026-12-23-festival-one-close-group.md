# A scene beside a title is one close group with a reason for everything in it

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-parts-of-more-pages)

## Context
The scenes beside the titles of Articles, the Library and the calendar used all the room the row left. On a wide screen a sledge, a tree and a letter box stood hundreds of pixels apart, each for no reason. The owner: "things closer and no need to spread out and sled is just sitting there random?". Light and dark also differed only in colour.

## Decision
- `room` (`lib/festival/page.ts`) is at most `TOGETHER` = 540 px wide, at the end of the row, for every festival and every world.
- What stands there is one group that tells one thing, with air between its parts so that each is seen whole ("Dont cramp too much"): a dog pulls the sledge to the letter box, a family sits at the new year's dinner, somebody sits by the fire next to the telescope. Two like things do not close both ends.
- `room.floor` is the top of the card under the row, so the group stands on that card and not in the air over it.
- Festivals hang nothing from the header beside Home's headline: `Costume.fromHeader` is left to the worlds.
- Snow, petals and leaves lie only on things with an edge. A button that is only a word is no longer one of the page's parts (`LAIN_ON`).
- What stands on a card asks `standingRoom` first. Where words are right above both ends, as over the first part of a series, there is only short grass.
- Night has its own light in every scene (a lamp, a lit window, a fire, the moon), and day leaves out what only night explains: single stars.

## Why
A narrower scene could have been scaled up to fill the row, but then it is a banner, and it takes the eye from the title. A rule in each costume was rejected for the width and the bare buttons, because every new festival would have to remember it.
