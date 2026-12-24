## Every small menu and popup looks and works like the article's
- Fifteen popups had drawn their own box (corners from 8 to 16 pixels, black shadows, blur): they take `menu-shell`, the box of the article's menu.
- About sixty icon buttons typed a character ("×", "⋯", "‹", "▾"), whose size and weight came from whatever font was there: `LineIcon` and `CloseIcon` draw them, `lib/lineIcon.ts` does the same outside React, and ESLint `genuine/drawn-icons` refuses a new one.
- The arrow keys, a typed letter and Escape work in the menus that only looked like menus: a selection's "More", Tools, Convert and Make a block, the floating assistant's layouts, a code project's symbols. The keys get the focus only when they opened the menu, so a pointer keeps the selection (`components/ui/menuFocus.ts`).
- A code project's View options have an icon a row, like every other menu; its symbols can be pressed with a thumb.
- On a phone: options in a dropdown and in suggestions are 44px, a row's "⋯" opens the same list as the article's menu instead of a stack of buttons, the assistant's list of posts puts what a post is under its title instead of off the screen, "Turn into" no longer opens behind the panel, and the Publish dialog's count wraps instead of being cut.
- The selection's bar is 30px with 13px words (it was 24px and 11.5px). The notifications no longer have a ring round the whole panel.
- Settings > Packs on a phone: a pack's list of tools could slide sideways, which cut the first letter of every name.
- Listen: its title is in the site's reading face, and Skip says Back and Next (it was "‹ ¶" and "¶ ›").
