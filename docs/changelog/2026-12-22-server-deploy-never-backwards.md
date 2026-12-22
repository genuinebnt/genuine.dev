## A slow server build cannot replace a newer release
- `deploy-manual.sh` checks whether another release went out while it was building (CI still deploys, and a build can take an hour); if so, `deploy.sh` leaves a newer release alone.
