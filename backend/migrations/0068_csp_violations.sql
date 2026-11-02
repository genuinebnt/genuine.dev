-- Content-Security-Policy violations browsers report while the policy is report-only (ADR-091).
-- One row per distinct (directive, blocked source, page) with a count, so a noisy extension
-- cannot grow the table without bound.
create table csp_violations (
    id              uuid primary key,
    directive       text not null,
    blocked_uri     text not null,
    document_path   text not null,
    count           bigint not null default 1,
    first_seen      timestamptz not null default now(),
    last_seen       timestamptz not null default now(),
    unique (directive, blocked_uri, document_path)
);

create index csp_violations_last_seen_idx on csp_violations (last_seen desc);
