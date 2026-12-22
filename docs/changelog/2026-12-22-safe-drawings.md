## Drawings in posts can no longer carry a script
- `:::diagram`, `:::svg` and the steps of `:::diagram-sequence` publish a drawing with scripts, event handlers, embedded HTML, outside references and CSS that loads something taken out. Before, only `:::safe-svg` did; the others published the SVG as written, so a drawing copied from elsewhere could run code in the owner's signed-in browser.
- The drawing's own animation, class names and spacing stay. 851 existing drawings (468 on the public pages, 383 in the seed posts and docs) come out the same.
- The editor says what was taken out, on the block's line, and shows nothing for a drawing it cannot read. The animation card's preview is cleaned the same way.
- Renderer version 31: stored posts are rendered again at startup.
