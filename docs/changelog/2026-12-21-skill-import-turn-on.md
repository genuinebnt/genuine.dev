## Skills: import, turn on, export and remove in Packs and agents
- A new Skills section lists built-in and imported skills. Import takes a `SKILL.md` or a zip; each skill that passes the checks is kept **switched off** in the new table `agent_imported_skills` and reaches the owner's assistant only after Turn on (visitors never get one). A name a built-in skill already has, or a tool the app does not have, is refused with the reason. Export a skill or all of them, or remove an imported one.
- The description cap is now 1024 characters (what the agentskills.io format allows); the prompt lists the first 300 of it.
- Board section "Bring a skill in, check it, then turn it on" added to `Agent.dc.html`.
