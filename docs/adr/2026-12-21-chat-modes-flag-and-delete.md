# Chat modes (Ask, Edit, Auto), a wrong mark on an answer, and deleting a conversation with Undo

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Owner, on the Assistant page: "Innovate and add all", then "Make the history pane and other things better too". Board 30 draws an
Ask / Edit / Auto switch, "This was wrong", Pin, attachments, `@` and `/`; the history board said "nothing here deletes a conversation",
which the owner has now asked to change (delete with Undo).

## Decision
**Modes.** `POST /admin/agent/runs` takes `mode`: `ask`, `edit` (the default, today's behaviour) or `auto` (`infra/agent/chat_mode.rs`).
Ask removes every Propose-effect tool from the run's role, so it can read and answer and nothing more. Auto stops asking the owner for the
six draft-level tools in `AUTO_APPLIED` (`docs.replace_text`, `docs.duplicate`, `ideas.add`, `ideas.update`, `ideas.make_draft`,
`series.from_template`) and only those that the contract declares as admin tier T1; each change is journaled with Undo as before. T2 and T3
tools, memory, redirects, tags, review links, metadata and status still need the owner's button, so Auto never publishes, deletes or sends.
A run that carried outside text keeps `owner_when_tainted`, so text from a fetched page cannot steer a change even in Auto. The browser
remembers the last mode; a run resumed after a server restart is rebuilt as Edit, which only asks more.

**Wrong mark.** `agent_thread_turns.flagged_at` and `flag_note` (migration `turn_flag`); `PUT`/`DELETE /admin/agent/runs/{id}/flag`.
The owner's words stay on the turn; "Remember this correction" also saves them as a memory note the owner ticks, so nothing is learned
silently.

**Delete.** `agent_threads.deleted_at` (migration `thread_deleted`); `PATCH /admin/agent/threads/{id}` takes `deleted`. A deleted thread
leaves every list and cannot be continued; `GET /admin/agent/threads?deleted=true` lists them (the Deleted tab) and `deleted: false` brings one
back (Undo, Restore). The daily retention job removes them for good 30 days later.
**History rows** carry `preview` (the first 200 characters of the last answer) and `hit` (the words around the search match).

## Why
Ask as a policy change (not a prompt) is the only way "read-only" holds under a confused model. Auto is an explicit list so a new tool is
never applied silently by default. A soft delete matches the memory Trash and the Undo history, costs one column, and keeps the final
button rule: nothing is lost on a slip. Rejected: Auto for T2 tools (preferences change what the owner sees everywhere); a hard delete
with a confirm dialog (a dialog is the slower way to protect against a slip that Undo covers); a context meter against a guessed model
window (the real limit is the 20,000 characters the server keeps of what is attached).
