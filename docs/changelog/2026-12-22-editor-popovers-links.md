## Editor menus and the link box from the keyboard
- Fixed: the link box (⌘K, the strip's Link, the selection menu) never took the focus, so what was typed went into the text over the selection. The block search in Insert did not either.
- The link box opens with the address or page the link already points at, "Remove link" also removes a `[[wikilink]]`, a bare domain such as `example.com` becomes an address instead of a new page named after it, and Enter with nothing to link keeps the box open.
- A button's menu (paragraph style, code language, document actions) opened from the keyboard takes the focus: arrows, Home, End and first letters move in it, Escape and a choice give the focus back to the button.
- The `[[` picker is announced to screen readers, starts from the top as you type, and a resting mouse no longer takes its highlight.
