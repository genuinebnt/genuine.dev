## Failure clusters: why runs end badly, and a test case for each pattern (H3)
- A run that ends badly now records why in `agent_runs.cause` (additive column): the model provider failed or refused, a limit was reached, tool calls failed in a row, it went in circles, or it gave up. The owner's own Stop is not a fault and records nothing. Older runs have no cause and are left out.
- New insight `failure_clusters` ("Runs that fail the same way"): three or more of the owner's runs in 30 days with one cause; a note, a warning from six. Fixed sentence, so it works with the assistant off.
- Each such cause drafts one `agent_eval_cases` row (new table) from the owner's newest question that ended that way, never from a guest's. `GET /api/admin/agent/eval-cases` lists them; `PUT …/{id}` keeps or dismisses. A dismissed case is not drafted again.
- Settings → AI → Quality shows them with Keep and Dismiss (board A14, `docs/redesign/AgentFailureClusters.dc.html`). Nothing runs a kept case yet: the replay runner (§14) is not built.
- AGENT-PLAN H3 ticked with those limits written next to it.
