## Deploys never go backwards

- An older commit whose checks finished late could deploy over a newer one (it happened on 2026-12-22). `deploy.sh` now skips a CI deploy of a commit older than the running release; rolling back on the server works as before.
- Deploy jobs queue (`queue: max`) instead of keeping only one waiting, so a late older run can no longer cancel a newer one's deploy.
- `latest` is tagged after a deploy went live, not before. `deploy/test_deploy.py` covers the script and runs in CI.
