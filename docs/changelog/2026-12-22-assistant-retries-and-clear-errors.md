## Assistant retries and clear errors
- A failure the assistant reports now says what happened, what it means for your work and what to do next, with a button for it. The words live in one catalogue (`frontend/lib/agent/messages.ts`) whose test fails when a part is missing.
- A model that does not answer is tried once more, then the next model in the route, then the assistant says so and offers the small model. A model that fails five times in a minute is left alone for 30 seconds and the panel shows one banner.
- A lookup that fails for a passing reason is tried at most three times. The same failure three times stops the run. Refusals, validation failures, stale proposals, policy stops and anything that changes something are never tried again on their own.
- One step may call the model at most 10 times and one run at most 30, fallback models included, and the counts are kept in the run's log.
- Undo and Redo under an answer report in a toast that stays until you use or dismiss it; a refused one says why on the line itself.
