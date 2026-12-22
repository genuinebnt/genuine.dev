## Owner figures are off the public pages

- The sign-in page and `GET /api/status` no longer give readers today or the subscriber count, so opening `/admin/login` says nothing about traffic; the page shows articles, series and the latest post instead.
- `/status` and `GET /api/status/history` no longer carry backup or restore-drill health; both stay in the admin.
- A signed-out visitor to `/admin/*` gets the reader's header, not the owner's tabs and New post.
- The "Admin sign in" button (public header) and the ⌘K "Sign in" command are gone, matching the Header board; the footer's Sign in link and `/admin` remain.
- The footer and `GET /api/footer` no longer give the subscriber count; the line under the sign-up field keeps the publishing pace.
