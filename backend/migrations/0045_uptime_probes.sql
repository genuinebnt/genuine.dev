-- One row per check of the public site, posted by scripts/probe.sh running outside the app (an app cannot see
-- itself being down). Pruned to 90 days as new checks arrive.
create table uptime_probes (
    at          timestamptz primary key,
    ok          boolean not null,
    latency_ms  integer
);
