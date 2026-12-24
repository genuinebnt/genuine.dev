# Theme settings on the real page

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Settings showed three pictures of a theme, taken beforehand. The owner wants to see every screen of it one after the other, to switch every part on and off (also what was taken out, such as the line beside a series), and to set what only that theme can do. A picture taken beforehand cannot show any of that.

## Decision
- **The preview is the site.** The slideshow holds a page of the site in a frame (`?theme-frame&festival=<theme>`), made as small as it has to be. The settings send it how the theme is set (`postMessage`, own origin only) before that is saved, so a switch shows at once. `lib/themeFrame.ts` has the messages and the script that runs first in such a page: it gives the page a copy of the browser's storage, so nothing read or picked is remembered, and lets no press through. It is not counted as a visit. Only the site itself may frame it (`frame-ancestors 'self'`), and only at that address.
- **The switches are the list of places.** `PLACES` in `lib/themeChoices.ts` is the one list; the words in `DOES`, the switches and what `partsHere` looks for all come from it. A part that is off is never measured or drawn, and the stylesheet gives its room back (`data-festival-off`). A drawing that was taken out stays as a place that is off at first (`OFF_AT_FIRST`).
- **Each theme's own options** are `THEME_OPTIONS` in `lib/themeOptions.ts`, which every theme has to fill in. The drawings read them typed, with `ownOf(theme, look)`.
- **Stored** in the site's `festivals` settings as `themes`, and only what differs from how a theme comes. The server checks the shape and the theme's name, not the names of parts and options: those are the frontend's, and one it no longer has counts as not set.
- The pictures of an article and of the footer are gone from `public/festivals`. Home's stay, for the moment before the page is ready.
- The picture in a shared link is Home's scene as the theme comes. It is not drawn anew for an option, and there is none where that scene is off.

## Why
Drawing only the theme's parts in the settings, without the page, was rejected: what stands where depends on the page's own cards and words, so the preview would have been a second site to keep up. New pictures for every combination of switches were never possible. One frame at a time is alive, because each has a canvas for every drawing.
