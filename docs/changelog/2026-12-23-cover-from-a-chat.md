## Ask for a cover in a chat

- "Give the SKIP LOCKED post a cover" shows a card under the answer with three of the site's drawings, picked by what the post is about, each with the words that made it fit (board `redesign/DrawingAndMedia.html` section 5). A press shows one on the post; "Show three others" goes on through the catalogue; "Use this cover" saves it, with Undo. Until now this was only in the editor.
- The new tool `docs.offer_covers` only says which post is meant. The drawings and their words live in the frontend, so the card picks with `lib/cover/suggest.ts`, the same rule the editor uses, and no model call is spent on it. The model can change nothing: the owner's press is the only write (`PUT /admin/docs/{slug}/cover`, one key of the metadata, so it is safe on a live post).
- A turn keeps which posts it offered covers for (`agent_thread_turns.covers`), so the card is there again when the conversation is opened later. Undo puts back what was there before, and leaves a cover that was changed since.
- The three routes that set one key of a stored document's metadata (social card, due date, cover) share one function.
