# Review and notification routes write the journal row in their own transaction

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
The review tools and `notifications.mark_read` wrote their journal rows after the route answered (`journal_change`), so a failed write left a change nobody could take back. A review link's token is a secret drawn by the server, so unlike ideas or notes the caller cannot name the row's target before the write.

## Decision
- Review links, replies, resolved flags and read flags are written with `commit_noted` in the change's transaction; the routes take `Noted<T>` (or `NoteOnly` for `DELETE`).
- A reply takes a caller-chosen id (like ideas); a link does not: the repository fills the row's target with the token it drew (`noting_token`), and a put-back note's `target` with the new token.
- `NotificationRepository::mark_read` and `mark_unread` take the note; the empty-ids early return is gone so the row is always written with the request.

## Why
Same pattern as records (ADR-211) and series. Rejected: letting the tool choose the token (a route that accepts a caller's token turns the link's secret into something an HTTP client can set).
