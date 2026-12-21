## Settings → AI: limits per run
- The owner sets the most steps, seconds, tokens and cents one run of their agents may use (board "Limits per run"). A number replaces each agent's own limit; blank keeps it. Saved when the field is left, stored under `site_settings.ai_run_limits`, applied from the next run (`infra::agent::run_limits`, `GET/PUT /admin/agent/limits`).
- Out-of-range numbers are refused with a sentence naming the field and its range; visitors' agents never read this, and the monthly cap still stops a run whatever is set.
