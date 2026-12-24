## Assistant: what it may do alone, going on from a step, and what it costs
- Settings, AI, Permissions starts with "What it may do by itself": for each change to a draft or an idea the owner picks Suggest, Ask me or Do it. Everything starts as it was, so nothing changes until one is picked. "Do it" first shows how often it would have counted in the last 30 days. The same choice opens from the card of a change ("always allow", AGENT-PLAN §59, §67 M286, ADR 2026-12-24-what-the-assistant-may-do-alone).
- A tool that is not what it was when it was allowed asks again, and Settings says so. Outside words in a run still mean it asks.
- An answer that failed or was stopped has "Go on", and each of its steps has "Go on from here" and "Retry this step" (§15, §56, ADR 2026-12-24-going-on-from-a-step). It becomes another version of the answer; the first one stays. An answer opened again later has a "What it did" line that reads its steps back, which used to be gone after a reload.
- Analytics, AI: the chart can show Cost beside Tokens and Requests (§35).
- Settings, AI, Data: "Delete the steps of every answer", with a copy to download first (§49). Answers and Undo stay.
- An insight when what the assistant keeps passes 500 MB, naming the largest part (§49).
- Settings, AI, Models: "Only these sites" beside "Sites to skip". With names in it, web research opens nothing else (§54).
- `Segmented` is a shared part in `components/ui`; the assistant needed it and the settings page's own parts must not reach a reader's page.
