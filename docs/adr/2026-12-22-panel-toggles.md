# Side panels are toggled from the end of the header's second row

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the `OneRailLayout` part of 173b

## Context
The docked assistant takes 340px of the window, so pages with two side panels get squeezed and the layouts leave a panel
out. Only the editor had panel toggles. The owner wanted VS Code style toggles everywhere, in the sub bar, and wanted a
panel that lost its room to still be reachable, at any width.

## Decision
- Two icons sit at the right end of the header's second row on every page with a side panel. `⌘\` and `⌥⌘\` do the same.
  Phones have neither: their pages have their own sheets.
- A panel is any element with `data-panel="left|right"`; its frame marks the centre column `data-panel-main`. One
  component (`PanelToggles`) and one stylesheet (`_panels.scss`) serve every page.
- The choice is shown or hidden per kind of page (`lib/panels.ts`), kept in the browser and applied before paint as
  `data-panel-left` / `data-panel-right` on `<html>`.
- A layout still decides what fits (container queries). The icon shows what is on the screen. Asking for a panel with no
  room opens it over the page as a popover until it is closed.
- The article page's own toggles, its `⌘B` and the tablet "Pages" strip are gone. The editor keeps its own two buttons,
  and a closed right panel leaves no rail.

## Why
- One place that does not move: "More" in the Library bar is not always there, and per panel corner buttons with edge
  tabs were rejected as not clean.
- A popover sits in the top layer, so no frame's containment, transform or stacking order can clip it, and the panel
  stays the same element with its state.
- Automatic hiding stays plain CSS, so it needs no script and cannot disagree with a saved choice: the choice is only
  about what the person asked for.
