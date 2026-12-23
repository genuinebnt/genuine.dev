## The cases your code may miss are run, not guessed

- "Missing cases" in the Ask list of a Rust, Python or JavaScript block tries each case in the sandbox and lists what the code did, in a card under the block (board `redesign/DrawingAndMedia.html` section 4). A model names the cases and writes the input; the server builds the program round the block as it is and words the result from the run (`app/case_check`), so a result is never the model's.
- An error the code raises itself (`raise`, `throw`, `panic!`, an assertion) counts as an answer and not as a break, so a check that does its work is not "fixed" away.
- "Fix the 2 that break" runs a new version of the block on every case that broke before showing it, at most three rounds, and draws the change in the block as lines that go and lines that come. "Add as a table" puts what was seen to happen under the code; cases that were not run stay out of it.
- "Run again" asks no model. A case that does not build goes back to the model once with the compiler's words. A trial follows its block while the author writes elsewhere, and one that was closed comes back with its results when the tool is pressed again on the same code.
- On text, on other languages and on a site with no sandbox the tool still writes the table of what may be missing, and says that nothing was run.
