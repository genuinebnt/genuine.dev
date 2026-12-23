## Readers no longer download the editor's styles
- What only the pages under `/admin` draw (the editor, the Library, Settings, sign-in) is in `styles/owner.scss`, loaded by the admin layout. A reader's page gets 110 KB of styles, down from 149 KB (ADR 2026-12-23-owner-stylesheet).
- `_tokens.scss` and `_base.scss` hold only functions and mixins; the variables, themes and bare elements they used to print are in `_theme.scss`. A second stylesheet can now take from them without printing the themes again.
- The dialog and the small card at a selection, which readers' pages show too, moved from the editor's file to `_overlay.scss`.
- `lib/ownerStyles.test.ts` fails when a reader's page draws a class that only `owner.scss` styles.
