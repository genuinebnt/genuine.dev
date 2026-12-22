## Admin: eight bugs from the tools review
- Undo of "Move to draft" (Library, Calendar and ⌘K) puts a published post back with the date it had. It was handled as a new publication: the post moved to today, subscribers were emailed again and the owner's routines ran again.
- A reader gets a post's email once, however often the post goes to draft and back; publishing it again reaches only those who joined since. A post taken down before its email went out is not mailed.
- An email that fails for the last time rings the bell (one notification for the whole batch), and Settings → Newsletter lists it with the reason and a Retry. Before, nothing showed it.
- Someone who unsubscribes gets nothing that was still queued, and their address is erased from the emails already sent. Stopping a comment's reply alert does the same. Addresses of people who left before this change are still in old rows.
- Author tools lists every open review link of a draft, each with its own Copy, Revoke and comments. Only the newest was shown, so an older link could not be closed and its comments were hidden. A closed link stays while it has unresolved comments.
- Author tools, Comments, Guestbook and the Calendar say why they could not load and offer Try again. Any server error used to send the owner to the sign-in page.
- The error log and the backup record in Settings no longer say "nothing here" when they could not be read.
- Content health (Author tools, the Library's Site health panel, the pinned Broken links card) follows the threshold and the ignore list of the site health board; it had its own fixed 18 months and no ignores. It now also lists images without alt text and pages missing from search.
- The Library's Site health rows open the list they count. All three went to Author tools, which showed two of them nowhere.
