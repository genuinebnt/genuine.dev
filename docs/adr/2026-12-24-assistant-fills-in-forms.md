# The assistant works on an admin page through what the page says it has

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
The assistant's screen actions stopped at the editor and at opening a page. The owner asked for filters, row selection and form filling on admin pages (AGENT-PLAN §71.3), with the last press theirs and no passwords, and approved the look of a filled field (docs/redesign/AssistantForms.dc.html).

## Decision
A page registers what it has: a list with its filters, rows and ticks (`usePageList`, `lib/actions/lists.ts`), and each settings row its field (`SettingField`, `lib/actions/fields.ts`). `ui.snapshot` names them, and three actions work on all of them: `ui.set_filter` and `ui.select_rows` (T0) and `ui.fill_field` (T2). They call the setters the page's own controls call.

`ui.fill_field` only types. The value sits in the form's unsaved draft, marked, with what stood there before and an Undo; Save is the owner's. It refuses a password or a key (known by the field's kind, not by whether it is shown as dots), a row that is kept the moment it changes, and a row that says where keys or drafts are sent (`ownerOnly`).

## Why
- Named things rather than clicks on places: a page can be redrawn without breaking a run, and a button that saves, sends or deletes cannot be reached at all.
- A control says what it holds through `useFieldControl`, so a new settings row can be filled in without a line of its own, and a row nobody thought about is refused rather than guessed.
- T2 may run with nobody asked, also after strangers' words were read, because nothing leaves the browser until the owner saves. That is why the addresses that receive keys and drafts are left out: there one unread Save would be enough.
- Rejected: a card for each filled field (the form is the card); driving the page by selectors or coordinates.
