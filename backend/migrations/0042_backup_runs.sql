-- One row per database dump, written by scripts/backup.sh through the ops endpoint, with the
-- outcome of the restore check filled in afterwards by scripts/restore-check.sh.
create table backup_runs (
    id                  uuid primary key,
    kind                text not null,
    started_at          timestamptz not null,
    finished_at         timestamptz not null,
    bytes               bigint not null default 0,
    ok                  boolean not null,
    error               text,
    restore_checked_at  timestamptz,
    restore_ok          boolean,
    restore_error       text
);

create index backup_runs_started_idx on backup_runs (started_at desc);
