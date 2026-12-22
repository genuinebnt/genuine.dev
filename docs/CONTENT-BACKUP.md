# Sample content and content backup

Two Settings sections under **Content** (boards `SampleContent`, `Backup`; ADR-103, ADR-104).

## Sample content

The demo posts, wiki books, series and fake traffic the site ships with are rows marked
`origin = 'seed'`. Everything the owner writes is `origin = 'owner'`.

- **Hide:** Settings → Sample content → switch off. A preview shows counts first. Sample items a reader
  commented on or liked stay and become yours; the rest are removed with the demo activity. Home's
  featured list loses them (and gets them back when you show the sample again).
- **Show:** switch on. The ordinary seed runs and skips any slug you use, so your version always wins and
  nothing is duplicated.
- **Editing** a sample post makes it yours immediately; nothing you edited is ever removed.
- Unset means on, so existing installs behave as before until you choose. The choice survives restarts: a
  restart with the sample hidden does not bring it back.

## Backup to GitHub

Settings → Backup. Create a **private** repository, then a fine-grained personal access token limited to
that one repository with **Contents: Read and write** and nothing else. Paste `owner/name` and the token.
The token is encrypted with `SETTINGS_SECRET_KEY` (default: the JWT secret; rotating it means entering the
token again), is never shown again, and is not part of any backup. Public repositories are refused: drafts
are included.

**Back up now** or a daily or weekly schedule (03:00 UTC). Each run is listed with its result and commit;
a failed scheduled run raises a notification and an audit event.

Layout (deterministic, so no change means no commit):

```
content/posts/<slug>.md       front matter (JSON between --- fences) + Markdown body; a post's
                              references are in the front matter's `metadata.references`
content/wiki/<slug>.md  content/til/<slug>.md  content/pages/<slug>.md
content/series.json  topics.json  tags.json  tag-aliases.json  glossary.json  redirects.json  ideas.json
content/working-copies.json   unpublished changes to live posts; not ones already published or discarded
content/workflows.json        assistant routines with every saved version; no runs, timers or inbound tokens
content/assistant-memories.json   what the assistant keeps in mind, approved or waiting; not trashed or refused ones
content/assistant-conversations.json   conversations with the assistant, with their messages; not deleted ones, run logs or attached files
content/assistant-skills.json     imported skills, as their SKILL.md text
content/assistant-specs.json      agent specs, every version
content/settings.json         site profile, theme, navigation, featured, writing goal, routine switches, style sheet,
                              post recipes (no secrets)
content/media.json            the uploaded images, as a list
content/manifest.json
images/<file name>            the images themselves, when Settings → Backup → Images is on
```

The image copy goes on after the writing is pushed. It sends only files the repository lacks (an upload's name is never
reused), 20 to a commit, a second apart and at most 400 a run; the next run carries on. A run's row says how many were
new and how many are there, or why it stopped (`infra::content_backup::images`).

Restoring memories only adds: a note the database already has, trashed or not, is left alone. A restored skill
comes back **switched off**. The drill reads every memory, skill and spec back and reports their counts.

Unpublished changes are restored after the documents, onto a post that has none of its own here. On a post that reads as it did
in the backup they can be published at once; on one that changed since, publishing asks to compare first.

A restored routine always comes back **switched off** (and without its inbound token): the owner turns it on again on purpose. The restore drill checks that every routine and all its versions came back and reports a "routines" line in its counts.

Sample content is not backed up. Database dumps stay with `scripts/backup.sh` (ADR-085).

## Restore

Settings → Backup → **Import from backup…** shows a preview, then **Import**. Import only adds:
documents the database lacks, and missing series, glossary terms, redirects and so on. A document that
exists with different content keeps the database's copy; an image this server lacks comes back with its resized copies; your document replaces a sample one with the same
slug. Into a database with none of your writing yet, topics and settings are restored too. Importing twice
adds nothing.

## Restore drill

Settings → Backup → **Restore drill** restores the newest backup into a throwaway database every month (and on
demand) and shows what it proved: see `docs/DISASTER-RECOVERY.md` and ADR-108. It reads the repository like Import
does and never changes the live database.

## Tests

`cargo test --test sample_content_and_backup` (Docker, or set `TEST_DATABASE_SERVER_URL=postgres://…@host:port`
to use a server you started): hide and show without clashes, export → import → export identity, import
never overwriting.
