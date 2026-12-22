# A video loads from YouTube only when the reader presses play

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A post can point at a talk. YouTube's usual embed loads its player, cookies and about a megabyte of script for every reader, whether or not they watch. The reference list already promises that a visit is not shared with another site until a link is followed.

## Decision
A `:::link-card` whose address is a YouTube video renders a play button that is a plain link to the video, with the title and the channel under it, and no picture from YouTube. `lib/videoBlocks.ts` replaces the button with the player when it is pressed. The player comes from `www.youtube-nocookie.com`, the one address `frame-src` allows beside the site itself.

## Why
The page keeps its promise and its speed, and works without scripts: the link opens the video. The stage has the player's size, so nothing moves when it starts.

Rejected:
- YouTube's thumbnail as the poster: it is a request to YouTube from every reader.
- A `:::video` block beside `:::link-card`: both are an address, a title and a line about it, so an author would choose between two of the same thing. The address says which it is.
- Any site's embed: each one needs its own line in the policy, and a card says as much for a page that is not a video.
