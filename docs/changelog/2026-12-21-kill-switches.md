## Kill switches for one tool or one model
- Settings → Packs and agents: each tool in a pack's list has a switch. A switched-off tool refuses its calls at once, in the owner's runs and visitors', even in a run already going; the run is told it is switched off and carries on (ADR 2026-12-21-kill-switches-refuse-at-the-call).
- Settings → AI → "Switch a model off": a model that is off is skipped in every agent's route, so the next one behind it runs; an agent with none left says so and does not start.
- Stored under `site_settings` keys `agent_tools_off` and `agent_routes_off`. Board section "Kill switches" added to `Agent.dc.html`.
