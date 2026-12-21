## The owner can pick which model each of their agents uses (plan §69)
- `GET`/`PUT /admin/agent/routes`: a choice per agent (kept in `site_settings.ai_agent_routes`). The chosen route goes first and the agent's own route stays behind it as the fallback, so an agent keeps working if the picked model is down; a route that no longer exists is ignored. Visitors' agents are never changed.
- Settings > AI > More models shows "Model for each agent" once an extra model exists. Tests: `route_choice` (order, gone route, same route).
