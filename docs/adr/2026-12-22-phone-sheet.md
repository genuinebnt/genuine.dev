# One bottom sheet, and history that leaves the page where it is

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the parts of 162b (`dismiss()` on a layer) and 173b (`_landscape.scss` as the place for sheets) in ARCHITECTURE.md §5

## Context
A phone had six bottom sheets, each with its own markup, scrim and motion: contents, Filters, the Graph's selected page, ⌘K, answers and the assistant. Most drew a grip that did nothing, none had an exit, the page scrolled behind them, and focus went in and out in some and not in others. A choice made inside a sheet also raced the sheet's own history entry: a section link pushed `#section`, then the closing sheet popped it.

## Decision
- `components/ui/Sheet.tsx` and `styles/_sheet.scss` are the only bottom sheet. It owns the scrim, the page lock, the grip and header that pull to close, Back and Escape, focus in and back to the opener, the keyboard's visible height, and the right-edge form on a phone held sideways. A consumer passes a title and content, and sets `--sheet-max`, `--sheet-size` or `--sheet-z`.
- It is mounted always and switched with `open`. Entrance and exit are CSS transitions with `@starting-style`; it unmounts when `getAnimations()` says the exit has ended. Changing `view` swaps the content inside the open sheet, which glides to its new height, so contents to a reading tool is one sheet with a back button and one history entry.
- What is chosen inside a layer runs after `closeTopLayer()` from `lib/layerHistory.ts` resolves; `lib/jumpTo.ts` holds that order for sections and highlights.
- A layer's entry is the same page, so `history.scrollRestoration` is `manual` from the first layer opening until the last one's entry is popped, or until a link inside a layer has opened another page and left that entry behind. Closing a layer never moves the page. The page such a link left keeps `manual`, so its place comes back from `ScrollMemory`, not from the browser.
- `lib/visitTrail.ts` counts the site's own pages behind the current one, from route changes, and is the one place that knows Back or Forward from a new visit. Next tells it as each change starts (`instrumentation-client.ts`); a `popstate` listener of ours runs only after the new page is in place. The reader's Back button uses it, because `document.referrer` does not change on client navigation.

## Why
Transitions can be caught halfway: a sheet closed while it opens, or taken by a finger, carries on from where it is. Keyframes restart, which is what made a short pull flash. Waiting for `getAnimations()` needs no second copy of the duration and ends at once under Reduce motion.

Rejected: `<dialog>` with `showModal()`, because the Graph's sheet leaves the page in use and top-layer elements cover the toasts; a drag library, for one gesture in one direction; and an unmounting component with a timer for the exit, which repeats the duration in script.
