# Decoration rests while an article is read on a phone

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
A phone showing an article worked all the time: the cover, the figure on the progress line and a theme's snow are redrawn sixty times a
second. With the Christmas theme on a phone slowed four times, standing still in the text cost 680 to 750 ms of work each second. The
owner agreed to calmer articles and wanted Home and the lists as they are.

## Decision
On a touch screen, inside an article, decoration rests four seconds after the last scroll, touch or key, and goes on with the next one
(`frontend/lib/readingRest.ts`). It covers the cover's drawing and the progress line (`lib/loops.ts`) and everything a theme draws, whose
own clock slows to a stop (`lib/festival/stage.ts`). Figures of the article itself never rest, nor does anything on other pages or with a
mouse.

## Why
Nothing is removed and nothing jumps: the motion a reader sees while moving is the same. Switching the themes off on phones, or drawing
them at a lower rate, was rejected: both change how the site looks, and a lower rate still keeps the processor awake.
