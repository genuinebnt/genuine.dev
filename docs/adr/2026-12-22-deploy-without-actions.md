# Deploy without actions

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (extends ADR 106)

## Context
The owner wants the repository private, and GitHub Actions only runs for it while it is public. The host agent can
already build and deploy on the server.

## Decision
The server can be the whole pipeline. `deploy-manual.sh` checks migrations for data loss before building and builds on
one core. The agent can deploy new commits on master by itself, behind a switch that is off by default and that a
rollback turns off. CI, its deploy and the GitHub token button stay until the server has deployed itself once.

## Why
No runner to host and no cloud service to pay for. Given up: tests before a deploy (run by whoever merges instead) and
the weekly advisory scan. Rejected: a self-hosted runner, which keeps a second system for one job.
