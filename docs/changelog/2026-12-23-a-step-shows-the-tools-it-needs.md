## The assistant sends only the tools a step needs
- Every step sent the definitions of all of the assistant's tools, about 70 KB, to use one or two. A step now shows the tools it uses all the time (`infra/agent/at_hand.rs`) and those the question is clearly about; the others are named in `run.open_tools` and shown once the assistant opens them. Numbers from real Gemini runs are in `docs/AI-LIVE-FLOWS.md`.
- What the assistant may do is the same, and so is every Allow card. Switching `run.open_tools` off in Settings, Packs and agents shows every tool in every step again.
- A tool's name is understood however the model spells it (`calendar:set_due`, `docs_move_block`), instead of being refused.
- The assistant is told today's date in your time zone. "Next Friday" was a day in 2025.
