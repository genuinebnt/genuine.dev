# Words the owner did not write mark the whole run, wherever they come in

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A run that has read a stranger's words may be following them. The rule for that existed (plan §62 A6: such a run asks before
anything that changes, sends or remembers), but it only looked at what tools returned, and only at a list of admin reads
known to hold visitors' text. `tests/assistant_injection.rs` attacks the assistant with a model that obeys any order it
reads, in Auto mode with "turn on and tell me" on. Seven ways in got an order carried out with nobody asked:

1. a file the owner attached, or any other background sent with the question;
2. an earlier answer in the same conversation, which repeats what the last run read;
3. a past conversation found by search;
4. an imported draft (from another site, a zip, a code project);
5. what set a routine off: a comment, a call from outside, the answer of the routine before it;
6. six admin reads the list had missed (`ideas.suggested`, `insights.list`, `notifications.history`, `security.csp`,
   `ai.usage`, `pins.list`);
7. invisible characters that spell an order the owner cannot see.

The page the owner has open was already covered.

## Decision
- **A run can begin marked.** `Event::Start` says whether what the run opens with holds outside text. The background, the
  carried turns and a routine's event each say so (`Opening`, `Background`, `Carried`, `event_holds_outside_text`).
- **The mark is kept with the turn.** `agent_thread_turns.outside_text`; every later turn of the conversation, and a run that
  finds it by search, begins or becomes marked. A run that was stopped or lost counts as marked.
- **Not knowing means yes.** A client that does not say where its text came from is taken to send a stranger's
  (`context_outside`, `outside` on a browser tool's answer). An admin read is outside text unless it is on `OWN_TEXT`.
- **An imported draft, or one written in the background from web pages, is marked until it is published** (`imported` in its
  metadata), because publishing is the owner saying
  that the words are theirs. Every tool that returns its text marks the run (`imported_drafts::marking`).
- **A marked run may still ask to reach outside.** Such a call shows the owner what would leave instead of being refused.
  What it may do with nobody asked is a list in the test (`ALONE`); a new tool fails the test until someone decides.
- **Invisible characters are taken out** of tool results and of what the model reads (`HiddenText`), except the joiners
  that emoji and scripts need.
- **The model is told which words are outside** (`<outside-text>`, or `outside_text` around a result). This helps a good model
  and is not relied on: the attacks run against one that ignores it.
- **A proposed drawing or block fetches no picture from another site before it is accepted**, because the address could
  carry the owner's text out. A link in an answer shows its address on hover.

## Why
- The policy holds whatever the model believes. Detecting hostile text by its wording was rejected: it can always be worded
  differently, and a miss is silent.
- Marking the run and not the argument is stricter and simpler: a model can rephrase what it read, so the origin of an
  argument cannot be followed.
- The cost is an extra Allow card in conversations that touched outside text. A new conversation begins clean.
- Not covered: a fooled model can still write a wrong or slanted suggestion. The owner reads it before it is applied.
