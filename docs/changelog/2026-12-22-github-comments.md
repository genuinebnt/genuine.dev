## Comments are GitHub Discussions, shown under each post
- Readers sign in with GitHub and comment, reply, react, edit and delete on the post page; anyone can read. Upvotes show and are given on GitHub, which does not let apps upvote.
- One Discussion per post, opened by the first comment; the owner moderates on GitHub. Rows are in `comment_threads`.
- Set up in Settings → Site, "Comments on GitHub": repository, GitHub App client ID, client secret and private key, with a connection check. Steps in docs/COMMENTS.md.
- Publish to GitHub no longer opens a Discussion per post and the post's "Discuss on GitHub" link is gone; the read-only Discussions token is gone (the App reads). The Library panel uses the App.
- The old self-hosted comment block and its client code are removed from the post page. Stored comments stay in the database.
