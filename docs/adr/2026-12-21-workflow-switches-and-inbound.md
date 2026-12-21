# Workflow switches and the inbound trigger

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §45 asks for one switch to pause every workflow, quiet hours, a share of the monthly cap for background work, jitter, version history with rollback and an inbound trigger. The run classes of the capacity work already keep routines behind the owner's own runs and pause them while the owner types; what was missing is the owner's own switches and a way in from the owner's tools.

## Decision
- The claim pass asks one question first, `admission(now)`: paused, quiet, share spent or open. Paused **drops** slots that come due by themselves (a note says why) so pausing a month does not become a flood on resume; quiet hours **hold** them (they stay due, the missed-run rule then judges them); a spent share skips new starts and lets runs under way finish. A press of Run and a run already asleep are never dropped. Switches are one `site_settings` row, not part of the AI features blob, so the editor lanes that own that blob are not touched.
- Jitter is a function of the slot key (0 to 45 s), so a restart does not move a slot and the next time of a once-a-minute rule is never passed.
- A restore is a save of an old definition: a new version, checked by today's rules, so history only grows and a restore can be restored.
- An inbound call is a slot like an event: the unique key is the caller's `Idempotency-Key`. The token is `wfk_` plus 64 hex characters, shown once, kept only as a SHA-256, compared as hashes; every refusal is the same 404; 30 accepted calls an hour per workflow (counted from the slots, so no counter to reset). The body is at most 8 KB and reaches the steps inside `{{event}}` with a line saying it is data from a caller; a step still cannot publish, send, delete or deploy.

## Why
Dropping on pause and holding on quiet matches what each switch means: "stop" versus "not now". Counting the hourly limit from slots and the hash from SQL equality keeps the feature to one table. A direct `tool` step was left out again: every tool already runs through an agent step with its tier, Allow card and journal, so a second path would only add a way to get a policy wrong.
