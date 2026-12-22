# Comments are GitHub Discussions, read and written from the post page

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: ADR 015 and ADR 194 (self-hosted comments); the one-Discussion-per-post part of ADR 100

## Context
The owner wants discussion between several readers, reply notifications and no account system of the site's own, on
a single-author blog. The self-hosted comments had no accounts, so a reader could only be told about a reply by a
separate double opt-in mail, and the block had been switched off since Discussions were planned.

## Decision
- A post's comments are one GitHub Discussion in a public repository of the owner's, in a category called
  `Comments` (Announcement format, so only the owner and the site open threads). The first comment opens it;
  `comment_threads` remembers which Discussion belongs to which post and repository.
- One GitHub App does both sides. Reading uses its installation token, because GitHub's Discussions API answers no
  anonymous request. Writing uses the signed-in reader's own token, so comments, reactions and notifications are
  GitHub's and the site can touch nothing else of theirs.
- The server keeps no reader sessions. The token travels in a cookie sealed with `secret_box`, `HttpOnly`,
  `SameSite=Lax`, scoped to `/api/discussions`. The sign-in carries a state cookie, and returns only to a path on
  this site.
- The App is public so that readers can authorize it. A reader names the comment they edit, delete or react to,
  so the server first checks that it is in the comments repository; an install on any other repository is never used.
- Comment bodies are rendered from their Markdown by our own `render_comment`; GitHub's HTML is never passed on.
- Signed-out readers share a copy of each thread for 60 seconds, so traffic does not spend the App's rate limit.
- A comment written through the site records the `comment.created` event and rings the owner's bell.
- There is no approval queue. Hiding, deleting and locking happen on GitHub.
- The browser calls `/api/discussions` on its own origin (Caddy in production, a Next rewrite in development),
  so the cookie goes with each call.

## Why
GitHub already has identity, threading, reactions, notification mail and moderation, which a single author would
otherwise have to build and watch. Rejected: giscus (an embedded frame that cannot take the site's design);
keeping the self-hosted comments (no identity, so no honest notifications and a moderation queue to tend); storing
a copy of comments in Postgres (a second source of truth that drifts). Cost: a reader needs a GitHub account, and
upvotes can only be given on GitHub.
