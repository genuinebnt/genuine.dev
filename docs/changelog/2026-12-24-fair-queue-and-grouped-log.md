## The assistant starts sooner, and work nobody waits for gives way

- While you type a question the server opens its connection to the model, so the answer does not wait for that. What is sent holds no key and no words, at most once a minute, and only while the assistant is on.
- Calls to the model now stand in one line per kind of work and free places go round by weight: out of fifteen, eight for the chat, four for edits, two for checks, one for background work. Before, a check could wait for as long as you kept asking.
- When every place is taken and you ask something, a background run gives its place up. It is not stopped: it holds before its next call to the model and goes on when there is room, after two minutes at the latest. The Server page's Capacity list says so.
- Stop now reaches a run that is holding still. Before, it was heard only once the run went on.
- What runs record is written by one writer, so runs that are busy together share a write, and a call to the model starts while the step before it is still being written. Nothing is acted on before it is kept, so a crash loses nothing that was not repeated: a test cuts a run off after each of its writes and compares the end with an uninterrupted one.
- A pack with an outside connector now loads, changes and goes with "Reload"; it used to need a restart.
- Test processes on one database server share the migrated database they copy from, where each used to run all migrations again.
