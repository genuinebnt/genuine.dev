# Background jobs are one list the owner can read

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Ten loops in the server each slept, worked and logged in their own way. The owner could not see whether one ran or
failed, and a daily one started over a minute after every deploy.

## Decision
`infra::jobs::Jobs` runs a job from a `JobSpec` (key, title, rhythm, first wait, whether it may be started by hand) and a
piece of work that answers one line or an error. `api::jobs::start` is the one place jobs are started. Jobs that run hourly
or less often keep their last run in `job_runs`, one row each; the frequent ones only in memory. Work that keeps its own
schedule and history (content backup, GitHub publish, digest, restore drill) stays as it is and answers `as_job` for the
list.

## Why
The list comes from the code that runs the work, so it cannot leave a job out or say something else than what happens.
Rejected: a job queue in Postgres (one process runs them, and nothing needs to be handed over); a row for every run (nobody
reads the thousandth "nothing waiting"); Run now for anything that mails readers.
