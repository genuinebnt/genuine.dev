# Public pages kept near the readers

A trip from a reader to the server and back can take 150 ms or more, whatever the server does. Cloudflare stands between them and
has a data centre near nearly everyone, so it may keep a copy of each public page and answer, and give it out from there.
Measured with a stand-in for Cloudflare and a 150 ms trip: a kept page answers in 22 ms instead of 200 to 290, and Home is drawn
after 152 ms instead of 508.

**It is off until the owner switches it on** (last section). Without both settings nothing is marked, and nothing is kept.

## What is kept
| | Where it is decided | Kept |
|---|---|---|
| Pages | `frontend/lib/edgeCopies.ts`, set in `proxy.ts` | Home, Articles, posts, Series, Topics, Wiki, TIL, Graph, Glossary, Guestbook, Changelog, Discover, Follow. Only with nothing after `?` |
| Answers | `backend/src/api/edge_copies.rs` (`KEPT`) | The lists and documents behind those pages, feeds, sitemap, navigation, search index |
| Neither | | Everything else says `no-store`: the admin, sign-in, search, comments, reactions, the site's status, addresses that hold a secret |

- **Nothing made for the signed-in owner is kept.** A request with the owner's cookie or token never gets the mark. The owner is shown
  a kept page like anyone else, which holds only what a visitor may see; what is for them alone is asked for afterwards, from the browser.
- The mark is the header `Cloudflare-CDN-Cache-Control`: an hour, then a day in which the old copy is given while a new one is fetched.
  Browsers never see it and are told to ask each time.
- **Cloudflare keeps by address alone.** The page server answers one address with a page or with only its data, by what the request's
  headers say. So `gateway/Caddyfile` takes the mark off every request with such a header, and off redirects and failures. Without that, one
  crafted request could put something else in place of a page for everyone.

## When the copies go
All of the site's copies go at once: a post shows on its own page, the lists, its topic, its series, the feeds, the search index and
the navigation, and one request clears them all.

1. A trigger on each table a reader can see something of announces a change (migration `announce_public_changes`). Drafts, notes that
   wait for a yes and the assistant's own tables say nothing.
2. `infra::edge_copies` hears it and asks Cloudflare to drop them, within about a fifth of a second. In the trial a reader saw a new
   glossary term half a second after it was saved.
3. It asks once more after 65 seconds, because a page made right after a change can still hold what a process remembered (redirects,
   for a minute).

They also go when the API starts, when a deployment is recorded (a page names the script files of its build), and when a public answer
failed (the page that needed it may have been made without). A refused clearing is tried again until it works, and is in the log.

**A new table that readers see something of** needs a trigger like those in the migration. **A new public page or answer** is not kept
until it is named in the two files above; name it only if every reader gets the same.

## Switching it on
1. In Cloudflare, *My Profile → API Tokens → Create Token → Custom token*: permission *Zone, Cache Purge, Purge*, for the site's zone
   alone.
2. In `.env` on the server, then deploy:
   ```
   CLOUDFLARE_ZONE_ID=<on the zone's Overview page, under API>
   CLOUDFLARE_PURGE_TOKEN=<the token>
   ```
3. In Cloudflare, *Caching → Cache Rules → Create rule*:
   - When: *Hostname equals* `blog.<domain>` and *URI Path does not start with* `/admin` and *URI Path does not start with* `/api/admin`
   - Then: *Eligible for cache*
   - Edge TTL: **Use cache-control header if present, bypass cache if not**. The other choice, "use default Cloudflare caching behavior if
     not", would keep answers that say nothing.
   - Browser TTL: *Respect origin*

To check: `curl -sI https://blog.<domain>/writing | grep cf-cache-status` says `HIT` the second time.
To switch it off, disable the rule; that works at once.

## What it changes for safety
Each page carries a number used once (a nonce) that its own scripts must show. A kept page gives the same number to every reader until
it is made again. See ADR `2026-12-23-public-pages-kept-near-readers` for why that is acceptable here.
