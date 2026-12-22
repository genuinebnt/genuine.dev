# Notifications settle on read

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A notification stayed unread until the owner dismissed it, even after the comment had been approved in moderation or a later deploy had succeeded. The bell counted problems that no longer existed.

## Decision
`notifications` carries `subject_id` (the comment or guestbook note a row is about) and `resolved_at`. `NotificationRepository::settle` is one `UPDATE` that marks a row read and resolved when its kind's condition no longer holds. The list endpoint calls it before reading, and the handlers that approve or delete call it at once and push the change over the socket. A resolved row cannot be marked unread. A kind with no rule stays until the owner reads it.

## Why
The state that says whether something is still wrong already lives in its own tables, so asking it when the panel is read needs no events and cannot drift. Rejected: having every place that fixes something mark the row (each new path, including the assistant's tools and the schedulers, would have to remember to); a periodic job (stale between runs); deleting the row (it is history, and Undo needs it).
