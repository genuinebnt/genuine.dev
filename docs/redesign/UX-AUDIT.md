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

## Sweep at 360 / 768 / 1280 / 1440 / 1800, dark and light (2026-11-02)
Method: real backend with the seed, production frontend build, headless Chromium visiting 10 public and 8 admin routes at five widths in both themes, checking horizontal overflow, controls with no accessible name, inputs with no label, images with no alt, contrast and touch-target size; then a keyboard pass of up to 70 Tab stops per page.
- [x] Horizontal overflow: the Topic page (`.k-frow` rows, 591px wide at 360 and 966px at 768) and the footer (9px at 360, from `.ft2-brand`'s auto grid track) are fixed. Nothing else overflows; the Home chip rows scroll inside their own container by design.
- [x] Accessible names: no button or link without one, no input without a label, no image without alt on any route.
- [x] Focus rings: every tab stop on 14 pages (public and admin) changes look when focused.
- [x] Modals: the editor's dialogs (Publish, Image, Revisions…) had no accessible name, no focus trap, and dropped focus on close. They now label themselves by their title, trap Tab, and return focus to what opened them. Confirm, Search, Shortcuts and Contents already did.
- [x] Touch targets: chips, segmented buttons, footer links and the code Copy button are 20-30px tall on the boards; on coarse pointers they get an invisible 44px hit area (`_kit.scss`) so the look stays 1-1 with the boards. Remaining sub-44px items are text inputs at 31px (`.rail-in`), left as drawn.
- [x] Contrast, dark theme: only the decorative "/" crumb separator is below 4.5:1 (1.39); it is not read as text. Light-theme figures from the sweep were unreliable (my theme override), so light is still unchecked.
- [x] API down: public pages still render (200). `/topics/*` returns 404 instead of an error page when the API is unreachable.

## Still open
- [ ] Contrast in the light theme: measure with the app's own theme switch, not a forced attribute.
- [ ] `/topics/*` shows 404 when the API is down; it should show the unreachable state.
- [ ] Empty/loading states of each admin page with no data (the seed fills every list).
- [ ] Editor at 360 (the phone layout in the Mobile board) and the Graph canvas by keyboard.
