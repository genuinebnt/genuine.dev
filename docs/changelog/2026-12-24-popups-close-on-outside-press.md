## What opens over the page closes on a press beside it
- These stayed open until their own button was pressed again: the reading tools' bar on a post, the companion's list of sections, the graph's legend, the actions list in search, the assistant's `/` and `@` lists, Schedule, Topic, Tags, Series and Email on the Library's selection bar, and the references list of a code project. A press beside them closes them now, and so does Escape.
- On an iPhone a tap beside a dialog did nothing: dialogs listened for a mouse, and Safari sends no mouse events for a tap on plain page. Every dialog, search, the shortcut sheet and the calendar now lie on one shared part, `components/ui/Scrim.tsx`. Selecting text in a dialog and letting go beside it does not close it.
- Capture stays open on a press beside it while there are words in it, so they are not lost.
- A press in an embedded page (a video, a sandboxed drawing) counts as a press beside the menu too.
- A date or list opened inside a popup closes together with it on one press outside, not on two.
- One hook, `hooks/useDismiss.ts`, replaces the listeners that eight popups each wrote themselves.
- `npm run layout:hidden` now presses beside everything a press opens, then Escape, on desktop and phone, and fails on what stays. ESLint refuses a new `mousedown` closer.
- An open menu on the editor's block bar ("Turn into", the tones) takes Escape before the text does. Escape used to select or leave the block and the menu stayed.
- Pressing Update or Retry twice while the live text loads asks to publish once. The second question used to come back after the first was closed.
