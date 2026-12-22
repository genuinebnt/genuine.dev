# Comments (GitHub Discussions)

Comments under posts are GitHub Discussions, shown and written on the post page. Decision record:
`ADR 2026-12-22-comments-in-github-discussions`.

## Set up
1. Create a **public** repository, for example `you/blog-comments`, and turn on **Discussions** in its settings.
2. In its Discussions, add a category called **Comments** with the **Announcement** format.
3. Create a GitHub App (GitHub → Settings → Developer settings):
   - Homepage URL: the site's address.
   - Callback URL: `<site>/api/discussions/callback`.
   - Webhook: off.
   - Repository permissions: **Discussions**, read and write.
   - Where can this GitHub App be installed: **Any account**. An App limited to your account lets only you sign in.
     The server acts only on the comments repository, whoever else installs the App.
4. On the App's page, generate a client secret and a private key, then install the App on that one repository.
5. On the site, Settings → Site → **Comments on GitHub**: enter the repository, the client ID, the client secret and
   the `.pem` private key, then press **Check**. Secrets are sealed on the server and are never sent back.

Settings → Comments → "Readers can comment" switches the section off.

## Day to day
Hide, delete or lock on GitHub; the post page follows within a minute. A comment made through the site shows at once
and rings the bell. A reply to a reader is mailed by GitHub.

## Developing without GitHub
`GITHUB_API_URL` and `GITHUB_WEB_URL` point the server at a stand-in; `backend/tests/github_comments.rs` has one.

## Comments from before GitHub
The `comments` table still holds what readers wrote with the old system; no page shows it, and it follows its post to
the Trash and back. `comment_tally` carries their times, so analytics counts them with the new ones.
