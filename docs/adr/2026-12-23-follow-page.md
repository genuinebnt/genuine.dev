# Newsletter and feeds are one Follow page, outside the header's areas

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the newsletter and feeds parts of ADR 2026-12-22-extras-pages, and its switcher on a desktop

## Context
The newsletter archive and the feeds shared a frame and a switcher with the glossary, guestbook, short notes and changelog, but the Explore tabs in the header did not list them. The owner asked whether they belong there. They hold nothing to explore: both answer "how do I get the next post", which the header asked twice more, with a Subscribe button and a feed icon. The owner approved the board `redesign/Refresh58-Follow.html`.

## Decision
- `/follow` (`components/follow/FollowPage.tsx`) has two parts, by email (`ByEmail`) and in a reader app (`FeedPicker`). A desktop shows one under the other, a phone as two `PhonePages`.
- `follow` is a `HeaderArea` of its own in `lib/navigation.ts`, but not one of `PUBLIC_AREAS`: those are the areas Settings orders, names and switches off, mirrored by the backend. So no area tab and no dock button is lit there, and its crumb starts at Home.
- A link that means the email form uses `FOLLOW_EMAIL_HREF` (`/follow#email`). `_features.scss` hides that one address while the newsletter is off, so no caller checks the switch.
- `NewsletterForm` takes what to send. The digest is offered only while `GET /api/newsletter/options` names one, and one series only once a series has a part.
- `/newsletter` and `/feeds` are permanent redirects. The routes under `/newsletter/` are links in emails and stay.

## Why
A fifth area or two more Explore tabs were rejected: the bar and the phone dock are full, and following is something a reader does, not a place they browse. Email for a single topic at sign-up is not offered, because the API takes topics only from an address that is already confirmed.
