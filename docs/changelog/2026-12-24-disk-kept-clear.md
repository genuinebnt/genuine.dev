## Deploys keep the server's disk clear and say what uses it

- `deploy/deploy.sh` trims Docker's build cache to the newest 4 GB and removes images of forgotten releases before it pulls, on every deploy. The cache was only trimmed by a deploy built on the server, and images only after a deploy that worked, so a disk too full for a pull could not have recovered by itself.
- The end of a deploy's log says how full the disk is and what uses it (images, build cache, volumes, database, backups, uploads), so a filling disk can be explained without logging in to the server.
- The trimming in `deploy/deploy-manual.sh` is gone: `deploy.sh` does it for both ways of deploying.
