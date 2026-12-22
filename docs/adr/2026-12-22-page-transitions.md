# Page transitions with React `ViewTransition`

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The boards ask for route changes (M126), a card title gliding into the post header (M68) and a
circular light and dark switch (M80). Client-side navigation does not trigger the CSS
`@view-transition` rule, which covers full page loads only.

## Decision
React's `<ViewTransition>` (React 19.3, no library) wraps the page body, keyed by path, in
`components/motion/PageTransition.tsx`. Public pages get it from `AppChrome`; admin pages get it from
their own layout, which now stays mounted from one admin page to the next. The title glide uses one
shared name, `vt-title`: destination headlines carry `.vt-headline`, and a capture-phase click listener
moves the name onto the clicked title first (a name may be used once per page). The theme switch is a
plain `document.startViewTransition` in `lib/motion.ts`.

## Why
It needs no animation library and covers server-rendered routes. Rejected: a hand-rolled
`startViewTransition` around `router.push`, which has to guess when the new page has rendered.

## Consequences
Browsers without view transitions change pages as before. A new page with its own headline needs
`.vt-headline` and its route in `lib/navMotion.ts`; a title that is not a heading needs `data-vt-title`
to glide. The editor is left out.
