## A tap on Search is no longer lost on a slow connection
- Search arrives after the page, and nothing listened for its button or ⌘K while its code was on the way. The stand-in now listens until the search box is on the page, and it opens as soon as it arrives (`PaletteLauncher`). The layout check found this once as "search at 1024px: timeout".
