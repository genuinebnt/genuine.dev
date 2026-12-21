## A panel of models and a swarm size from 1 (plan §69)
- `models.panel`: the same question goes to several different models at once (the main model and the extra models of Settings > AI), and a judge compares the answers, which it sees only as A, B, C. A model that fails is reported and the rest are still judged; with one answer there is no judge to pay. What it uses counts against the asking run and the monthly cap, and is written to the usage log per model.
- Swarm size: `GET`/`PUT /admin/agent/swarm`, from 1 to 6, default 1. At 1 the tool is not offered, so the assistant works exactly as before. Kept in `site_settings.ai_swarm_size` and read at boot.
- `agent_runtime::panel` holds the logic with tests (letters not names, partial failure, no judge for one answer, JSON found in a fenced reply).
- The extra-model routes cannot be reached by the assistant's own admin tools: `GET`/`PUT /admin/ai/models` are excluded for holding keys.
