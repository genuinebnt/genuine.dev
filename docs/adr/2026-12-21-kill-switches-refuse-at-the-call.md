# Kill switches refuse at the call

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
The owner needs to turn off one tool or one model that is misbehaving without a deploy (plan §36). A pack switch already
exists, and works by building the owner's roster without that pack's tools at the start of each run. Visitors' roster is built
once at boot and shared with the helper runs, so a rebuild-based switch cannot reach it or a run that is already going.

## Decision
Every tool the host registers is wrapped by `agent_runtime::switches::switchable`, which asks a `ToolSwitches` port at each
call and refuses a switched-off tool with an `Unavailable` error the model reads ("switched off right now, carry on without
it"). Its preflight refuses too, so the owner is never asked to approve a call that cannot run. A switched-off model route is
dropped from every agent's route when the run is assembled (`route_choice::without_switched_off`). Both sets live in
`site_settings` (`agent_tools_off`, `agent_routes_off`) and in memory in `KillSwitches`. A tool switch holds for the owner's and
visitors' runs; a model switch applies from the next run.

## Why
Checking at the call is the only place that covers runs already going and every audience without rebuilding a roster. The
tool stays listed to the model, so the owner's prompt names what is off and the refusal says so plainly. Rejected: rebuilding
the guest roster under a lock (resets the tool caches visitors share, and the helper runs hold their own clone); a
percentage rollout (not asked for; on or off is what a kill switch needs). The switches use `RwLock`, not `arc-swap`, because
the sets are tiny and read in the tool's own call path; swapping them atomically buys nothing here.
