# What running tools say is kept in a side table, not in the run's step log

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §53 said the run log gains `heartbeat`, `progress` and `partial` events. The run log (`agent_run_steps`) is a strict-sequence record of what changes a run's state; resume and replay fold it, and a gap or a duplicate is refused. The three frames change nothing a fold reads, and a heartbeat comes every 5 s for each running tool.

## Decision
The frames are kept in `agent_run_frames` (run, time, kind, the frame as the stream carried it), written through a `FrameLog` port that `Hub` takes (`with_frame_log`) and the host answers with `PgFrameLog`. A `progress` or `partial` frame is always kept; a `heartbeat` only when it says something different from the last thing that call said, so a tool that is silent for an hour costs one row, not seven hundred. The writer is a task fed by a bounded queue: when the database is behind, frames are dropped, never waited for. The live stream still carries every frame. `GET /admin/agent/runs/{id}/frames` reads them back; retention trims them with the step logs (30 days).

## Why
Putting them in the step log would make every heartbeat a sequenced record that resume has to skip, and would make a slow database slow the driver. A side table leaves replay as it was and keeps the driver off the database. Rejected: keeping every heartbeat (the age of the last frame is what the screen needs, and that is live, not stored); a foreign key to `agent_runs` (a frame may be written before the run's row is, and the trimming job deletes by age).
