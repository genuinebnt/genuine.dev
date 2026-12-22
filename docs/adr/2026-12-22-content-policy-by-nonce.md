# The Content-Security-Policy is enforced, and inline scripts run by a nonce made for each page view

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the report-only policy (ADR-091 keeps its report store)

## Context
The policy only reported. It also allowed `'unsafe-inline'`, so enforcing it as it was would have stopped nothing: the theme script that runs before first paint, the font stylesheet's loader and the scripts Next writes into every page are inline.

## Decision
`proxy.ts` makes a nonce for each page and sets the policy (`lib/contentPolicy.ts`) on the request and the answer. Next reads it from the request and puts the nonce on its own scripts; the root layout reads it from `x-nonce` and puts it on the site's two. `script-src` is `'self'`, that nonce and `'wasm-unsafe-eval'` for the editor's renderer. An injected inline script, an `onclick=`, a `javascript:` link, `eval` and a script file from another site are all refused.

Sockets are limited to the site's own address (they were allowed anywhere, a way out for stolen text). Styles keep `'unsafe-inline'`: posts and figures carry style attributes throughout, and a style cannot run code.

Reports still arrive at `/api/csp-report` and show in Settings, Security, now as things that were blocked. The layout check (`frontend/parity/review/gate.mjs`) fails when any page's own policy blocks something on it.

## Consequences
- Every page is rendered per request, because a page built ahead of time has no nonce on its scripts. Almost all were already; the admin shell and `/offline` joined them. A page kept by the service worker keeps its own policy header, so it still works offline.
- Anything new that loads from another site, or an inline script, needs a line in `lib/contentPolicy.ts` or the nonce.
- `NEXT_PUBLIC_SITE_URL` must be the address in use, for the sockets.

- Cloudflare adds its Web Analytics script to live pages at its edge. Its folder is the one address allowed besides the site; if Web Analytics is switched off in Cloudflare, delete `CLOUDFLARE_ANALYTICS`. Anything else Cloudflare is set to inject is blocked until it is added the same way, and only the live site shows it.

## Rejected
- Hashes of the inline scripts: the theme script holds the owner's settings and Next's hold the page's data, so they differ on every page.
- `'strict-dynamic'`: it trusts any script element the site's own code adds, and in testing it ran a script put back into the page from injected markup. All script files come from the site itself, so `'self'` is enough.
