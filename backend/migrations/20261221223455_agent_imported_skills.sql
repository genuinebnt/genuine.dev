-- Skills the owner brought in from a SKILL.md or an archive (docs/AGENT-PLAN.md §59). The text is kept as it was imported, so
-- the version the runs record is the one that was checked. A skill starts switched off; the owner turns it on. Additive: one
-- new table.
create table agent_imported_skills (
    name text primary key,
    text text not null,
    version text not null,
    on_for_owner boolean not null default false,
    imported_at timestamptz not null default now()
);
