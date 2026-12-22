## Menus, dialogs and toasts ease in and out (motion, part 3)
- A picture in a post grows from its place into the full-screen viewer (M164).
- Menus, pickers, popovers, search, dialogs and toasts now leave with a short fade instead of vanishing (M137). `lib/leaveMotion.ts` leaves a still copy behind for the length of the exit, so no component holds state open for it.
- Dialogs and their backdrop ease in.
- Undo toasts show a bar with the time left, and wait while pointed at or focused (M119).
- The lit part of a segmented control slides to the new choice (M135).
