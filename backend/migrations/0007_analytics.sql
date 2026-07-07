-- Analytics (Phase 6): first-party capture, no third-party tracker.
-- Two sources feed the dashboard because the Rust backend (behind the proxy) only
-- sees API traffic, while real page views are served by the frontend:
--   * request_logs — server request metrics from axum middleware (infra widgets + logs).
--   * page_views   — first-party page-view beacons from the frontend (content widgets).

create table request_logs (
    id          bigserial primary key,
    occurred_at timestamptz not null default now(),
    method      text        not null,
    path        text        not null,
    status      smallint    not null,
    latency_ms  integer      not null,
    ip_masked   text
);

create index request_logs_time_idx on request_logs (occurred_at desc);
create index request_logs_status_idx on request_logs (status, occurred_at desc);

create table page_views (
    id             bigserial   primary key,
    occurred_at    timestamptz not null default now(),
    path           text        not null,
    referrer_class text        not null default 'direct',
    referrer_host  text,
    device         text        not null default 'desktop',
    country        text,
    -- Daily-rotating, non-identifying hash (ip+ua+date+salt) so new-vs-returning can
    -- be computed within a day without storing anything that identifies a person.
    visitor_hash   text,
    read_ms        integer
);

create index page_views_time_idx on page_views (occurred_at desc);
create index page_views_path_idx on page_views (path, occurred_at desc);
