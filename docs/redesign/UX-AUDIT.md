# UX audit

Checklist of every interactive element against the standards in the thread brief. `[x]` = verified or fixed in code,
`[ ]` = still to audit or needs the owner's eyes. Date: 2026-11-02. First pass: file uploads and scroll containment.

## File uploads (cover, site logo/favicon, editor media dialog, import)
- [x] No native file input look: all four `<input type="file">` are `hidden`, opened by a `k-btn` or the dropzone button. `lib/nativeControls.test.ts` now fails any file input that is not `hidden` with an `accept`.
- [x] Type and size limits shown before choosing (`IMAGE_LIMITS_HINT`) and enforced client-side (`imageFileProblem`, mirrors the server's 5 MB cap) so drag-and-drop, which ignores `accept`, cannot send a PDF or a 40 MB file.
- [x] Errors say why: the server's own sentence is shown (`failureReason`), not "Upload failed".
- [x] Drag-over state no longer flickers when the pointer crosses the dropzone's children.
- [x] Progress bar exposes `role="progressbar"` with value; dropzone has a visible focus ring; keyboard opens it (it is a `<button>`).
- [x] Remove / Replace present on cover and site images; library has delete with confirm.
- [x] Cancel an in-flight upload: "Cancel upload" aborts the XHR (`uploadImage` takes an `AbortSignal`); no error is shown for a deliberate cancel.
- [x] Import card accepts a dropped notebook or Markdown file (accent ring while dragging); type and size are validated.

## Scroll containment (CLAUDE.md rule)
- [x] The remaining `overflow: auto` regions in `styles/` (article column, rails, code, math, diagram scrollers) now have `overscroll-behavior: contain`.

## Still to audit (not done in this pass)
- [ ] Focus rings: `outline: none` in `_footer`, `_kit`, `_graph`, `_post`, `_analytics` inputs rely on a wrapper focus style; confirm each shows one.
- [ ] 44px hit targets on mobile (icon buttons, chips, `.ed-mtool` 34px buttons).
- [ ] Contrast of `--dim`/`--mut` text on `--inset`/`--panel` in both themes.
- [ ] ARIA: icon-only buttons without `aria-label`, tab/menu roles, modal focus trap and restore.
- [x] Reduced motion: the blanket rule in `_motion.scss` only applied to the in-app "Reduce motion" switch, so `_post`, `_status`, `_analytics`, `_editor-inline` and `_reading-blocks` ignored the OS setting. It now applies to both.
- [ ] Empty, loading and error states per admin page.
- [ ] Responsive pass at 360/768/1280/1440/1800.
