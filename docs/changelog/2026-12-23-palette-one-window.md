## ⌘K as one window: actions, the assistant in place, and cards

- A second ⌘K (⋯ on a phone) lists what can be done with the selected row: open in a new tab, ask about it, edit, copy its link, pin, publish or unpublish. The list can be searched and shows each action's own key.
- ⇥ turns the same window into the assistant. The answer is written there, with its code and the pages it used, and ⌘K then offers copying it, a new draft from it, asking again and carrying on in the panel. The page behind goes with the question unless its chip is pressed away.
- Esc, or ⌫ in an empty box, goes back one step instead of closing everything.
- The owner's window opens on three live facts: the next scheduled post, readers in the last 24 hours and what waits for an answer. A reader gets the page they stopped at and the newest post. ← and → choose one; each can be hidden and shown again.
- "Schedule a post" asks for the post and the time in the window's own bar. The words "a post" were read as a filter on posts, which hid the command.
- ⌥1 to ⌥9 open the pinned rows, and ↑ on the first row brings back past searches.
- Section names no longer end in the "#" of their link.
- `window.__getEditorDoc` is gone: the editor already hands its draft to the assistant through `provideContext`.
- The layout check looks at the actions list and the schedule form. Board: `docs/redesign/Refresh54-Palette-one-window.html`.
- Editor, right panel: the answer to "say what to change" stands as the other narrow AI cards do, Apply on a row of its own. Its three buttons wrapped unevenly; the layout check now opens it every time.
- Editor, right panel: 4px between its rows instead of 2, so two neighbours outlined at once (one open, the next focused) no longer touch. The layout check failed on this for every open PR.
