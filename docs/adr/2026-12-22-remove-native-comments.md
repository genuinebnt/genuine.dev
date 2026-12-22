# The old comment system is removed; its table stays

- Date: 2026-12-22
- Status: ✅ accepted
- Follows: ADR 2026-12-22-comments-in-github-discussions

## Context
Comments are GitHub Discussions now. The site's own routes, moderation page, reply-alert mails and assistant tool
had nothing left to act on, but the `comments` table holds what readers wrote, and analytics counted its rows.

## Decision
- The routes, screens, mails, insight detectors and assistant tools of the old system are deleted.
- The `comments` table and its rows stay. Nothing shows them. They are still moved to the Trash and back with their
  post, and a comment trashed before the move can still be restored.
- `comment_tally` holds one timestamp per comment posted through the site, carried over from the old rows.
  Analytics and the workflow check count it, because `comment.created` events are trimmed after 30 days.
- Reply-alert mails still queued are dropped without being sent.

## Why
Dropping the table would lose what readers wrote. Copying old comments into GitHub would post them under the
owner's account in other people's names. Counting from events would make longer windows read low.
