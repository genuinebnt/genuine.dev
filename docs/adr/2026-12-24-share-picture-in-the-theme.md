# The share picture wears the theme only where no copy is kept

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wants every theme to have a share picture (`og:image`). Whoever fetches one may keep it: Facebook's crawler "gathers, caches, and
displays information"[1], Slack caches what it read for about 30 minutes and pictures for an unstated time[2], Discord for about 30
minutes[3], and Telegram did not ask again when a link was sent a second time[4]. A test of social networks over two weeks found that most
only ever look when a link is first posted[5]. So a Christmas card fetched on 20 December could stand under a link in March.

WhatsApp, Signal and Messages on Apple's devices ask from the sender's own device for each message they put a preview in[4][6][7]. The
picture travels in that message, which has its date, and nobody else is handed it.

## Decision
The address of the picture stays the same for everyone, and the server decides by `User-Agent` when it is asked (`frontend/lib/shareTheme.ts`):

- WhatsApp, Signal and Messages get the theme that is on, with `Cache-Control: no-store`. A festival counts as on only while it is on in
  every time zone, so its card ends when the first place on earth has the day after.
- Everyone else, and whoever does not say who they are, gets the plain card, cached as before.
- A world the owner picked for the whole year is the site's own look and goes to everyone. It is part of the hash in the address, so
  picking another one gives every link a new picture. Without such a world all addresses stay as they were.
- `Vary: User-Agent` goes with every answer, for a cache that stands in between.

The scene is Home's, by night, drawn beforehand by `scripts/share-pictures.mjs` (`public/festivals/<theme>-share.png`), because the server
has no canvas. The words move up and the scene stands along the foot of the card. `lib/festival/themes.test.ts` fails for a theme without one.

## Why
- An address with the festival in it (rejected): the page would be read again only when the link is posted again, and until then the old
  address and its copy stay.
- Asking the others to look again after a festival (rejected): only some have a way to, each link by itself, and none promises when.
- The theme for everyone (rejected): it cannot be taken back.

What is not certain: which programs keep pictures is partly from tests of 2019 and 2020, and an agent string can be copied. The rule fails
towards the plain card. A server that calls itself WhatsApp would get a themed one that it is told not to store.

[1]: https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers
[2]: https://api.slack.com/robots
[3]: https://docs.discord.com/developers/link-previews/overview
[4]: https://www.cs.ru.nl/bachelors-theses/2021/Stefan_Popa___1027672___You_Have_Been_Previewed_-_Information_Leaks_of_Content_Previews_in_Mobile_Messengers.pdf
[5]: https://www.ndss-symposium.org/wp-content/uploads/24252-slides.pdf
[6]: https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/
[7]: https://docs.centinelanalytica.com/crawlers/apple-link-preview
