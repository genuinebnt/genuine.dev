# The owner's pages have a stylesheet of their own

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: nothing

## Context

Every page waits for the stylesheet before it draws anything. It held the whole site: a reader of one article downloaded the editor, the
Library and Settings, a third of the file. `_tokens.scss` and `_base.scss` printed the themes and element rules besides offering mixins, so
a second stylesheet that used them would have printed all of it twice.

## Decision

- `globals.scss` has what a reader's page draws, and what the owner sees on such a page (the assistant, dialogs, the row menu).
- `owner.scss` has what only the pages under `/admin` draw. `app/admin/layout.tsx` imports it, so it loads after `globals.scss`.
- `_tokens.scss` and `_base.scss` print nothing. `_theme.scss` prints the variables, the themes and the bare elements.
- `lib/ownerStyles.test.ts` follows the imports of every page outside `/admin` and fails when one draws a class only `owner.scss` styles.

## Why

- One boundary that follows the address is easy to keep right. Rejected: a stylesheet per page or per component. A page that shares parts
  with another would load them in an order that depends on where the reader came from.
- Moving partials to the end changes which of two equally strong rules wins. Every screen of the layout check was drawn with both
  versions at its widths and the computed style of every element compared.
