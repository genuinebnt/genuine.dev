## Say what you thought of an answer, and make it a rule

- Under every answer of the assistant are a thumbs up and a thumbs down. After a thumb, one press says why ("Too long", "Wanted a drawing", "Clear words"). "This was wrong" is now the first reason under thumbs down and still keeps the question as a test. Drawn in `docs/redesign/ReplyRateSearch.html`.
- "Do this from now on" turns a reason into a rule for new answers. When the same reason was given about three answers in a month, in more than one chat, the assistant asks whether to make it one. Nothing is a rule before that press, a rule that was turned down is not asked about again, and each has Undo.
- A rule is a pinned note on the Memory page, in one of six sentences written in the code. No model is asked, no word of an answer gets into it, and it never touches how posts are written. A rule takes the place of the one that says the opposite (short or full answers, drawings or none).
- "Something else…" and "What was wrong?" can be remembered in the owner's own words.
- Searching the chats knows `is:liked`, and a result says "liked".
- Pin moved into More. So did Edit and resend in the panel and on a phone, where the row under an answer now fits on one line with buttons of 44 px.
- ⌘K, `/good` and `/not-good` press the thumbs of the last answer. The assistant cannot press them.
- Migration `20261225000732_answer_ratings` adds `agent_answer_ratings` and `agent_answer_rules`. Answers marked wrong before show as a thumbs down. `PUT` and `DELETE /admin/agent/runs/{id}/rating` replace `/flag`.
- The backup carries the ratings with their turns.
