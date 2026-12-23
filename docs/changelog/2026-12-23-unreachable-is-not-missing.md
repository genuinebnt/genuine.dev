## A post is not "not found" while the server restarts

- A post, a wiki page and a series answered 404 when the API could not be reached, as it is for some seconds at each deploy. Since a missing page answers a real 404 again (#880) that would tell search engines to drop them. They answer 500 now.
- The reader sees "Back in a few minutes", and the page comes back by itself. A page made on the server used to say "Something broke": the browser is not given the words of a server error, so the error carries a mark it can read (`UNREACHABLE` in `lib/apiFailure.ts`).
