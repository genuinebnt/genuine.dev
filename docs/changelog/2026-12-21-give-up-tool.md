## The assistant can give up on a task and say why
- Every role is offered a built-in `give_up(reason)` tool; the core handles the call itself and ends the run with the new stop reason `gave_up`, dropping any other calls in that answer, so a model that cannot do the task stops instead of looping or guessing (plan §59 R14). The reason is trimmed and capped at 400 characters.
- The run screen shows "It could not finish this: <reason>" for that stop. The wire schema lists the new stop reason.
