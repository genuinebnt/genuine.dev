-- Settings → Settings history (docs/redesign board 27, M218): each change to an owner setting,
-- with the value it replaced, so the newest change to a setting can be undone. Additive: a new
-- table. `actor` is "you" for every row because the assistant cannot change settings yet; the
-- column exists so it can without another migration.
create table settings_history (
    id         uuid        primary key default gen_random_uuid(),
    key        text        not null,
    changed_at timestamptz not null default now(),
    actor      text        not null default 'you' check (actor in ('you', 'assistant')),
    -- null: the setting had never been saved, so undoing the change removes it.
    before     jsonb,
    after      jsonb       not null
);

create index settings_history_by_key on settings_history (key, changed_at desc);
create index settings_history_recent on settings_history (changed_at desc);
