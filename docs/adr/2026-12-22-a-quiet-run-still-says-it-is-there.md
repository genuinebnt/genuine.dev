# A quiet run stream still says the server is there

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §53 separates slow from stuck "by heartbeat age only", and the screen calls a run stalled after 30 s of silence.
Heartbeats are sent only for running server tools. While the model is being asked (a queue for a model slot, a retry, or a
model that thinks for minutes; the model idle limit is 135 s) the run's stream carried nothing, so a healthy slow run was
shown as "Stalled · No progress for 35 s" with "Retry this step" beside it.

## Decision
`GET`/`POST` run streams send a blank line when no frame has come for 10 s. A reader skips it, it is not a frame and it does
not count towards `after` on a reconnect. The browser treats it as a sign of life, so "stalled" means the server or the
connection went quiet for 30 s. A slow model is said as such: "Waiting for the model", with the seconds counting.

## Why
It is the smallest change that makes the claim true: no new frame kind, no contract version, nothing written to the run log,
and no effect on replay. A per-model-call heartbeat frame in the runtime was the alternative; it would tell the screen no more,
since the runtime only knows it is still waiting, which the stream being open already says. The price: a run stuck inside the
server no longer shows as stalled while the stream is open. The model idle limit and the tool time limits end those.
