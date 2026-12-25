## A whole post written with the assistant, and what got in the way

- One idea went through the assistant to a finished draft on a real model, in a throwaway copy. `docs/AI-LIVE-FLOWS.md` has what came back.
- A summary in a plan ends with a sentence. It was cut at 300 characters in the middle of a word and stood like that under the post's title. What a section is about may be a paragraph (1,500 characters, was 300), because it is the whole order for the one who writes it.
- A section is written after the whole piece so far, with drawn figures told in words. It saw only the last 2,500 characters, so a later program stood in for code an earlier section had already given.
- Text read back from a provider's cache is counted at what it costs, for a model whose price is taken from the ones like it. At full price an ordinary change to a post stopped at the spending limit of one run after five steps.
- When a run stops at a limit (steps, time, size, spending), its message offers "Go on" first.
- A finished run says how long it worked, waits for the owner left out. It added up only its tools and said "13 ms" for an answer of a minute. `Run.worked_ms` is new on the wire.
- Words that light a box in the drawing beside them: a box that asks something ("Few timers, or most fire?") gives its words to nothing, and the last word of a longer label counts only after "a", "the" and the like. "A priority queue" lit the box "FIFO queue".
- The cards of a job for one piece show its sections at once, and its title and words once. Words are counted as the post's page counts them. "Go through 1 mark" opens the post on the mark.
- `docs.read_section` gives one section of a draft exactly as it is written, code and figures included, by its heading or by the title of a drawing in it. The assistant searched for code piece by piece, because a whole draft was cut before it.
- A long draft sent along with a question names the section it goes on in after the part left out.
- A new check has a real model do ten writing jobs and judges the drafts by rules (`frontend/parity/live/writing-check.mjs`, a CI job once a key is saved). It is meant to run before each change to the assistant goes live; "The writing check" in `docs/AI-LIVE-FLOWS.md` says how.
- What its first runs found is put right: a block whose text carries its own `:::` lines is taken, the reviewer no longer calls a number invented because it does not see the post, a section keeps its words when one figure cannot be drawn, a summary that is too long comes back with its length, a program that names a missing file is refused without running it, and a code walkthrough may have one file.
- When there is no sandbox to run code in, the assistant is told once and does not try again.
- A long program or drawing can be replaced whole without quoting it (`in_place`, now also in `docs.insert_demo`), and the refusal of a change that is too long says so.
- A run no longer dies when the provider is busy for a moment: four retries over half a minute instead of two over six seconds, and a model that answers in between is not shut out.
- `run.open_tools` takes only the names of tools that are closed, so a light model no longer spends a step on opening what it has.
- A tint in a drawing hides what runs under it. Lines drawn to the middle of a circle crossed out the number in it.
