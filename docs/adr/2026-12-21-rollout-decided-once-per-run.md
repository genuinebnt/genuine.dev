# A tool or model may be on for a share of runs, decided from the run's identity

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §36: each tool and each model route has a switch and an optional percentage rollout, so a change can be tried on a few runs before all of them. The switches were on or off only (ADR kill-switches-refuse-at-the-call).

## Decision
A tool or model is on for `percent` runs in a hundred, 1 to 100; 100 is everyone and is stored as no entry, and off stays the existing off list, which beats any share. A run is placed by hashing its identity with the thing's name (`in_rollout`, FNV-1a then one round of mixing, remainder of 100), so the same run always gets the same answer, a run never gains or loses a tool halfway, and the runs a 10 % rollout reaches are among those 25 % reaches. A tool is refused at the call, as a switched-off one is (`ToolSwitches::is_off_for`, which defaults to `is_off`, so hosts that have no rollout are unchanged); the approval check before a call has no run to place and only asks the off-for-everyone switch. A model is left out of the run's route when the run's assistant is built: that draw is a fresh random key, because the run has no id yet at that point, and it is made once per run. Shares are kept in `site_settings.agent_rollout` and travel on the existing switch calls (`percent` beside `on`).

## Why
A share that depended on anything but the run would flap: the same task would have a tool on one turn and not the next. Hashing needs no table and no clock. Rejected: a random draw at every call (flaps); a rollout by time (the owner's question is "how many runs", not "since when"); a separate percentage endpoint (the share and the switch are one decision on one row).
