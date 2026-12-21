## A style sheet the assistant always sees, and "Read my posts" to start it
- The Memory page has a Style sheet (at most 2 KB, kept apart from the notes) that is put in front of every assistant run (`GET/PUT /admin/agent/style-sheet`).
- "Read my posts" (`POST /admin/agent/voice/read`) measures how you write, in code with no model: sentence length, first person, padding words, terms you always spell one way, words you never use, code early. It proposes lines, each with how many posts support it; you add them one by one.
- Board A12 on the agent boards canvas draws this and the nine extras.
