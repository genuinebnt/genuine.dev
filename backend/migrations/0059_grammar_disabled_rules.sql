-- Harper rules the owner switched off in the editor's "Checks" list, by harper's own rule name.
create table grammar_disabled_rules (
    rule        text primary key,
    disabled_at timestamptz not null default now()
);
