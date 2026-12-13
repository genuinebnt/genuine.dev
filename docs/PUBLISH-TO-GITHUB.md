# Publish to GitHub

Settings → Publish mirrors the owner's **published** posts into one public GitHub repository, so readers can
read the source, clone and run the code, and discuss each post on GitHub. Decision record: ADR-100 in
[ARCHITECTURE.md](ARCHITECTURE.md). Board: `docs/redesign/Publish.dc.html`.

## Set up
1. Create an empty **public** repository, for example `you/articles`. Turn on **Discussions** in its settings.
2. Create a fine-grained personal access token limited to that repository with **Contents** and **Discussions**
   read and write.
3. Settings → Publish: enter `you/articles`, paste the token, pick what goes in the repo, then **Test connection**
   and **Sync now**. The token is sealed on the server and only its last four characters are shown again.

## What is written
| Mode | `posts/<slug>.md` | `code/<slug>/…` |
|---|---|---|
| Articles and code (default) | full Markdown with front matter | every fenced block as a file, plus a README linking to the article |
| Code only | no | the same code folders; the root README links to the site |
| Articles only | yes | no |

A post's references (Editor → Document → References) end the article as a `## References` list.

Also `README.md` (index) and `LICENSE` (MIT, CC BY 4.0 or none). Only these paths belong to the mirror; other
files in the repository are never changed. Drafts, scheduled posts and seed content are never written.
Fences with no language, or `text`, `txt`, `plain`, `console`, `output`, do not become files. A fence's
`filename=` is reduced to a plain file name, so it cannot write outside the post's folder.

## When it syncs
After any content write (publish, edit, unpublish, delete, a scheduled post going live), five seconds later so a
burst is one commit; every 15 minutes as a safety net; on **Sync now**; and when the settings are saved. A sync with
nothing to change makes no commit. The commit author is the token's user. Failures are shown in the history and
retried on the next trigger.

## Discussions and links
Each post gets one Discussion in the repository (category General, else the first category), created on its first
sync and remembered in `github_post_discussions`. The post page's right rail shows **Discuss on GitHub**,
**View source** (the code folder) and **Open on GitHub** (the article).

## Direction of travel
One way only: the site is the source of truth. Pull requests on the repository are suggestions the owner applies
in the editor; nothing is imported back, and edits made directly in the repository are overwritten by the next
sync of that post.
