# The series routes write the journal row in their own transaction, and a change of parts fills in what it moved

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
ADR 211 moved ideas, glossary terms and redirects onto route-written journal rows. Series were the next record: `series.create`, `update`, `delete` and `set_parts` still journaled after the save. `set_parts` is different from the others because the tool cannot know the "after": moving a post out of another series renumbers that series, and removing a part clears its label.

## Decision
- `PgSeriesRepository` write methods and `set_series_parts` take an optional `ChangeNote` and end their transaction with `journal::commit_noted`; `SetSeriesParts::noting` is the use-case form.
- For `set_parts` the repository reads every placed post before and after the write inside the transaction and replaces a made note's before and after with the difference (`noting_moved`). An undo note is unchanged.
- `ChangeNote::TakenBack` carries an optional `target` so a renamed series' inverse row is about its restored address.

## Why
The row and the change must not be able to disagree, and only the write knows what it moved. Predicting the moved placements in the tool would repeat the repository's renumbering rules and drift. Rejected: reading the Library before and after in the tool and journaling afterwards (two steps, which is what this removes).
