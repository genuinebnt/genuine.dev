## The assistant prepares changes to a live post in its pending changes
- Accepting a change to a live or scheduled post puts it into the post's pending changes, with Undo, instead of leaving a card to accept again in the editor. Readers see it when you publish the pending changes (ADR 2026-12-24-assistant-changes-to-a-live-post-are-pending-changes).
- The inbox and the assistant's cards say Accept for every post, and say where the change goes when the post is live. "Read it finished" can take changes to a live post back with Undo all.
- The assistant reads a live post with its pending changes, so it can build on what it changed a minute ago.
- An editor that is open on the post takes the change in within a moment, merges it with typing elsewhere in the text, and asks only when both changed the same words. It also notices when the pending changes were published or discarded on another device.
- The save note says when the pending changes are the assistant's.
- Removed: staged edits (`/admin/docs/{slug}/staged`, the editor's staged cards). Those still waiting were moved into the pending changes.
