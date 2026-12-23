# A link in running text is a small grey button, and its card unfolds from it

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (the link card of board 24, M143, is redrawn)

## Context
The owner wanted something better than an underline for links, in articles and in ⌘K: "a button kind with shadow and little popped up", then "Subtle no colors and tiny padding". The board is `docs/redesign/Refresh55-Links.html`. The card that opened on a link showed a strip of colour, a title and a time, and opened after 280 ms.

## Decision
`text-link` in `styles/_tokens.scss` draws a link in running text, and `$text-link` beside it says which links those are: one without a class of its own, a wikilink or a "Figure n". Articles, wiki pages, the editor and every assistant answer use it. `matched-words` draws the words ⌘K matched the same way.

A link to another site ends in a small arrow. Under more contrast, forced colours and in print the underline is back, because there a soft edge does not tell a link from its text.

The renderer marks the words of a link of 24 characters or fewer (`<span class="whole">`), and the page keeps those on one line. A longer link runs over with its cut ends open.

The card (`components/post/LinkPreview.tsx`) opens after half a second, unfolds from the link's edge, and shows the post's cover drawing, title, summary and the minutes left. The server sends what the cards of the linked posts show along with the page (`linkedPosts`), so a card needs no request. A link it does not know (a wiki page, a link in an answer) is looked up in the site's list when a reader rests on it. A link to another site shows its name and address, from the link alone: nothing is asked of that site.

In an assistant answer another site has no card. The tip with the whole address stays there (`lib/agent/answer.ts`), since a fooled model could have put something in it that the name and path would not show.

## Why
- A button of two words on two lines looks like two buttons. CSS cannot count a link's characters and a script would move text after the page has loaded, so the renderer does it, as it already does for long code.
- The lower edge is a border and not a shadow. With a shadow, a pointer on the link's last pixel would leave the link as it rises, and it would jump up and down.
- Half a second: Wikipedia settled on 650 ms for its previews because people move the pointer along the words they read.
- Rejected: a coloured edge or face (too loud with several links in a paragraph), a ring that shows how much is read (the card says it), and fetching another site's title and picture (it would tell that site who reads what).
- No request for the site's list from every article: `/api/search/index` parses the HTML of every page each time it is asked, and Chrome holds back loading while a finger is down, so on a phone it came seconds late.
