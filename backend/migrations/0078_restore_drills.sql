-- Restore drills: proof that the backups restore, recorded once per drill (Settings → Backup).
--
-- A drill restores one kind of backup into a throwaway database and checks it against the live one.
-- `content` drills run inside the API against the GitHub content backup. `dump` drills run on the
-- host (scripts/restore-check.sh), which alone can start a throwaway Postgres, so the API only
-- queues them and the host claims them.
create table restore_drills (
    id              uuid        primary key default gen_random_uuid(),
    source          text        not null check (source in ('content', 'dump')),
    trigger         text        not null check (trigger in ('manual', 'schedule')),
    state           text        not null default 'running' check (state in ('queued', 'running', 'done')),
    requested_at    timestamptz not null default now(),
    started_at      timestamptz,
    finished_at     timestamptz,
    ok              boolean,
    -- What was restored: a commit sha for a content backup, a file name for a dump.
    backup_ref      text,
    backup_taken_at timestamptz,
    -- [{name, ok, detail}] in the order they ran.
    checks          jsonb       not null default '[]',
    -- [{label, live, restored}]: row counts of the live database against the restored one.
    diff            jsonb       not null default '[]',
    error           text,
    check ((state = 'done') = (ok is not null))
);
create index restore_drills_requested_idx on restore_drills (requested_at desc);
create index restore_drills_open_idx on restore_drills (source) where state <> 'done';
