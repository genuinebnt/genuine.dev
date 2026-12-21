## Run a routine from ⌘K and from chat
- ⌘K: typing `run` (or `run weekly`) lists the owner's routines under "Routines"; Enter starts the chosen one now, whether it is switched on or off, and a toast says it started or why not. Owner only, like the other verbs.
- Assistant chat: `/run <name>` starts a routine without sending anything to the model. An exact name wins; otherwise the words must match exactly one routine, and two close matches are listed rather than guessed between. Handled in `useAssistant.send`, so the panel and the full page both get it.
- Both go through the existing `POST /admin/agent/workflows/{name}/run`, so admission, tiers, Allow and the journal apply exactly as for the Run button.
