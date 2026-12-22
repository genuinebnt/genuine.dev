# Deploy token in settings

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (replaces the `GITHUB_DEPLOY_TOKEN` environment variable of ADR 106's optional second route)

## Context
The owner wants to switch Deploy on from the site itself. Both routes needed a login to the server: the host agent has to
be installed there, and the GitHub route read its token from the server's `.env`.

## Decision
The GitHub token is pasted into Settings → Deploy, sealed with `secret_box` and kept in `site_settings` under
`deploy_github`. "Deploy latest" dispatches the CI workflow on master with it. The environment variable is gone. The host
agent stays as the optional route that adds a log, a chosen commit and roll back. The assistant cannot set or remove the
token.

## Why
It needs no server access and works for any server the CI deploy job ships to. The token can only run workflows, not
change code, so a stolen admin session or database can at worst redeploy master. Rejected for now: giving the API or a
new container the Docker socket (root on the host), and storing an SSH key or a cloud provider token in the site.
