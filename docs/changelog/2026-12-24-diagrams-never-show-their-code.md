## Diagrams never show their code
- A Mermaid diagram stood on the page as its own code (`graph LR A[...]`) until it was drawn, 3 to 11 seconds after a first visit on a phone. Its place is now held by a quiet panel. Paper, a reader without script and a chart with a mistake in it still get what was written.
- One drawing file that did not arrive left every diagram undrawn, on every post, until the page was reloaded: each page's diagrams wait for the ones before them, and that chain broke. It cannot break now.
- A file that did not arrive is asked for again after 1 and 3 seconds (`lib/patientLoad.ts`, also for formulas and code projects). Then the diagram says it did not load, with "Try again", and draws by itself once the phone is back online.
- A diagram far down the page waited for the browser to be idle, with a limit the browser kept. WebKit can lose that limit (bug 320787) and then never answers, which held up every diagram after it. The limit is our own timer now.
- A diagram that fails, or is not there after 15 seconds, is named in the site's error log with the step it waits at (`lib/chartWatch.ts`, temporary).
