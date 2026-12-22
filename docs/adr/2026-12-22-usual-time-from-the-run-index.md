# The usual time of a run is read from the run index, not kept in a table of its own

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §53 asks for a small `run_stats` table (p50 and p90 per agent and tool, last 30 runs) so a long wait can say "usually 2 to 4 min". The run index already holds when each run started and ended, which agent it was and how it ended, and the run log holds each model step's cost.

## Decision
`GET /admin/agent/estimate?agent=` answers from a query over `agent_runs` and `agent_run_steps` (infra/agent/run_stats.rs): the agent's last 30 finished runs that did not wait for the owner's answer to a card, kept if they took at least 10 seconds, with the 50th and 90th percentile of their duration and the middle one's model cost. Fewer than 5 such runs give no estimate. The chat shows the range after 10 seconds of a run, never a percentage. There is no table, and so nothing to keep in step with the log; per-tool durations are not read (a `tool_result` step does not name its tool, and a tool that waited on the owner would measure the owner).

Plan first (C2) is a flag on the start request. It adds a note to the turn telling the model to answer with a numbered plan and call no tool; the chat shows the plan with the usual range and cost and a Run the plan button that sends "Go on with the plan." in the same thread. A plan is one assistant turn like any other, so changing it is typing in the box. Saving a plan as a workflow is not built.

Partial results (C4) reach the chat as cards: a `partial` frame whose content is `{title, items: [{label, detail?}]}` is shown while the run goes; any other shape is ignored as before. `research.ask` is the first tool to send one, listing the posts its helper has opened.

## Why
The numbers cannot disagree with the log they come from, and a table would be one more thing to migrate and trim. Rejected: showing a percentage or a single estimate (the history is a spread, and the words must not claim progress that is not happening); deciding by itself when a plan is needed (it would ask the owner questions before every long request; a switch for the next message is the owner's call).
