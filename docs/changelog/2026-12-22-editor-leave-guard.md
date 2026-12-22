## Leaving the editor no longer drops unsaved typing
- Opening another file on a live post lost what had been typed, with no warning: the browser's `beforeunload` does not fire on a move inside the app. A draft is now saved before the move, and a live or scheduled post's text goes to its pending changes; only a new post, or a save that fails, asks first.
- The copy kept on this device is written as the editor goes (a link, ⌘K, Back, closing the tab), and now carries the tags, cover, topic and series too. The offer to restore it stays until dismissed.
- On a phone the editor's notices had no action button (Restore, Undo): the activity bar's `.act` rule also hid it.
