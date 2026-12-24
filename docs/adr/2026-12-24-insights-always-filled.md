# Insights always filled

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (narrows "quiet by design" of AGENT-PLAN §38 on two surfaces)

## Context
With nothing to point out, the Articles panel held one line of text and the Library's card went away, which moved what was
below it. The owner asked for both to always say something, and that the last three cards cannot be dismissed (2026-12-24).

## Decision
- A finding may be `Severity::Calm`: true, good to know, nothing to do. `infra::insights::highlights` holds the detectors that
  raise them, for the surfaces `articles` and `library`. They are stored, explained and switched off like any other, are never
  announced, never reworded by the model, and a low acted-on rate never offers to switch them off.
- `pick` gives calm cards only the places findings leave. Those that change with the site come first, then those that always
  hold; among equals the day decides (`agent_insights::turn`), so a place changes daily and not under the reader's eyes.
- Three highlights hold for any site with one published post, so both surfaces have three cards unless checks are switched off.
- The list answers `spare`: how many live cards wait behind the shown ones. The page offers Snooze and Dismiss only while one
  does. Dismissing a calm card puts it away for 30 days, or the panel would end with the same three for good. If fewer than three
  are live anyway (a finding was dealt with), the one due back soonest returns early. A dismissed finding never does.
- A visitor's three cards work the same way in the browser (`lib/articleInsights.ts`, `calm`), from the public posts only.

## Why
A card without a fact behind it would teach the owner to ignore the panel, so the free places hold facts too, marked "Good to
know". Computing them when the list is asked for was rejected: it would repeat the gather, and "Why", switches and setting
aside would each need a second way. Bringing dismissed findings back was rejected because the owner has answered them.
