# Motion by watching

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
Each popup, list and tab had to ask for its motion (`leaveMotion`, `Reflow`, a keyframe of its own). Three passes added it by hand, and
a check that pressed every control still found 491 parts that came or went in one step. Every new screen added more.

## Decision
- **One watcher for the page** (`frontend/lib/pressMotion.ts`, started by `SiteEnhancements`). After a press or an acting key it looks at
  what was put in, taken out or had `hidden` changed, and plays one entrance or one exit on the outermost part.
- **It only adds what is missing.** A part that already plays an entrance, sits in `[data-own-motion]`, or is carried by a view
  transition is left alone. What leaves is a still, inert copy; the real part is gone at once, so React and the page never wait.
- **Typing, arrow keys and page loads stay still.** So do small parts, long lists going together and tall parts going.
- **Parts shown by a class use the `appears` mixin**, because the watcher does not see styles change.
- **`npm run motion:hidden` measures it**, by the browser's own events, on every page at both widths.

## Why
- The page's own changes are the one place all of them pass through. A wrapper component per case would have meant hundreds of edits and
  the next screen would have been forgotten again.
- React's `<ViewTransition>` around everything was rejected: it holds the page still while it takes its pictures, and it plays one
  transition at a time.
- The check is not a gate in CI. It takes about 20 minutes, and one missing fade should not stop a fix.
