## A menu stays on the side of its button where it opened

- Scrolling a little under an open menu could throw it from above its button to below it, because every scroll chose the side with the most room again. A scroll now only carries the menu along (`components/editor/Popover.tsx`, `components/ui/useFloatingMenu.ts`); the side is chosen when it opens, when the window changes size and when what is in it changes.
- The check of what opens on a press found it now and then, depending on where the button stood when it was pressed.
