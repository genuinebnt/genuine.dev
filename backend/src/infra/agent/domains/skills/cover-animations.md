---
name: cover-animations
description: How a post's cover animation is chosen: a catalogue id plus an integer seed, nothing else. Load when asked to suggest, judge or add a cover animation.
tools: []
---
# Cover animations

## Overview
A post's cover is `metadata.cover = { motif, seed }`. `motif` is an id from the cover catalogue; `seed` is an integer that fixes the arrangement, speed, density and secondary tint. Nothing else is stored or accepted, so a model can never put markup on a page: it names an id and a number. With no choice, the post gets its topic's animation. The rule is ADR-093 and the catalogue is described in [docs/redesign/COVER-CATALOGUE.md](docs/redesign/COVER-CATALOGUE.md).

## When to use
- The owner asks for a cover idea for a post, or whether the current one fits.
- Adding a new animation to the catalogue (read the catalogue document first).
- To give a post a cover, call `docs.offer_covers`: it puts three drawings that fit the post in front of the owner, who picks one. You choose none yourself and set none. For a judgement, name an id and a seed in your answer.

## Process
1. Read the post's title, headings, tags and summary. The catalogue ranks by those words: each entry has concept keywords, and any one appearing in the article makes it a candidate. The topic is only a 0.6 hint.
2. Choose an animation that shows the post's own concept, not a generic shape. If two fit, take the one whose idea is the post's main claim, not a side example.
3. The id must exist. An id with no drawing falls back to the topic's animation, and a retired id is mapped to the one that replaced it, so do not reuse an id from memory: take it from the catalogue.
4. The seed is any integer from 0 to 4294967295. The same post always gets the same default seed; propose another only to change the look, and say so.
5. Say why in one sentence tied to the post's words, and offer one alternative at most.
6. For a new animation: one group is two files (the catalogue rows and the drawing), keyed by the same id; it is drawn in the standard frame, time-based only (CSS keyframes), cheap (a few dozen elements) and it must show the concept. The cover tests fail if an id has no drawing.

## Red flags
- An id invented because it sounds right.
- A seed outside the integer range, or a cover given as anything but id and seed.
- An animation chosen for looks whose idea has nothing to do with the post.
- A new animation that restates an existing one: near-duplicates have been retired before.

## Verification
The id is in the catalogue, the seed is an integer in range, and you can point to the words in the post that made the animation fit.
