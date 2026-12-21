## 2026-12-21 — The docked assistant is narrower and can be resized
- The docked column defaults to 340px instead of 380px and can be dragged wider or narrower (280–560px) from a grip on its left edge; the page's right padding reads the same `--ag-dock-w`, and the width is remembered. Why: the page keeps its window-width breakpoints, so every pixel the column takes is felt as a cramped page.
- The column's header shows "Open as a page" as an icon, so its buttons fit the narrower width.
