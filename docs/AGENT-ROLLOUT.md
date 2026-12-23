# Agent rollout, flags and rollback

Full reasoning in [AGENT-PLAN.md §47](AGENT-PLAN.md). This is the checklist form of how each capability was to be released; the assistant is live and its switches are in [AGENT-OPS.md](AGENT-OPS.md).

**Principle.** Every phase ships dark, turns on for one surface, and can be switched off without a deploy and without losing data.

## Stages for each capability

1. **Dark**: code present, no UI, no switch set.
2. **Shadow**: runs silently beside the existing path on real requests, results compared and hidden.
3. **Owner only, behind a switch**: visible to the owner when the master switch and the feature switch are both on.
4. **Default for the owner**: still off for the public companion, which is never changed by this work.

## Order of first releases and the exit check for each

| Step | What ships | Exit check before the next |
|---|---|---|
| a | Data-model prerequisites (§39): `documents.version`, revision `source` and `run_id`, `domain_events` | No user-visible change; save conflict tests; existing suites green |
| b | Read-only assistant in the editor (Ask mode, no proposals) | Evals, adversarial suite, B1 to B3 gates, a week of shadow without a budget breach |
| c | Proposals with Accept, Reject, Undo | Staleness tests; accepted-rate report; Undo run test |
| d | Auto-apply for drafts, **off by default** | Snapshot and grouped-undo tests; owner opts in |
| e | Memory with approval | Rejected memory never recalled; scope tests |
| f | Background runs and workflows | Background class yields to typing; auto-disable works; budget share holds |
| g | MCP and the web | Threat tests T3, T4, T9; red-team pass |

## Rollback

- **Master switch off**: all runs stop at the next step boundary; stored data stays and is read-only.
- **Bad prompt or spec**: roll back the version in Settings → Agents and skills, no deploy.
- **Bad release**: revert through the normal deploy (`just deploy-manual` or the Deploy page). Migrations are additive, so reverting code never needs a down-migration.
- **Replaced paths** (⌘K chat storage, "This week" brief logic) stay until the new path has passed its gate for a full week of use, then are deleted in the same change, after an export.

## Kill criteria (reviewed monthly)

- Accepted-proposal rate under 30% after a month.
- Cost per accepted proposal doubles.
- An adversarial test fails in production.

Any one switches the feature off and reopens the phase review before new work starts.
