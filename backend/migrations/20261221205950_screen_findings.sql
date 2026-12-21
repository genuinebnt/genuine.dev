-- The screenshot reviewer's findings (docs/redesign AgentScreens, plan §55), one row per root cause, kept across runs so a
-- finding can be new, still open, fixed or marked "not a bug". Additive: nothing here is read by any older code.
create table screen_findings (
    cause text primary key,
    detector text not null,
    severity text not null check (severity in ('error', 'warn', 'info')),
    message text not null,
    selector text,
    cells text[] not null default '{}',
    occurrences int not null default 1,
    example jsonb not null default '{}'::jsonb,
    status text not null default 'open' check (status in ('open', 'fixed', 'not_a_bug')),
    first_run bigint not null,
    last_run bigint not null,
    changed_at timestamptz not null default now()
);

create table screen_runs (
    id bigserial primary key,
    ran_at timestamptz not null,
    uploaded_at timestamptz not null default now(),
    target text not null,
    pages int not null,
    widths int[] not null default '{}',
    themes text[] not null default '{}',
    skipped text[] not null default '{}',
    cells text[] not null default '{}'
);
