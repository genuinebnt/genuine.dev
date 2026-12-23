## A post opens without a stutter
- The title of the card glides into the post on the browser's main thread, and the post's own work began in the same moment: the title stood still and then jumped. What changes the post's text is done before it is first drawn, and what only measures or loads (`lib/pageSettled.ts`) waits until the page has come in, a little in each frame.
- The topic's colour is set with the page's own markup. It used to restyle every element once more in the middle of the change. The festival's drawings go up once the page has come in.
- Resting on a link asks for the font of code as well as for the page. A post opened from a list had to fetch it first, with the list standing still.
- A drawing that is on the screen already is left as it is. It used to blink out and draw itself again.
- The check of the server in the footer asks for no body. Its answer was never read, and since API answers say `no-store` the browser kept that request open, so the site's own checks waited for a page that never went quiet.
- A post opened from the search palette marks the searched words and scrolls to them once it has come in. Both measure the whole post, and both ran during the glide.
