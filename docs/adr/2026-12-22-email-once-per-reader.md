# A post's email goes to each reader once, and is checked again when it is sent

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The Library's Undo of "Move to draft" published the post again, which moved its date to today and emailed every subscriber a second time. The outbox sent whatever was queued: also to someone who had unsubscribed since, and about a post taken down since. A row that used up its attempts was seen by nobody, and an address stayed in `outbox.payload` after its reader left.

## Decision
- An Undo says what it goes back to: `PUT /admin/docs/{slug}/lifecycle` takes `published_at` with `published`. That is `Lifecycle::back_to_published`, stored with `ContentRepository::put_back`: the old date, no email, and no `post.published` event for the routines.
- `enqueue_new_post` leaves out every address that already has a `newsletter.new_post` row for the post. Rows carry the post's id in `aggregate_id`; older ones are matched by slug.
- The worker asks `still_wanted` before each send (still subscribed, alert still on, post still public) and deletes the row when the answer is no.
- Unsubscribing deletes the reader's unsent rows and takes `to` and `token` out of the sent ones, in the same transaction. The rows stay, because issue numbers and delivery counts are read from them.
- Rows out of attempts raise one `email_failed` notification per tick, always to the tray and never by email, and are listed at `GET /admin/newsletter/failed` with a retry. The assistant gets neither route: they hold readers' addresses and send mail.

## Why
Matching per reader rather than per post means a post that comes back after a long rewrite still reaches people who joined in between, and that a publish undone before the mail left does not use the email up. Checking only on Undo would have left the other ways to publish twice (the editor, the scheduler, the assistant). A flag on the document was rejected: it says that something was sent, not to whom. No migration is needed.
