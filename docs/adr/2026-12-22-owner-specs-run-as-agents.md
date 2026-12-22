# A spec the owner turns on runs as an agent under its own name

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (narrows "a stored spec is a draft, nothing turns one on" in agent-specs-editor)

## Context
Settings → Agent specs saved specs as append-only drafts, but the runtime only ran agents its contracts declare, so a saved spec did nothing. Board A11 draws a "Turn on" step.

## Decision
`PUT /admin/agent/spec-agents/{name}` with `{version}` turns a stored version on; `DELETE` turns the name off; `GET /admin/agent/spec-agents` lists what is on (kept in `site_settings.agent_specs_on`, read back at boot by `SpecAgents::restore`). Turning on refuses a version whose spec checks fail (the same `spec_check`) or whose model route this site does not have. A turned-on spec is an owner agent under its own name: it is in `agent_names`, so routines, workflows and the routing table see it, and `owner_roster(agent)` compiles it with `Domain::compile_spec` of the assistant domain, which applies the audience's caps and the same tool exclusions as a declared agent. A spec cannot take a name a contract declares, nor give itself a ceiling above the owner's (compile refuses both). Visitors never get one. Runs already going keep the version they started with; a new version is saved, then turned on.

## Why
It reuses the one compile path, so a stored spec is held to the rules a contract's agent is. Rejected: letting a spec replace a declared agent (it would change the assistant under a name the owner trusts), and running specs in the same turn they are saved (turning on is the owner's deliberate step). Not built: "Run on sample tasks" (no eval cases are stored), a spec version recorded on every run, a picker for starting a chat as a spec agent.
