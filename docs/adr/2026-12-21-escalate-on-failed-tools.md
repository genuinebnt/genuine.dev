# An agent that may move up a size does so when its tools fail twice in a row

- Date: 2026-12-21
- Status: ⛔ superseded by 2026-12-22-verifier-gates-proposals
- Supersedes: none

## Context
Plan §18 and §69: "escalate one tier when the verifier fails twice". There is no verifier yet (§16), so there is nothing named a check to count. The run already has one signal that the work is going wrong: a tool result that is an error, which `max_consecutive_tool_errors` ends the run on (3 by default).

## Decision
Escalation is per agent and off until the owner turns it on (Settings > AI > More models). An escalating agent runs through `Escalating` (agent-runtime `router`): before each model step it counts the tool results at the end of the conversation that are errors with no success between them; at two or more, that step asks the next size up (`fast`, then `balanced`, then `deep`; an extra model counts as its own size), and the step after a tool that worked goes back to the agent's usual models. The stronger chain is one route with the main model behind it, like any tier route. An agent already on the biggest size, or whose next size is switched off, does not escalate. Visitors' agents never do. Stored under `site_settings.ai_agent_escalation` as a list of agent names.

The routing table by "kind of task" is the table of agents: each agent is a kind of work with its own model, fallback and this switch. Entry points that are not agents (alt text, tags, summaries) pick their model elsewhere and are not in the table.

## Why
It uses a signal that exists and that the owner can see in the run line, costs nothing for an agent that is not failing, and cannot loop: it moves up one size for a step and the run's own error limit still ends it. Rejected: an LLM router (a cost and a failure mode for a choice we know, plan §18); escalating on a model's own refusal (a different problem, and the fallback chain already handles an unavailable model); waiting for the verifier (the table would stay unbuilt).
