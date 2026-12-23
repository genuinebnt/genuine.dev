## Links as small buttons
- Links in articles, wiki pages, the editor and assistant answers are small grey buttons, barely raised, instead of underlined words (board 55, `text-link` in `_tokens.scss`). They rise by a pixel under the pointer and go down when pressed. A link to another site ends in a small arrow. The underline is back under more contrast, forced colours and in print.
- The words ⌘K matched are drawn the same way.
- The card of a link is larger and unfolds from it: the post's cover drawing, title, summary and the minutes left. It opens after half a second, not 280 ms, so moving along the words opens nothing. Links to other sites have a small card with the site's name and the page's address, and links in assistant answers have cards too.
- A card no longer covers a link that runs over two lines: it hangs from the last line, or stands on the first.
- A link of 24 characters or fewer stays on one line. The renderer marks it, so `RENDERER_VERSION` is 39 and stored pages are rendered again once.
- The card stays when a block further up changes its height: only a link that moves on the screen closes its card. On a phone the list of posts is there before a finger rests on a link, because Chrome holds back loading during a touch.
- In an assistant answer, a link to one of the site's own pages has the card and no longer the tip with its address. A link to another site keeps the tip and gets no card, because the tip shows all that the address carries.
- The card also opens for a link that Tab brings into view from further down, and it no longer opens for a link the pointer has already left.
