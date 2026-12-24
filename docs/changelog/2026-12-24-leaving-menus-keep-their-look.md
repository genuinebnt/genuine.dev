## Menus keep their look while they close

- Closing the article's list (the reader helper) showed its headphone and other icons at the full width of the list for a moment. The copy that plays a menu's exit had its `role` attributes taken off, and menu rows are styled by `.k-mi[role]` since the menus got one look, so the copy lost every size. The copy keeps its roles now, which puts right every menu on the site at once.
- `isLayerOpen` (`lib/leaveMotion.ts`) answers "is a menu or dialog open?" for a script and passes over those copies. Zen, the note stack and the editor's Escape use it.
