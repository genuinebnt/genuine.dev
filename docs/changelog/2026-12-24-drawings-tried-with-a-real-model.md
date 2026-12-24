## The six drawings, tried with a real model

Missing cases, the drawing that follows the text, boxes, steps, covers and the toy were built with scripted answers. This is what a real model did with them, and what changed (`docs/AI-LIVE-FLOWS.md`).

- **Missing cases** failed on every piece of code: the model writes a case's fields side by side, and only a nested form was read. The flat form is now the one asked for, read and shown again. `{:?}` in a printed value counts as `{}`, and JavaScript with a timer still waiting no longer counts as code that never finished. What a case returned is said from the value alone: the model's sentence is used only to name a count, because "Loops forever with 0" stood beside a case that had returned.
- **A toy** could never be added: the rule that refuses a script on the page also refused the one inside the toy's code fence. It now looks at what the page would run and skips what is shown as code. The parts of a toy no longer touch each other, and the words above it are told to stay out of it: they stand in its place where it cannot run.
- **A block can take the place of the text it was made from** (`in_place` on `docs.insert_block` and `docs.insert_diagram`). Steps used to be added under the paragraphs they came from, and the assistant said it had replaced them. A heading is never replaced.
- **A drawing that follows the text** needs at least three steps, may not repeat the paragraph above it unless it takes its place, and lights the arrows between the boxes a step lights.
- **An answer that says a change was made, when no tool was called to make one, is sent back once** (`agent-runtime/src/claims.rs`). The owner was told about a change that was not there.
- Several tool names written into one string open all of them, which saves a request.
- The skill for covers and animations no longer says that there is no tool for covers.
