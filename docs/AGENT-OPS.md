# Running the assistant

For whoever looks after the server. How to use it is in [AGENT-GUIDE.md](AGENT-GUIDE.md), what can go wrong on purpose is in
[AGENT-THREATS.md](AGENT-THREATS.md), and the checks to run by hand after a deploy are in [AI-PROD-CHECKLIST.md](AI-PROD-CHECKLIST.md).

## Switches, from the widest to the narrowest

None needs a deploy or a restart, and none deletes anything.

| To stop | Use |
|---|---|
| Every AI feature | Settings, AI, Where it helps: "all off" on "For you" and on "For readers" |
| The assistant, or the readers' helper | Settings, AI, Where it helps, Audiences |
| Spending | Settings, AI, Overview, Monthly cap: a cap of 0 refuses every call |
| One pack, one tool, one model | Settings, Packs and agents; Settings, AI, Models |
| One routine, or all of them | Settings, Workflows |
| Outside clients | Settings, AI, Permissions, Outside clients: revoke the token |
| A single run | Stop on its card, or in the jobs tray |

A tool or model that is switched off refuses at its next call, also in runs that are already going.

## Limits

| Limit | Normal value | Where |
|---|---|---|
| Money per month, all AI | $10 | Budget |
| Readers' part of it | 25% | Audiences |
| Questions per visitor and hour | 20 | Audiences |
| One run | 24 steps, 12 minutes, 900,000 tokens, $0.50 | Limits; an agent's own numbers win where it has some |
| Preference changes a day | 30 | Changes |
| Reference searches, web searches a day | 20, 40 | Budget |

The time a run waits for your answer to a card is not counted.

**At the cap.** Runs stop with "budget" and nothing is lost: a paused run goes on by itself when the month turns or the cap is raised. Look at Budget first, which
splits the month by feature and by agent; one agent far above the rest usually means a routine that runs too often.

## Reading a run

The progress line under an answer opens to its steps, and shows the time and cost of the whole run. The full log is in the database (`agent_run_steps`) for 30 days, and the run's own row for a year:

```sql
select id, agent, state, created_at, ended_at from agent_runs order by created_at desc limit 20;
```

and as events from `GET /api/admin/agent/runs/<id>/events?after=0` when signed in. Settings, AI, Overview shows start delay, memory for runs and the last things that were held
back, each with its reason. A failed or repeated model call is a warning in the API's log with the run's id.

## Rolling something back

| What changed | How to go back |
|---|---|
| An agent spec | Settings, Agent specs: open the older version, turn it on |
| A workflow | Settings, Workflows: Versions |
| An imported skill | Settings, Packs and agents: switch it off, or import the older text |
| A built-in prompt, skill or tool | It is code (`backend/src/infra/agent/domains/`): revert the commit, or roll back in Settings, Deploy. Migrations only add, so older code runs on the newer database |
| Something the assistant wrote | What changed under the answer, or the post's own history |

## Backups

The content backup holds conversations, notes, imported skills, agent specs with every version and routines with every version
([CONTENT-BACKUP.md](CONTENT-BACKUP.md)). Restored routines and skills come back switched off. Run logs, attached files and API keys are not in it; the nightly database dump has
them ([DISASTER-RECOVERY.md](DISASTER-RECOVERY.md)). The restore drill reads the content backup back every month.

## Environment

Read at startup; all optional.

| Variable | What it does |
|---|---|
| `AGENT_DB_MAX_CONNECTIONS` | How many database connections all assistant work may hold at once, apart from the pages' own (`DB_MAX_CONNECTIONS`, 5). 3 when unset |
| `AGENT_DOMAINS_DIR` | A folder with one subfolder per extra pack, each with a `domain.json`. A pack that is not accepted is named in the log and left out. Settings, Packs and agents can read the folder again without a restart |
| `AGENT_ALLOWED_ORIGINS` | The only addresses connectors may reach, separated by commas |
| `AGENT_SECRET_<NAME>` | A secret a pack names as `<NAME>`. Only the owner's connectors get it, and it is never shown to the model |

On the server, extra packs go in `agent-domains/` beside `docker-compose.prod.yml` (the API reads it, and cannot write to it), and
`AGENT_ALLOWED_ORIGINS` goes in `.env`. Compose passes on only what it names, so each `AGENT_SECRET_<NAME>` needs its value in
`.env` and one line under the backend's `environment`.

The provider's API key is set in Settings, AI and kept encrypted in the database, not here.

## Tests worth knowing

| Command | What it shows |
|---|---|
| `scripts/sandbox.sh test --test assistant_injection` | Hidden instructions in web pages, files, comments and drafts do not get an action through |
| `scripts/sandbox.sh test -p agent-runtime` | A model that is down, slow, or answers nonsense ends in a clear message |
| `scripts/sandbox.sh test --test agent_kill_switches` | A switched-off tool refuses, for you and for readers |
| `just agent-docs` | Writes the tool, block and settings lists again after a change |

Flows with a real model are listed in [AI-LIVE-FLOWS.md](AI-LIVE-FLOWS.md); they cost money and are not in CI.
