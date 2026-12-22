# The owner's sign-in is a cookie page scripts cannot read, honoured only for this site's own pages

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the token kept in `localStorage` and sent as a bearer header or in a WebSocket address (ADR-075, ADR-176b describe parts of it)

## Context
The admin token sat in `localStorage`, where any script that got onto a page could copy it and use it from another machine for the rest of its day. WebSockets carried it in their address, which ends up in proxy logs.

## Decision
Signing in, a passkey, "Stay signed in" and "Sign out everywhere" answer with the token in a cookie only: `__Host-owner`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, one day (`owner` without the prefix and `Secure` when the site runs over http, as in development). The body carries only `{ "ends_at": <unix seconds> }`, which the page keeps to know when to warn; it is a hint for what to draw and proves nothing.

A browser adds a cookie by itself, so the cookie counts only when one of this site's pages asked (`api/owner_cookie.rs`): `Sec-Fetch-Site: same-origin`, or an `Origin` equal to `SITE_URL`'s. With neither header only a read is allowed. This matters because the apps on neighbouring subdomains are the same site to `SameSite`.

`Authorization: Bearer` still works, for the assistant's in-process calls and for scripts (`scripts/sandbox.sh token`). It wins over the cookie and is never topped up by it. MCP, operations, runner and workflow tokens are separate and unchanged. What a token may do, how long it lasts and how it is revoked did not change.

## Consequences
- `SITE_URL` must be the address the owner uses. It already had to be for links in emails.
- A signed-in browser had to sign in once more after the switch; the old `localStorage` copy is deleted on the next page view.
- A script on the page can still act as the owner while the page is open. Stopping that is the job of the Content-Security-Policy.
- In development the page and the API have different ports, so both must be opened as `localhost`, not `127.0.0.1`.

## Rejected
- A CSRF token in the page: a second secret to keep in step, for what the browser's own headers already say.
- A Next.js route that holds the cookie and adds the bearer header: one more hop for uploads, streams and sockets.
