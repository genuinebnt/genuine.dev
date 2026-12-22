## Second security pass over the assistant and the admin API (2026-12-22)

- Every address under `/api/admin/` checks for the owner before its handler runs. A handler that forgets to ask is no longer open, and a test tries every admin address with no sign-in and with a forged one.
- One rule decides which addresses the site may call (`domain::public_address`), for links, web pages, model addresses and outside servers. The older second rule let a private address through when it was written as IPv6 (`::ffff:169.254.169.254`, `[::1]`); it is gone. An outside server's name is checked again on every new connection.
- Keys are hidden by their shape too (`KeyShapes`), in every message, tool result and answer, before they are stored or sent. A change that would write the stand-in `[key hidden]` over the owner's text is blocked.
- A tool call with a field given twice, or cut off halfway, is handed back to the model to send again. Before, the tool ran with whatever had arrived.
- What the browser answers for a tool passes the same checks and hooks as a server tool's result.
- A provider that numbers its calls from the start again at every step no longer loses them: each call gets its own id. Before, the second of two calls with one id ended the run, or was given the first one's answer without running.
- Outages are tested at every step: whatever the provider's failure, the run ends once, nothing is done twice and its log replays. `docs/AGENT-THREATS.md` names the test behind every row.
