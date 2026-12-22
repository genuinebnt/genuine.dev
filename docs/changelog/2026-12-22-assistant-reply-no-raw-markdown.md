## Assistant replies no longer show as raw Markdown at first
- The first reply after a page load was printed as Markdown source until the renderer (WebAssembly, about 430 KB compressed) arrived, because the download only began once there was text to draw.
- The download now starts when a chat box is on screen (assistant page, floating pane, phone) or when an Ask question is sent. A reader who never asks downloads nothing.
- If a reply still gets there first, three dots wait in its place. Plain text is now only the fallback for a renderer that fails to load.
