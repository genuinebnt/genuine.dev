## Settings → AI: a fallback model for each agent
- Each of the owner's agents now has an "if it fails" choice under its model choice. The chosen fallback is tried first when the model fails, then the agent's own route (stored under `site_settings.ai_agent_fallbacks`, next to `ai_agent_routes`, so nothing stored changes). A route that was removed is ignored and no route is tried twice (`route_choice::effective`).
- `GET/PUT /admin/agent/routes` carry `fallbacks` beside `choices`; a request without it clears them, and an unknown agent or model is refused as for choices.
