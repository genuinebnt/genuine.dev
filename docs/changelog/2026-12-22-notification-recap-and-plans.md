## The bell: act on a plan, a recap, and "Remind me tomorrow"

- A series plan from the assistant has "Make this series" under each series it lays out. It asks the assistant, in the conversation that wrote the plan, to propose the series, short drafts for the missing parts and their order. Nothing changes until the owner allows it.
- "Discuss with the assistant" opens that conversation. A routine's notice now keeps it (`notifications.subject_id`); notices from before this have no link to one, so there the plan is quoted into the message instead.
- One sentence on top says what came in since yesterday, once there are at least three things. It is counted, not written by a model.
- "Remind me tomorrow" keeps a row out of the bell until 9:00 the next day, with Undo (`notifications.snoozed_until`, `POST /admin/notifications/snooze`). It still clears itself if the problem is dealt with before then.
- The Assistant page now takes prompts and conversations handed to it, which only the docked panel did.
