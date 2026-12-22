## The sign-in moved to a cookie page scripts cannot read

- The admin token left `localStorage` for an `HttpOnly`, `Secure`, `SameSite=Strict` cookie, so a script that gets onto a page can no longer copy the sign-in and use it elsewhere (ADR 2026-12-22-owner-signin-cookie). Everyone signed in has to sign in once more; the old copy is deleted from the browser.
- The API accepts the cookie only for requests this site's own pages make (`api/owner_cookie.rs`), which also shuts out other sites and the apps on neighbouring subdomains.
- Live updates (notifications, analytics) no longer carry the token in their address, where it could end up in logs.
- Sign-in answers carry when the session ends instead of the token. `frontend/parity/owner.mjs` signs the check scripts in, and `scripts/sandbox.sh token` reads the cookie.
