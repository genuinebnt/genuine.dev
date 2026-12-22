## The assistant's words appear in the draft as it writes them
- A rewrite or an addition is drawn in the editor while the model is still writing it: the old words are struck, the new ones fade in, and the save (or the card that asks for a yes) takes their place. Before, the words came only once the save landed.
- New stream frame `composing` (contract 0.12.0) carries the arguments of a change as they arrive; reads are never sent. A long change now counts as activity, so it is no longer cut off as a stalled answer.
- The run card says which draft a change is for and how many words it has so far. The pointer steps aside once it has shown where, so it does not cover the new words.
- Typing in the passage being rewritten takes the drawn words away and pauses the run, as before; reduced motion shows whole sentences without a fade.
- `.test.ts` files under `components/` were never run by Vitest (only `.test.tsx` was matched); three existing files now run.
