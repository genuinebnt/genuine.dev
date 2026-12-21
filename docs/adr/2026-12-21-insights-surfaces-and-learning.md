# Insights are placed by subject and surface, notified once per run, and learn from dismissals

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
ADR 205 gave findings a `subject` and a list of `surfaces`. The second batch of detectors (graph, markdown shape,
operations, community, assistant, calendar) and the in-context screens (editor, graph, calendar, Settings, ⌘K) needed
rules for placing a finding, for telling the owner about it, and for the engine to stop repeating what is ignored.

## Decision
- A finding is placed by `subject` (kind and id) and by `surfaces`. The editor asks for surface `editor` narrowed to
  subject `post/<slug>`; the calendar's ghost slot is subject `slot/<UTC hour>` (the browser converts it to local time);
  an analytics mark is `day/<date>`. A finding that concerns several pages names them in a fact called `ring`, and the
  Graph rings those nodes in the browser: the server needs no graph filter.
- Caps are per surface and server side: 3, graph 12, calendar 4, palette 8. A Settings page shows the one finding about
  what it controls (backup, deploy, site); the page decides which detectors those are.
- New findings of warn or act severity are announced by the hourly worker only, as one notification of kind `insights_new`
  per run, never one per finding and never for a note. It is routed by a new `insights` event in `OwnerAlerts` (default
  tray). Routing it to the weekly digest is the "weekly summary to the owner": no separate email exists. A run the owner
  starts by hand does not notify.
- The engine learns from state events over the last 30 days: once a detector has had 8 cards shown, its rank is
  multiplied by `1 - 0.5 × dismissed share`, so it is quieter but never silenced, and when half of its cards were
  dismissed Settings offers to switch it off (the existing acted-on rule offers the same under 10%).
- Two checks judge, so they name their threshold: overlap between posts is the mean-embedding cosine similarity of at
  least 0.9 (`OVERLAP_SIMILARITY`); a cause is named only when one source supplies 40% of a day.

## Why
Putting the ring in the finding keeps one source of truth for the Library card and the Graph. Notifying from the worker
only avoids a mail every time the owner presses Refresh. Learning is a multiplier rather than a hide so one bad week of
dismissing does not remove a check the owner needs; the owner stays in control through the switch.
A contradiction is a rule over the claim index, not a judgment: two published posts' measured-figure claims with the same words once figures are removed (six or more words) and no shared figure; the newer post gets the card at confidence 0.5 and the wording says "give different figures".
Not done: outdated version mentions in prose, newsletter opens, best send day and churn
(no open or unsubscribe date is recorded), and the MCP resource `insights` (the MCP server is not built).
