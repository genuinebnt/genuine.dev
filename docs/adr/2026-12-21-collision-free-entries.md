# Changelog entries, ADRs and migrations are one file each, named so two threads cannot pick the same one

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Many threads work in parallel. Each took the next free ADR number (16 numbers ended up used twice), prepended to the top of
the 7,000-line `docs/CHANGELOG.md` (a conflict on every rebase) and chose the next migration number.

## Decision
- A changelog entry is `docs/changelog/YYYY-MM-DD-<slug>.md`; `scripts/entries.py build-changelog` assembles them in front of the archive. `docs/CHANGELOG.md` is frozen.
- An ADR is `docs/adr/YYYY-MM-DD-<slug>.md` and its id is the file name. The numbered table ends at 209; its duplicates carry letters.
- A migration after 0109 is `YYYYMMDDHHMMSS_<snake_case>.sql`. Numbered files stay as they are.
- CI fails a new row in the ADR table, a new section in the archive, a badly named file, a duplicate id and a numbered new migration.

## Why
Names that carry a date and a slug cannot collide in practice, and one file per change leaves nothing to merge. sqlx
orders migrations by version, a timestamp is larger than every numbered version, and `Migrator::run` applies any
migration not yet recorded whatever its position (it only refuses an applied one that is missing or changed), so a
timestamped migration merged after a later one still runs. `scripts/check-migrations.py` is unchanged: it works on
added, edited and removed files and does not care about the name. Renaming merged migrations was rejected because
sqlx stores each version and checksum and the production database would refuse to start.
