## Pages refuse scripts the site did not write

- The Content-Security-Policy is enforced instead of only reported, and no longer allows inline scripts: each page carries a new nonce that its own scripts must show (`proxy.ts`, `lib/contentPolicy.ts`, ADR 2026-12-22-content-policy-by-nonce). A script that slips into a page does not run.
- Live-update sockets may only go to the site itself; before, any address was allowed.
- Settings, Security lists what was blocked instead of what would have been.
- The layout check fails when a page's own policy blocks something on it, so a new embed or inline script is caught before it ships.
