# What a suggestion was based on is read from the run's log

- Date: 2026-12-23
- Status: ✅ accepted

## Context
A run that has read other people's words asks before it changes anything (ADR 2026-12-22-outside-text-marks-the-run). The card did
not say whose words, so the owner had to open the progress line of the answer to find out what to look at.

## Decision
- `infra::agent::based_on` names the sources of a suggestion from `agent_run_steps`, where every result that carried outside
  text is already marked. Nothing new is stored and the wire contract is unchanged.
- A suggestion is read up to when it was asked: what the run read later is not named on it.
- What cannot be read back (a step from another build, or a log deleted by age) is named as such. An empty answer means
  "only the owner's words", so it is never given for "unknown".

## Why
- The model could list its own sources, but it could also leave one out, and a page that tricks it would ask for exactly that.
- Storing the list on each suggestion would copy what the log holds and need a contract version and a migration.

## Consequences
- The sources of a suggestion that waits longer than the steps are kept (30 days unless changed) are no longer known.
- A change an outside program left has no run here, so its card says nothing about sources.
