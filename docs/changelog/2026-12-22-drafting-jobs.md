## The server can plan a piece from one idea and write it into drafts
- `/api/admin/drafting/jobs`: an idea (with optional readers, length and notes) becomes a plan of parts, sections and the blocks each section shows things with. Nothing is made until the owner says yes; before that a suggestion reworks the plan.
- A background job ("Write planned drafts") writes one section at a time into ordinary drafts, so it survives a reload or a restart, pauses on a rate limit or the month's cap and goes on later, and can be paused, stopped, steered with a suggestion or told to write part 1 first. It never publishes.
- What the model is not sure of is left as `TODO: check this` and what only the owner knows as `TODO: you`. One Undo of the run takes back every section, draft and the series it made.
- There are no screens for this yet; they follow.
