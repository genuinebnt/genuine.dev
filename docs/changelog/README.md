# Changelog entries

One file per change, so parallel threads never edit the same lines. [../CHANGELOG.md](../CHANGELOG.md) is the frozen
archive up to 2026-12-21; everything after it lives here.

```
python3 scripts/entries.py new changelog <slug> [--title "..."]   # docs/changelog/YYYY-MM-DD-<slug>.md
python3 scripts/entries.py build-changelog                         # all entries newest first, then the archive
python3 scripts/entries.py build-changelog --write                 # same, into docs/changelog/_combined.md (git-ignored)
```

A file is a `## Title` line followed by the bullets that used to go under a dated heading (what changed, and why when
it is not obvious). Use the real date; the file name carries it and the assembled log adds it to the heading. One file
per pull request is the norm. Never edit another thread's entry, add a new one.
