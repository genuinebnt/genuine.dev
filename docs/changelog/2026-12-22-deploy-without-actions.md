## Server deploys no longer need GitHub Actions to be safe
- The deploy agent can ship new commits on master by itself: a switch in Settings → Deploy, off by default.
- `deploy-manual.sh` refuses a release whose migrations could lose data, which only CI checked before.
- Server builds use one core (`DEPLOY_BUILD_JOBS` in `.env` to change).
- `install-deploy-agent.sh` says whether the server can still read the repository once it is private.
