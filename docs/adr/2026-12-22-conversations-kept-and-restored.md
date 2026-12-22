# Conversations are kept until the owner says otherwise, are in the backup, and can be taken out as a file

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Run detail went after a fixed 30 days and conversations had no time of their own. The content backup held the notes, routines, skills and agents, but not the conversations. Plan §49 asks for retention settings, export and delete-all.

## Decision
- The setting `agent_keeping` has `run_detail_days` (7 to 365, default 30) and `conversation_months` (1 to 60, or none, the default, which keeps them all). An old conversation goes to Deleted first and has 30 days there. A pinned one is never retired.
- `content/assistant-conversations.json` joins the content backup. Conversations in Deleted and turns still running are left out. An import adds what is missing: it never repeats a turn and never brings back a conversation deleted here. The restore drill counts them.
- `GET /admin/agent/data/export` gives one zip: conversations as Markdown to read, the backup's own JSON to restore from, and one line per run.
- `POST /admin/agent/data/conversations/delete` moves every conversation to Deleted and returns the time it did so; `restore` with that time brings back exactly those.

## Why
The defaults delete nothing that is not deleted today. Deleting everything goes through the same Deleted list as deleting one, so a mistake has the same 30 days.
