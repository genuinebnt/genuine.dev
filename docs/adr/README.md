# Decisions (ADRs)

One file per decision, named `YYYY-MM-DD-<slug>.md`. The file name is the id: cite it as
`ADR 2026-12-21-collision-free-entries`. Nobody picks the "next number", so two threads can never collide.

```
python3 scripts/entries.py new adr <slug> [--title "The decision as a sentence"]
```

A file starts with `# <the decision>`, then `- Date:`, `- Status: ✅ accepted | ⏳ proposed | ⛔ superseded by <id>`
and `- Supersedes:`, then Context, Decision and Why. To supersede an older one, set its status line (or, for the
numbered ones, its row in the table) to `⛔ superseded by <id>`; do not rewrite its text.

Decisions up to ADR 209 are the numbered table in [../ARCHITECTURE.md](../ARCHITECTURE.md) §5. That table is closed:
CI fails a new row. Where a number there has a letter (`195b`), two decisions had been given the same number; the bare
number is the earlier one.
