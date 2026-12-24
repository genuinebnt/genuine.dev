# Panels wear the theme on every card, and one switch says how calm the middle is

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: part of ADR 2026-12-24-themes-calm-in-articles (the list beside a series is no longer calm)

## Context
The calmer themes dressed only the first card of a stack, in the list beside a series too. The owner saw one strip of snow over a bare list there and found it out of line with the rest, while the calm middle was wanted.

## Decision
| | Calmer on (as it comes) | Calmer off |
|---|---|---|
| Panels left and right | every card | every card |
| Middle of a series, and its page on a phone | the first of a stack | every card |
| Article and its end | the first of a stack, figures a screen apart | every block |

- It is one place in `PLACES` (`calm`), the same for all 22 themes. `READ` in `page.ts` says which columns are read by their frames, `CALM` which of them the switch is about.
- `Part.isCalm` carries it to the drawings: nothing reaches into the block above, and no trifle on a card with little room. Without it a block follows the rule of all other cards (`isTooClose`), but still always wears something (`dressed`).
- How far apart figures stand is counted for each column by itself. A panel stays in sight while the article moves, so counting them together made its figures come and go.
- A world has something low for a card with little room (`lowRoom`): what lies along its edge, without the thing that stands there.
- `ScrollReveal` tells the theme when a block it held back has come (`announceBox`). Such an animation sends no event of its own.

## Why
A switch for each kind of column was tried and dropped: the owner wants one. Panels are short lists a reader glances at, and the middle is where they read.
