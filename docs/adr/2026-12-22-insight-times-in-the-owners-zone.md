# Insight times in the owner's zone

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Detectors wrote their sentences with UTC times. The owner's screens show the saved zone, or the browser's when none is
saved, and the hourly run has no browser to ask.

## Decision
Every time in a finding is worked out by `infra::insights::owner_clock`: the zone saved in Settings → Time and dates,
else the last zone the owner's browser sent with an insights request, else UTC (and the text says "UTC"). When that
differs from the clock the stored findings were written with, the next list request runs the detectors again.
Reading hours are bucketed in Rust from quarter-hour counts.

## Why
The text is also read by notifications, the assistant's drafted question and the model that rewords it, so it has to be
finished on the server. Weekday rankings depend on the zone, which rules out converting finished sentences in the browser.
Postgres was not used for the conversion because its zone list need not hold every name a browser reports.
