## A small working toy inside a post

- `:::toy "Title"` puts a small page the reader plays with into a post, for ideas a picture can't show (board `redesign/DrawingAndMedia.html` section 6). It is HTML, CSS and a script in one fence, and it wears the site's colours, buttons and sliders without writing them.
- It runs in a sealed frame: no cookies, no storage, no way to the page around it and no request to anywhere (`/sealed` with a policy of its own; ADR 2026-12-23-toys-in-a-sealed-frame). The rules of the pages themselves stay as strict as they were.
- Before the assistant may offer one it is opened on a 320 px phone, used, and checked: opens without an error, fits, works with the keyboard, is still when animation is off, asks the internet for nothing, weighs under 60 KB. One that fails goes back to the assistant with the reason, so the owner sees only toys that work. The same check covers toys written with "Ask AI" in the editor.
- The card shows the toy itself to try, the six checks, "Add to the post" and "Ask for a change", which starts the next message for the owner to finish.
- It runs in the editor too: the first press picks the block, as on any other, and the next ones are the toy's. There, on the card and while it is tried, a loop that has no end is stopped after a second and a half, so it cannot freeze the page with your work in it.
- A new toy's code is on the card under "What it is written as".
- Feeds, books, print and readers without scripts get the title and the words that say what it shows.
- The sample article about `SKIP LOCKED` has the one from the board.
