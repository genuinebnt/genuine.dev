## Public pages can be kept near the readers

- Cloudflare can now keep the public pages, feeds and public answers near each reader. A kept page answers in about 22 ms where a reader far away waited 200 to 290.
- Everything kept is dropped within a second when something is published or changed, also by the assistant or the schedule.
- Nothing made for the signed-in owner is ever kept, and the admin, search, comments and private addresses are not kept at all.
- It is off until two settings and one Cloudflare rule are in place: `docs/EDGE-COPIES.md`.
- API answers that said nothing about being kept now say `no-store`.
- The Speed page counts no server time for a page that was kept.
