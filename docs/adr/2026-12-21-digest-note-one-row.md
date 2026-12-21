# The newsletter's "note on the next digest" is one row that rides on exactly one digest

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §65.3 E1 wanted Edit with AI on newsletter drafts, but a digest has no draft to edit: it is assembled by the worker from the period's posts. The owner needs a way to add a subject and a few lines of their own to a coming digest.

## Decision
`digest_note` is a one-row table (`only_row` primary key forced true) holding `subject`, `intro`, `sent_at`. `digest::send_due` reads the unsent, non-empty note into `DigestMail.note` (`#[serde(default)]`, so mails already in the outbox still render) and sets `sent_at` in the transaction that queues the mails, only when at least one mail was queued and the stored text still equals what was queued. Saving writes the row and clears `sent_at`. The subject replaces the usual digest subject; the intro is plain text shown as escaped paragraphs above the posts. `EditKind::DigestNote` lists exactly `subject` and `intro`.

## Why
A table of drafts or a per-slot note would invite a history nobody reads; the owner only ever writes the next one. Marking it sent in the claiming transaction means a retry cannot send it twice and a digest with no recipients cannot waste it. Matching the text keeps a note the owner rewrote a second ago from being marked sent when it did not go out. Rejected: a `site_settings` blob (no sent state, and the sent flag must commit with the outbox rows) and per-subscriber copy (nothing to personalise).
