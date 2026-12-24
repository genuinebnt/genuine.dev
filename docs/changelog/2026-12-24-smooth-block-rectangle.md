## Smooth block rectangle
- The rectangle for selecting blocks in the editor is drawn by the graphics card: five one-pixel pieces that are only moved and stretched. Before, every frame drew the component again, laid the page out and painted it.
- Block positions are measured once when the drag begins, and again only when the page changes size. The blocks are selected again only when the rectangle reaches a different one.
- A slow pull at the top or bottom edge scrolls evenly. Its steps used to be rounded away at high frame rates.
- Selecting or letting go of a block no longer restyles the whole post: `styles/_prosemirror.scss` takes the place of the sheet Tiptap added by itself.
- Anything that appears after the text (the bar above a block, the drag handle) no longer restyles the whole post either: two table rules ended in `tr:last-child > *`. `lib/stylesheet.test.ts` fails the next one.
- The post is read from its Markdown once when the editor opens, not on every change of the workspace, and the status bar follows the selection by itself.
