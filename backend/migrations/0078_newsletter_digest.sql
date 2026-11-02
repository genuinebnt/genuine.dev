-- The newsletter digest. A subscriber who picks it gets one email per period instead of one per
-- post; false keeps everyone on every post, which is what all existing subscribers stay on.
alter table subscribers add column digest boolean not null default false;

-- One row per digest slot that went out. The slot is the primary key so a second worker, a
-- restart or a late tick cannot send the same period twice.
create table digest_issues (
    slot        timestamptz primary key,
    cadence     text not null,
    post_count  integer not null,
    recipients  integer not null,
    created_at  timestamptz not null default now()
);
