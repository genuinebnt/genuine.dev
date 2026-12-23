## Rendering a post again only does what changed
- Coloured code and cleaned drawings are kept by the text they were made from (`render::kept`, ADR 2026-12-23-code-and-drawings-are-kept). Forty posts rendered again take 201 million cycles, where they took 721. In the editor the preview after a pause in typing takes 4.0 ms in the middle and 14.5 ms at the 99th percentile in Chromium, where it took 4.4 and 16 (5.7 and 21 before the changes of PR 851).
- What is new takes an eighth less: code is coloured into one text and not a text for each word, a scope's colour is looked up with a hasher of our own and not by building its name each time, escaping is one pass that copies nothing when there is nothing to escape, and tags are read in place.
- The grammars are unpacked once for the process, when the first code is coloured. Every preview, import and model answer unpacked them for itself.
- Lines marked in a code block are kept as ranges, so `highlight="1-4000000000"` costs what `highlight="1-4"` does. It used to fill the memory with line numbers.
- A comment with thousands of code blocks is put together in one walk. Each block copied the whole comment.
- The footer's "Sign in" no longer has every reader's browser fetch the owner's styles and scripts ahead of time.
