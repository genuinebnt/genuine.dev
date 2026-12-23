## Lint rules that catch copied code

- ESLint `genuine/no-copied-function` fails a function that says the same as one in another file (45 tokens or more, whatever it is called), because a bug fixed in one copy stays in the other. The 14 it found now share one: menu keys, "back to the code area" after a panel closes, the arrow keys on a list's handles, the facts of an insight, the request that asks a model to correct itself, and the drawings festivals share.
- ESLint `genuine/use-plural` fails a hand-written "1 post / 2 posts"; about 220 of them now use `plural`, so counts above 999 are grouped everywhere.
- ESLint `no-restricted-syntax` also asks for `DAY_MS` and `twoDigits` from `lib/dates`.
- Stylelint fails a rule that hides words for screen readers by hand; `.k-spoken` and `spoken-only` are the one way.
- TypeScript's `noUnusedLocals` is on: 106 unused imports and values are gone, among them a drawing nothing showed.
- The menus of Cite and of an insight's Snooze also go to an item by its first letter, as the other menus do.
- A new push to an open pull request no longer waits 10 to 20 minutes for the old run: its parity and advisory jobs used `always()`, which GitHub keeps running after a cancel. `CI result` keeps it, since it must still fail when a job it needs fails or is cancelled.
