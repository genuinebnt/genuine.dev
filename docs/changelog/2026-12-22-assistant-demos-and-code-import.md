## Assistant demos, checked diagrams, and code projects in Start a post
- A runnable demo or Mermaid diagram the assistant proposes is checked before it is offered. A demo must state its output or assert something and pass in the runner; a failing one goes back to the model (twice at most in the editor composer). A diagram must be read by Mermaid.
- New tool `docs.insert_demo`; `docs.insert_block`, `docs.replace_text`, `docs.propose_replace_text` and `docs.append_text` also refuse code that fails its check.
- The assistant page, its dock and the Inbox hold Accept back on a diagram Mermaid cannot read, since only the browser can parse it.
- Start a post takes dropped files, folders and zips. A source file is a piece with its path; its facts quote whole lines taken from the file, and a drafted section shows them as code under that path (AGENT-PLAN §34 W13).
- A drafted sentence that opens a code block or a directive of its own is now refused.
