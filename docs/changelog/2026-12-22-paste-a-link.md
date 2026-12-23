## Choices when pasting a link

- An address pasted into the text offers its other forms: the page's title or a card. Escape, or typing on, keeps the address. The link box offers the same for a link that is already there. The server reads the title through the link checker, as it does for references.
- `:::link-card` is a link on a line of its own with its title, a line about it and its site. When the address is a YouTube video, the card plays it in the page, from the moment the address names. One block does both.
- A page with a video asks YouTube for nothing until the reader presses play (ADR 2026-12-22-video-on-request).
- A YouTube link's title now comes from YouTube's own title service, also in "Find in draft": it sits too far down the video's page to be read there.
- In an EPUB and on paper a card or a video is its title and its address: there is nothing to press there.
- ⌘K pressed right after a click on a link opens the link box: the editor now reads the cursor the browser shows, since it hears of a click's new cursor a moment later (`lib/editor/cursor.ts`). It used to open search.
