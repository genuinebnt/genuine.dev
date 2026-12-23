# ⌘K is one window: results, their actions and the assistant take turns in it

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
The owner asked for ⌘K to have the assistant inside it, the way Raycast 2.0 does (board `docs/redesign/Refresh54-Palette-one-window.html`). The palette could only open a row; everything else that can be done with it meant going there first. An answer longer than a few lines, a page action or a scheduled post left the palette for the panel or the Library.

## Decision
The palette is one window with four faces: results, the actions of a row (a second ⌘K), the assistant (⇥) and the schedule form. The reducer in `lib/search/palette.ts` holds which one shows, and Esc goes back one step.

What can be done with a row is a list from one pure function, `rowActions` in `lib/search/rowActions.ts`. The ⌘K list, the phone's ⋯ sheet, the footer and the direct keys all read that list, so an action has one name, one key and one condition wherever it is offered.

A question asked in the palette is an ordinary conversation of the assistant's (`lib/agent/ask.ts`), with the page behind it as context, answered in place and listed under Earlier. The panel opens it when it is to be carried on. Commands that need the assistant to act on the site still open the panel, because their approval cards live there.

The cards above the results show live facts only, from requests the bell and the analytics page already make. Nothing the assistant wrote appears there or in the results.

## Why
A second window for the assistant, or a separate menu component for actions, would have repeated what the palette already has: a box, a list and keys. Approvals were not brought into the palette, since two places that can approve a change is one too many.
