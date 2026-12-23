# A saved page is indexed for meaning once it has settled, and only where its words changed

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the save hook of ADR-026 ("every save re-embeds")

## Context
The owner saw 21,924,381 input tokens in 3,025 Gemini requests in a month and asked where they went. ADR-026 embedded the whole document after every save. That was written before drafts saved themselves; since then an open draft saves after each 2.5 second pause, and each of those saves sent the whole draft. On a free key those requests also run into the limits, and every refused one was asked again up to four times.

## Decision
- A background job looks every minute for documents saved in the last day whose stored chunks are older than their text and that nobody has saved for two minutes (`infra/ai/saved_pages.rs`). Saving itself calls no provider.
- A chunk stored word for word under the model in use keeps its vector. Only the others are sent (`Stored::Reuse`). "Reindex everything" asks for all of them again (`Stored::Replace`).
- A write names the version of the document that was read and is dropped when it has been saved since (`embeddings_repo::replace_embeddings`), so no lock is needed and the older text never wins.
- After a refusal the job waits five minutes, then twice as long each time up to two hours (`infra/ai/hold_off.rs`); the glossary reader uses the same.

## Why
- The same words give the same vector, so sending them again buys nothing.
- Asking the database what is behind survives a restart; a timer started by each save would lose what was waiting at every deploy.
- Pages older than a day are left to the Reindex buttons: with a model just chosen that is the whole site, and what it costs is the owner's to say.
- Rejected: a longer pause before a draft saves itself. It would put the owner's words at risk to save tokens.
- Rejected: relying on Google's prompt caching. Its pages say cached tokens count towards the limits, and the free tier lists caching as not available for `gemini-3.1-flash-lite`, so on a free key it saves nothing.
- The price: a page changed a moment ago is found by meaning two to three minutes later. It is found by its words at once.
