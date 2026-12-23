## A default look for light mode and one for dark mode
- Settings → Appearance sets a theme and an accent for light mode and, apart from them, for dark mode. The theme choices are the header picker's cards, drawn in the mode they are for, and the preview turns to the mode being edited.
- A visitor who picked nothing gets the look of the mode their device is in, before first paint. A reader's own picks still win, and a topic's colour still wins over the default accent on its articles.
- The Preview's accent row is gone: it only ever changed the owner's own browser, and the accent is now part of each default look. "Use on this device" stays, and the header's Appearance menu still picks a personal accent.
- Zen's Night and Day and the draft preview use the look the reader has in that mode, accent included.
- The theme saved before this stands for both modes, so nothing changes for visitors until the owner saves.
- The assistant's `settings.set_theme` takes the four new fields.
