## Removed the old comment system

- Deleted the site's own comment routes, the `/admin/comments` page, reply-alert mails and pages, the comment insights and the assistant's comment tools, because comments are GitHub Discussions now.
- Kept the `comments` table and its rows: nothing reader-written is lost, and trashed comments can still be restored.
- Added `comment_tally`, one timestamp per comment, so analytics and the workflow check still count comments after events are trimmed.
