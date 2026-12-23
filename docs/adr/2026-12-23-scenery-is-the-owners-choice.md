# Scenery is the owner's choice, and the worlds can take turns

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: ADR 2026-12-23-all-year-scenery, where it says that every reader picks their own

## Context
The owner wants the eight worlds to follow each other by themselves, and wants to decide the scenery alone: a list of themes in the public menu gives the surprise away. They may still want to hand readers the choice later.

## Decision
- `between` has one more value, `turns`: the worlds follow each other in the order of `WORLDS`. `turns` in the same settings blob says how often: `day` (to start with), `visit` or `hour`.
- `worldOnTurn` works out whose turn it is from a number alone: the day, the hour, or how many visits the reader has made. Nothing is stored for a day or an hour, so everyone on one date sees the same world. A day counts as 25 hours, or the same hour would have the same world every day.
- A visit is a page opened more than half an hour after the last one, counted in the reader's browser (`sceneryVisit`) and only with that pace. The server never learns it.
- The world is read once for each page, so it changes between pages and never in the middle of one. A holiday shows over the worlds as over any scenery.
- `readers_choose` lets readers have their own scenery, from the Appearance menu. It is off to start with. Off, that menu says nothing about scenery, the page does not hand it the settings, and a pick a browser kept from before does not count. `pickThatCounts` in `lib/festivals.ts` is the one place that says so.
- Readers keep the switch that stops the drawings from moving, whoever picks them.

## Why
A turn drawn at random would have shown one world twice in a row and could not have told the owner what comes tomorrow. Closing the tab as the end of a visit would never have come on a phone, which keeps a tab for weeks. Deleting the readers' picker would have meant building it again for the day the owner switches it on, and deleting the picks they made would have lost them.
