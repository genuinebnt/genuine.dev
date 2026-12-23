# On a phone an area's tabs are pages one swipe apart

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the phone parts of ADR 168b, 172 and 196 (the Graph's list and drawer stay for tablets and laptops)

## Context
The owner asked for the desktop's design "if it was created as a mobile app first" and approved the board `docs/redesign/Refresh55-Phone-app.html`. Until then a phone had each desktop page with its columns dropped under each other, so an area's second and third view were far down the page or behind a control.

## Decision
`components/phone/PhonePages.tsx` draws an area's tabs as pages side by side. The one in use is ordinary content of the document, so the window scrolls it and the browser's own bars, find and share work as on any page. A finger brings the neighbour in beside it, each page keeps its own place, and the address is rewritten without asking the server, which would only send what is already there. The header's tabs (`PhoneTabs`) follow the finger through one small store, `lib/phonePages.ts`.

Each public page renders its phone pages first and its desktop page after, and the style sheet shows one of them, because the server does not know the screen. The desktop page is never a second source: both read the same lists and the same helpers. The exception is the graph (`GraphScreen`): each side runs a layout of its own, so in the browser only the one on screen is kept.

`GraphCanvas` serves both. A phone tells it how much of the canvas its find field and card cover (`covered`), and it frames what was asked for in what is left. It stands still while it is off the screen.

`alsoInExplore()` in `lib/navigation.ts` is the one list of what Explore holds beside the graph, for the desktop's tabs and the phone's page of links.

## Why
A route per tab, with the framework's own navigation, cannot be dragged: the next page is not there until the server has answered. A horizontal scroll container was rejected, because the page would then scroll inside a pane: the browser's address bar would never leave and every place would be lost on a turn of the phone.

What a phone leaves out, by the owner's leave ("You can hide settings or items if not as long as they are not highly important"): the graph's list, path and lookalike modes, its legend and filters, and Home's most-read list, which is a page of Articles.
