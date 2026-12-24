# Deploys without a gap

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (extends ADR-041)

## Context
Every merge to master deploys, often many times a day, and the owner met Cloudflare's error page during deploys. The logs of four deploys
showed why: `docker compose up backend frontend runner` stopped both the API and the page server first, waited ten seconds for the runner,
which ignored the request to stop, and only then started the new ones. For 14 seconds the gateway answered 502, and Cloudflare puts its own
page in place of any 502.

## Decision
- **The page server is replaced side by side.** `deploy.sh` starts the new container beside the old one (`--scale`), waits until it has made the
  home page, then stops the old one. Both carry the name `frontend` on the network; a request that finds one not listening goes to the other.
- **The API is replaced in place, and requests wait.** The gateway tries to connect for up to 15 seconds (`lb_try_duration`). The page server's
  own requests go through the gateway too (`API_INTERNAL_URL=http://caddy:3001`), so a page being made waits as well.
- **Build files outlive their version.** Each page server copies its scripts and stylesheets into a folder all versions share, and the gateway
  answers `/_next/static/` from there. A file goes a week after the last version that had it.
- **The gateway stays up.** Its folder is mounted, not the file, so a changed Caddyfile is loaded by the running process.

## Why
- **Two APIs side by side** would run everything twice that belongs to one process: scheduled posts, mail, assistant runs, which the starting
  one takes for interrupted and carries on. Starting takes about a second, which a waiting request hides.
- **Repeating requests in the page server's code** would have to be done at each of its places that ask the API; the gateway does it for all.
- **Two whole stacks with a switch between them** needs twice the memory and a second name for every service in every script.
- Without the shared folder, a page from the new version could ask the old page server for a script during the seconds both answer.
