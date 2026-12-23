## AI use has its own page in Analytics
- Analytics → AI shows what used the model by feature, model and who asked, over a day to three months; how close the key is to its limits; what did not work and why; what runs by itself, with its switches; and what the suggestions were worth. Insights on top say what is worth doing, and two of them can be done there, with Undo. Board: `docs/redesign/AiUsage.html`.
- Its Log has a line for everything that asked the model, with where one request's tokens went and each step of an answer. It never shows or keeps the words of a question or an answer, and old labels that quoted one were cleaned.
- Every request is written down with its model, time, result and who started it, also the ones that were refused, which nobody counted before (ADR 2026-12-23-ai-requests-are-kept-one-by-one). Requests are kept 90 days, daily totals for good.
- Background work can be held until the key's next day, and glossary drafts can run on Mondays only.
- Settings → AI lost its usage, recent calls and quality cards to that page, and gained the limits of your key. What the assistant uses of the server moved to Analytics → Server.
